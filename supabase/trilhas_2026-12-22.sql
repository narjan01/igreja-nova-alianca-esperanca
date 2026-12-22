-- =========================================================================
-- TRILHAS (JORNADAS) NATIVAS NO SITE — 22/12/2026
-- Igreja Nova Aliança Esperança
--
-- Equivalente próprio ao módulo pago "Jornadas/Trilhas" da inChurch
-- (R$ 109,90/mês, sem API pública): Trilha -> Etapas -> Passos, equipe
-- responsável pelo acompanhamento, participantes, progresso por passo,
-- modo sequencial ou livre e trilha privada.
--
-- Regras de acesso (RLS):
--   * admin e pastor enxergam e gerenciam tudo;
--   * equipe da trilha (trails.team_emails) gerencia a própria trilha,
--     participantes e progresso;
--   * participante enxerga a trilha em que está inscrito (pelo e-mail do
--     perfil) e marca os próprios passos como concluídos;
--   * trilha ativa e não privada aparece no catálogo para qualquer pessoa
--     com perfil no painel, que pode se inscrever;
--   * novo cargo 'member' permite convidar membros comuns só para as
--     trilhas, sem acesso aos módulos de gestão.
--
-- Idempotente: pode rodar mais de uma vez.
-- =========================================================================

-- 1. Cargo 'member' em app_profiles --------------------------------------
ALTER TABLE public.app_profiles DROP CONSTRAINT IF EXISTS app_profiles_role_check;
ALTER TABLE public.app_profiles
    ADD CONSTRAINT app_profiles_role_check
    CHECK (role IN ('admin', 'pastor', 'supervisor', 'leader', 'louvor', 'member'));

-- 2. Tabelas --------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.trails (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    description TEXT,
    sequential BOOLEAN NOT NULL DEFAULT true,
    is_private BOOLEAN NOT NULL DEFAULT false,
    is_active BOOLEAN NOT NULL DEFAULT true,
    team_emails JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.trail_stages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trail_id UUID NOT NULL REFERENCES public.trails(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    position INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.trail_steps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    stage_id UUID NOT NULL REFERENCES public.trail_stages(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    content_type TEXT NOT NULL DEFAULT 'texto'
        CHECK (content_type IN ('texto', 'video', 'link', 'material', 'atividade')),
    content_url TEXT,
    position INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.trail_enrollments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trail_id UUID NOT NULL REFERENCES public.trails(id) ON DELETE CASCADE,
    member_id BIGINT REFERENCES public.members(id) ON DELETE SET NULL,
    display_name TEXT NOT NULL,
    email TEXT,
    status TEXT NOT NULL DEFAULT 'em_andamento'
        CHECK (status IN ('em_andamento', 'concluido', 'pausado')),
    enrolled_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (trail_id, email)
);

CREATE TABLE IF NOT EXISTS public.trail_progress (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enrollment_id UUID NOT NULL REFERENCES public.trail_enrollments(id) ON DELETE CASCADE,
    step_id UUID NOT NULL REFERENCES public.trail_steps(id) ON DELETE CASCADE,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_by TEXT,
    UNIQUE (enrollment_id, step_id)
);

CREATE INDEX IF NOT EXISTS idx_trail_stages_trail ON public.trail_stages(trail_id, position);
CREATE INDEX IF NOT EXISTS idx_trail_steps_stage ON public.trail_steps(stage_id, position);
CREATE INDEX IF NOT EXISTS idx_trail_enrollments_trail ON public.trail_enrollments(trail_id);
CREATE INDEX IF NOT EXISTS idx_trail_progress_enrollment ON public.trail_progress(enrollment_id);

-- 3. Funções auxiliares ----------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_trail_team(p_trail_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.trails t
        WHERE t.id = p_trail_id
          AND public.current_app_email() IS NOT NULL
          AND EXISTS (
              SELECT 1 FROM jsonb_array_elements_text(COALESCE(t.team_emails, '[]'::jsonb)) AS e
              WHERE lower(e) = public.current_app_email()
          )
    )
$$;

CREATE OR REPLACE FUNCTION public.can_manage_trail(p_trail_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT public.is_admin_or_pastor() OR public.is_trail_team(p_trail_id)
$$;

CREATE OR REPLACE FUNCTION public.can_see_trail(p_trail_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT public.can_manage_trail(p_trail_id)
        OR EXISTS (
            SELECT 1 FROM public.trails t
            WHERE t.id = p_trail_id AND t.is_active AND NOT t.is_private
              AND public.has_app_profile()
        )
        OR EXISTS (
            SELECT 1 FROM public.trail_enrollments en
            WHERE en.trail_id = p_trail_id
              AND lower(en.email) = public.current_app_email()
        )
$$;

-- 4. Modo sequencial: passo só conclui depois dos anteriores --------------
CREATE OR REPLACE FUNCTION public.check_trail_sequential()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_sequential BOOLEAN;
    v_missing INT;
BEGIN
    SELECT t.sequential INTO v_sequential
    FROM public.trail_enrollments en
    JOIN public.trails t ON t.id = en.trail_id
    WHERE en.id = NEW.enrollment_id;

    IF v_sequential THEN
        SELECT COUNT(*) INTO v_missing
        FROM public.trail_steps s
        JOIN public.trail_stages st ON st.id = s.stage_id
        JOIN public.trail_steps cur ON cur.id = NEW.step_id
        JOIN public.trail_stages cur_st ON cur_st.id = cur.stage_id
        WHERE st.trail_id = cur_st.trail_id
          AND (st.position, s.position) < (cur_st.position, cur.position)
          AND NOT EXISTS (
              SELECT 1 FROM public.trail_progress p
              WHERE p.enrollment_id = NEW.enrollment_id AND p.step_id = s.id
          );
        IF v_missing > 0 THEN
            RAISE EXCEPTION 'Trilha sequencial: conclua os passos anteriores primeiro.';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_trail_sequential ON public.trail_progress;
CREATE TRIGGER trg_trail_sequential
    BEFORE INSERT ON public.trail_progress
    FOR EACH ROW EXECUTE FUNCTION public.check_trail_sequential();

-- 5. RLS -------------------------------------------------------------------
ALTER TABLE public.trails ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trail_stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trail_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trail_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trail_progress ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "trails_select" ON public.trails;
CREATE POLICY "trails_select" ON public.trails
    FOR SELECT USING (public.can_see_trail(id));

DROP POLICY IF EXISTS "trails_insert" ON public.trails;
CREATE POLICY "trails_insert" ON public.trails
    FOR INSERT WITH CHECK (public.is_admin_or_pastor());

DROP POLICY IF EXISTS "trails_update" ON public.trails;
CREATE POLICY "trails_update" ON public.trails
    FOR UPDATE USING (public.can_manage_trail(id))
    WITH CHECK (public.can_manage_trail(id));

DROP POLICY IF EXISTS "trails_delete" ON public.trails;
CREATE POLICY "trails_delete" ON public.trails
    FOR DELETE USING (public.is_admin_or_pastor());

DROP POLICY IF EXISTS "trail_stages_select" ON public.trail_stages;
CREATE POLICY "trail_stages_select" ON public.trail_stages
    FOR SELECT USING (public.can_see_trail(trail_id));

DROP POLICY IF EXISTS "trail_stages_write" ON public.trail_stages;
CREATE POLICY "trail_stages_write" ON public.trail_stages
    FOR ALL USING (public.can_manage_trail(trail_id))
    WITH CHECK (public.can_manage_trail(trail_id));

DROP POLICY IF EXISTS "trail_steps_select" ON public.trail_steps;
CREATE POLICY "trail_steps_select" ON public.trail_steps
    FOR SELECT USING (EXISTS (
        SELECT 1 FROM public.trail_stages st
        WHERE st.id = stage_id AND public.can_see_trail(st.trail_id)
    ));

DROP POLICY IF EXISTS "trail_steps_write" ON public.trail_steps;
CREATE POLICY "trail_steps_write" ON public.trail_steps
    FOR ALL USING (EXISTS (
        SELECT 1 FROM public.trail_stages st
        WHERE st.id = stage_id AND public.can_manage_trail(st.trail_id)
    ))
    WITH CHECK (EXISTS (
        SELECT 1 FROM public.trail_stages st
        WHERE st.id = stage_id AND public.can_manage_trail(st.trail_id)
    ));

DROP POLICY IF EXISTS "trail_enrollments_select" ON public.trail_enrollments;
CREATE POLICY "trail_enrollments_select" ON public.trail_enrollments
    FOR SELECT USING (
        public.can_manage_trail(trail_id)
        OR lower(email) = public.current_app_email()
    );

DROP POLICY IF EXISTS "trail_enrollments_insert" ON public.trail_enrollments;
CREATE POLICY "trail_enrollments_insert" ON public.trail_enrollments
    FOR INSERT WITH CHECK (
        public.can_manage_trail(trail_id)
        OR (
            lower(email) = public.current_app_email()
            AND EXISTS (
                SELECT 1 FROM public.trails t
                WHERE t.id = trail_id AND t.is_active AND NOT t.is_private
            )
        )
    );

DROP POLICY IF EXISTS "trail_enrollments_update" ON public.trail_enrollments;
CREATE POLICY "trail_enrollments_update" ON public.trail_enrollments
    FOR UPDATE USING (public.can_manage_trail(trail_id))
    WITH CHECK (public.can_manage_trail(trail_id));

DROP POLICY IF EXISTS "trail_enrollments_delete" ON public.trail_enrollments;
CREATE POLICY "trail_enrollments_delete" ON public.trail_enrollments
    FOR DELETE USING (public.can_manage_trail(trail_id));

DROP POLICY IF EXISTS "trail_progress_select" ON public.trail_progress;
CREATE POLICY "trail_progress_select" ON public.trail_progress
    FOR SELECT USING (EXISTS (
        SELECT 1 FROM public.trail_enrollments en
        WHERE en.id = enrollment_id
          AND (public.can_manage_trail(en.trail_id)
               OR lower(en.email) = public.current_app_email())
    ));

DROP POLICY IF EXISTS "trail_progress_insert" ON public.trail_progress;
CREATE POLICY "trail_progress_insert" ON public.trail_progress
    FOR INSERT WITH CHECK (EXISTS (
        SELECT 1 FROM public.trail_enrollments en
        WHERE en.id = enrollment_id
          AND (public.can_manage_trail(en.trail_id)
               OR lower(en.email) = public.current_app_email())
    ));

DROP POLICY IF EXISTS "trail_progress_delete" ON public.trail_progress;
CREATE POLICY "trail_progress_delete" ON public.trail_progress
    FOR DELETE USING (EXISTS (
        SELECT 1 FROM public.trail_enrollments en
        WHERE en.id = enrollment_id
          AND (public.can_manage_trail(en.trail_id)
               OR lower(en.email) = public.current_app_email())
    ));

-- 6. Trilha modelo (editável no painel) ------------------------------------
INSERT INTO public.trails (name, description, sequential, is_private, is_active)
SELECT 'Primeiros Passos na Fé',
       'Trilha modelo de integração e discipulado. Edite etapas, passos e conteúdos no painel.',
       true, false, true
WHERE NOT EXISTS (SELECT 1 FROM public.trails WHERE name = 'Primeiros Passos na Fé');

WITH t AS (SELECT id FROM public.trails WHERE name = 'Primeiros Passos na Fé')
INSERT INTO public.trail_stages (trail_id, name, position)
SELECT t.id, s.name, s.position FROM t
CROSS JOIN (VALUES
    ('Boas-vindas', 0),
    ('Conhecendo Jesus', 1),
    ('Vida em comunidade', 2),
    ('Preparação para o batismo', 3)
) AS s(name, position)
WHERE NOT EXISTS (SELECT 1 FROM public.trail_stages WHERE trail_id = t.id);

WITH st AS (
    SELECT st.id, st.position
    FROM public.trail_stages st
    JOIN public.trails t ON t.id = st.trail_id
    WHERE t.name = 'Primeiros Passos na Fé'
)
INSERT INTO public.trail_steps (stage_id, title, content_type, position)
SELECT st.id, p.title, 'atividade', p.position
FROM st
JOIN (VALUES
    (0, 'Receber as boas-vindas da equipe', 0),
    (0, 'Preencher o cadastro de visitante/membro', 1),
    (1, 'Quem é Jesus — conversa com o discipulador', 0),
    (1, 'Primeira leitura bíblica acompanhada', 1),
    (2, 'Visitar uma célula', 0),
    (2, 'Entrar em uma célula', 1),
    (3, 'Aula de preparação para o batismo', 0),
    (3, 'Batismo nas águas', 1)
) AS p(stage_position, title, position) ON p.stage_position = st.position
WHERE NOT EXISTS (SELECT 1 FROM public.trail_steps WHERE stage_id = st.id);

-- =========================================================================
-- MÓDULO KIDS NATIVO NO SITE — 22/12/2026
-- Igreja Nova Aliança Esperança
--
-- Equivalente próprio ao módulo pago "Crianças/Kids" da inChurch
-- (R$ 59,90/mês): cadastro de crianças e responsáveis, turmas por faixa
-- etária com sala e capacidade, check-in/check-out com código de
-- segurança para a retirada, alergias/observações e presença do dia.
--
-- Regras de acesso (RLS):
--   * admin e pastor gerenciam tudo, inclusive a equipe Kids;
--   * equipe Kids (kids_team, por e-mail) gerencia crianças, turmas e
--     check-ins;
--   * responsável com perfil no painel (guardian_email = e-mail do
--     perfil) enxerga somente as próprias crianças e os check-ins delas;
--   * ninguém sem perfil enxerga nada (dados de menores nunca são
--     públicos).
--
-- Idempotente: pode rodar mais de uma vez.
-- =========================================================================

-- 1. Tabelas --------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.kids_team (
    email TEXT PRIMARY KEY,
    name TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kids_classes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    age_min INT NOT NULL DEFAULT 0,
    age_max INT NOT NULL DEFAULT 11,
    room TEXT,
    capacity INT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kids_children (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    birth_date DATE,
    guardian_name TEXT,
    guardian_phone TEXT,
    guardian_email TEXT,
    allergies TEXT,
    notes TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kids_checkins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    child_id UUID NOT NULL REFERENCES public.kids_children(id) ON DELETE CASCADE,
    class_id UUID REFERENCES public.kids_classes(id) ON DELETE SET NULL,
    service_date DATE NOT NULL DEFAULT CURRENT_DATE,
    security_code TEXT NOT NULL,
    checked_in_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    checked_out_at TIMESTAMPTZ,
    checked_in_by TEXT,
    checked_out_by TEXT
);

CREATE INDEX IF NOT EXISTS idx_kids_checkins_date ON public.kids_checkins(service_date);
CREATE INDEX IF NOT EXISTS idx_kids_checkins_child ON public.kids_checkins(child_id);
CREATE INDEX IF NOT EXISTS idx_kids_children_guardian ON public.kids_children(lower(guardian_email));

-- Uma criança só pode ter um check-in aberto por dia.
CREATE UNIQUE INDEX IF NOT EXISTS idx_kids_checkin_open
    ON public.kids_checkins(child_id, service_date)
    WHERE checked_out_at IS NULL;

-- 2. Funções auxiliares ----------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_kids_team()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT public.is_admin_or_pastor()
        OR EXISTS (
            SELECT 1 FROM public.kids_team kt
            WHERE lower(kt.email) = public.current_app_email()
        )
$$;

-- 3. RLS -------------------------------------------------------------------
ALTER TABLE public.kids_team ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kids_classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kids_children ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kids_checkins ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "kids_team_select" ON public.kids_team;
CREATE POLICY "kids_team_select" ON public.kids_team
    FOR SELECT USING (public.is_kids_team());

DROP POLICY IF EXISTS "kids_team_write" ON public.kids_team;
CREATE POLICY "kids_team_write" ON public.kids_team
    FOR ALL USING (public.is_admin_or_pastor())
    WITH CHECK (public.is_admin_or_pastor());

DROP POLICY IF EXISTS "kids_classes_select" ON public.kids_classes;
CREATE POLICY "kids_classes_select" ON public.kids_classes
    FOR SELECT USING (public.has_app_profile());

DROP POLICY IF EXISTS "kids_classes_write" ON public.kids_classes;
CREATE POLICY "kids_classes_write" ON public.kids_classes
    FOR ALL USING (public.is_kids_team())
    WITH CHECK (public.is_kids_team());

DROP POLICY IF EXISTS "kids_children_select" ON public.kids_children;
CREATE POLICY "kids_children_select" ON public.kids_children
    FOR SELECT USING (
        public.is_kids_team()
        OR lower(guardian_email) = public.current_app_email()
    );

DROP POLICY IF EXISTS "kids_children_write" ON public.kids_children;
CREATE POLICY "kids_children_write" ON public.kids_children
    FOR ALL USING (public.is_kids_team())
    WITH CHECK (public.is_kids_team());

DROP POLICY IF EXISTS "kids_checkins_select" ON public.kids_checkins;
CREATE POLICY "kids_checkins_select" ON public.kids_checkins
    FOR SELECT USING (
        public.is_kids_team()
        OR EXISTS (
            SELECT 1 FROM public.kids_children c
            WHERE c.id = child_id
              AND lower(c.guardian_email) = public.current_app_email()
        )
    );

DROP POLICY IF EXISTS "kids_checkins_write" ON public.kids_checkins;
CREATE POLICY "kids_checkins_write" ON public.kids_checkins
    FOR ALL USING (public.is_kids_team())
    WITH CHECK (public.is_kids_team());

-- 4. Turmas modelo por faixa etária (editáveis no painel) ------------------
INSERT INTO public.kids_classes (name, age_min, age_max)
SELECT v.name, v.age_min, v.age_max
FROM (VALUES
    ('Berçário', 0, 2),
    ('Maternal', 3, 4),
    ('Jardim', 5, 7),
    ('Primários', 8, 11)
) AS v(name, age_min, age_max)
WHERE NOT EXISTS (SELECT 1 FROM public.kids_classes);

-- =========================================================================
-- MÓDULO KIDS NATIVO NO SITE — 22/12/2026 (esquema em produção)
-- Igreja Nova Aliança Esperança
--
-- Equivalente próprio ao módulo pago "Crianças/Kids" da inChurch
-- (R$ 59,90/mês): crianças, responsáveis (quem pode retirar), turmas por
-- faixa etária, check-in/check-out com código de segurança e escala da
-- equipe por culto.
--
-- Acesso (RLS): admin/pastor e cargo 'kids' (is_kids_team) gerenciam;
-- responsável com perfil enxerga só as próprias crianças (pelo e-mail em
-- kids_guardians). Dados de menores nunca são públicos.
--
-- Este arquivo documenta o esquema aplicado em produção em 22/12/2026
-- (verificado por leitura: 5 tabelas, RLS em todas, 11 políticas).
-- Idempotente.
-- =========================================================================

-- Cargo 'kids' em app_profiles
ALTER TABLE public.app_profiles DROP CONSTRAINT IF EXISTS app_profiles_role_check;
ALTER TABLE public.app_profiles
    ADD CONSTRAINT app_profiles_role_check
    CHECK (role IN ('admin', 'pastor', 'supervisor', 'leader', 'louvor', 'member', 'kids'));

CREATE TABLE IF NOT EXISTS public.kids_classes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    age_min INT NOT NULL,
    age_max INT NOT NULL,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kids_children (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name TEXT NOT NULL,
    birth_date DATE,
    photo_url TEXT,
    allergies TEXT,
    restrictions TEXT,
    notes TEXT,
    class_id UUID REFERENCES public.kids_classes(id) ON DELETE SET NULL,
    member_id BIGINT REFERENCES public.members(id) ON DELETE SET NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kids_guardians (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    child_id UUID NOT NULL REFERENCES public.kids_children(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    relationship TEXT,
    phone TEXT,
    email TEXT,
    can_pickup BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.kids_checkins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    child_id UUID NOT NULL REFERENCES public.kids_children(id) ON DELETE CASCADE,
    class_id UUID REFERENCES public.kids_classes(id) ON DELETE SET NULL,
    security_code TEXT NOT NULL,
    checked_in_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    checked_in_by TEXT,
    checked_out_at TIMESTAMPTZ,
    checked_out_by TEXT,
    picked_up_by TEXT,
    notes TEXT
);

CREATE TABLE IF NOT EXISTS public.kids_schedule (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    service_date DATE NOT NULL,
    service_name TEXT NOT NULL,
    class_id UUID REFERENCES public.kids_classes(id) ON DELETE CASCADE,
    person_name TEXT NOT NULL,
    person_email TEXT,
    function_name TEXT NOT NULL
        CHECK (function_name IN ('professor', 'auxiliar', 'recepcao', 'coordenacao')),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kids_checkins_child ON public.kids_checkins(child_id, checked_in_at DESC);
CREATE INDEX IF NOT EXISTS idx_kids_checkins_open ON public.kids_checkins(security_code) WHERE checked_out_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_kids_children_class ON public.kids_children(class_id);
CREATE INDEX IF NOT EXISTS idx_kids_guardians_child ON public.kids_guardians(child_id);
CREATE INDEX IF NOT EXISTS idx_kids_guardians_email ON public.kids_guardians(lower(email));
CREATE INDEX IF NOT EXISTS idx_kids_schedule_date ON public.kids_schedule(service_date);

CREATE OR REPLACE FUNCTION public.is_kids_team()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT public.is_admin_or_pastor()
        OR COALESCE(public.current_app_role() = 'kids', false)
$$;

ALTER TABLE public.kids_classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kids_children ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kids_guardians ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kids_checkins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kids_schedule ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "kids_classes_select" ON public.kids_classes;
CREATE POLICY "kids_classes_select" ON public.kids_classes
    FOR SELECT USING (public.is_kids_team() OR public.has_app_profile());
DROP POLICY IF EXISTS "kids_classes_write" ON public.kids_classes;
CREATE POLICY "kids_classes_write" ON public.kids_classes
    FOR ALL USING (public.is_admin_or_pastor()) WITH CHECK (public.is_admin_or_pastor());

DROP POLICY IF EXISTS "kids_children_select" ON public.kids_children;
CREATE POLICY "kids_children_select" ON public.kids_children
    FOR SELECT USING (
        public.is_kids_team()
        OR EXISTS (SELECT 1 FROM public.kids_guardians g
                   WHERE g.child_id = id AND lower(g.email) = public.current_app_email())
    );
DROP POLICY IF EXISTS "kids_children_insert" ON public.kids_children;
CREATE POLICY "kids_children_insert" ON public.kids_children
    FOR INSERT WITH CHECK (public.is_kids_team() OR public.has_app_profile());
DROP POLICY IF EXISTS "kids_children_update" ON public.kids_children;
CREATE POLICY "kids_children_update" ON public.kids_children
    FOR UPDATE USING (
        public.is_kids_team()
        OR EXISTS (SELECT 1 FROM public.kids_guardians g
                   WHERE g.child_id = id AND lower(g.email) = public.current_app_email())
    )
    WITH CHECK (
        public.is_kids_team()
        OR EXISTS (SELECT 1 FROM public.kids_guardians g
                   WHERE g.child_id = id AND lower(g.email) = public.current_app_email())
    );
DROP POLICY IF EXISTS "kids_children_delete" ON public.kids_children;
CREATE POLICY "kids_children_delete" ON public.kids_children
    FOR DELETE USING (public.is_admin_or_pastor());

DROP POLICY IF EXISTS "kids_guardians_select" ON public.kids_guardians;
CREATE POLICY "kids_guardians_select" ON public.kids_guardians
    FOR SELECT USING (public.is_kids_team() OR lower(email) = public.current_app_email());
DROP POLICY IF EXISTS "kids_guardians_write" ON public.kids_guardians;
CREATE POLICY "kids_guardians_write" ON public.kids_guardians
    FOR ALL USING (public.is_kids_team() OR lower(email) = public.current_app_email())
    WITH CHECK (public.is_kids_team() OR lower(email) = public.current_app_email() OR public.has_app_profile());

DROP POLICY IF EXISTS "kids_checkins_all" ON public.kids_checkins;
CREATE POLICY "kids_checkins_all" ON public.kids_checkins
    FOR ALL USING (public.is_kids_team()) WITH CHECK (public.is_kids_team());

DROP POLICY IF EXISTS "kids_schedule_select" ON public.kids_schedule;
CREATE POLICY "kids_schedule_select" ON public.kids_schedule
    FOR SELECT USING (public.is_kids_team() OR lower(person_email) = public.current_app_email());
DROP POLICY IF EXISTS "kids_schedule_write" ON public.kids_schedule;
CREATE POLICY "kids_schedule_write" ON public.kids_schedule
    FOR ALL USING (public.is_admin_or_pastor()) WITH CHECK (public.is_admin_or_pastor());

-- Turmas em produção (editáveis no painel)
INSERT INTO public.kids_classes (name, age_min, age_max)
SELECT v.name, v.age_min, v.age_max
FROM (VALUES
    ('Berçário', 0, 2),
    ('Maternal', 3, 5),
    ('Kids 1', 6, 8),
    ('Kids 2', 9, 11),
    ('Pré-teens', 12, 14)
) AS v(name, age_min, age_max)
WHERE NOT EXISTS (SELECT 1 FROM public.kids_classes);

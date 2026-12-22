-- =========================================================================
-- FIX: "infinite recursion detected in policy for relation members"
-- 22/12/2026 — Igreja Nova Aliança Esperança
--
-- Causa: a política de leitura de members consulta cell_members, cuja
-- política consulta members (e my_cell_ids consulta as duas), criando
-- recursão infinita de RLS (GET /rest/v1/members = 500 no painel).
--
-- Correção: funções SECURITY DEFINER com row_security=off calculam o
-- escopo sem disparar as políticas das tabelas consultadas, e as
-- políticas passam a usar só essas funções (sem subquery cruzada).
-- Idempotente.
-- =========================================================================

CREATE OR REPLACE FUNCTION public.my_cell_ids()
RETURNS SETOF BIGINT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
    SELECT c.id
    FROM public.cells c
    WHERE public.current_app_email() IS NOT NULL
      AND (
        EXISTS (
            SELECT 1 FROM jsonb_array_elements(COALESCE(c.leaders, '[]'::jsonb)) AS l
            WHERE lower(l->>'email') = public.current_app_email()
        )
        OR EXISTS (
            SELECT 1 FROM jsonb_array_elements(COALESCE(c.supervisors, '[]'::jsonb)) AS s
            WHERE lower(s->>'email') = public.current_app_email()
        )
      )
    UNION
    SELECT cm.cell_id
    FROM public.cell_members cm
    JOIN public.members m ON m.id = cm.member_id
    WHERE cm.role IN ('leader', 'supervisor')
      AND public.current_app_email() IS NOT NULL
      AND lower(m.email) = public.current_app_email()
    UNION
    SELECT c.id
    FROM public.cells c
    WHERE c.name ILIKE '%louvor%'
      AND EXISTS (
          SELECT 1 FROM public.app_profiles p
          WHERE p.id = auth.uid() AND p.is_louvor_member
      )
$$;

-- Membros das células sob responsabilidade da pessoa logada
CREATE OR REPLACE FUNCTION public.my_cell_member_ids()
RETURNS SETOF BIGINT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
    SELECT cm.member_id
    FROM public.cell_members cm
    WHERE cm.cell_id IN (SELECT public.my_cell_ids())
$$;

-- Cadastro da própria pessoa logada em members (pelo e-mail)
CREATE OR REPLACE FUNCTION public.my_member_ids()
RETURNS SETOF BIGINT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
SET row_security = off
AS $$
    SELECT m.id
    FROM public.members m
    WHERE public.current_app_email() IS NOT NULL
      AND lower(m.email) = public.current_app_email()
$$;

DROP POLICY IF EXISTS "members_select_scoped" ON public.members;
CREATE POLICY "members_select_scoped"
    ON public.members FOR SELECT TO authenticated
    USING (
        public.is_admin_or_pastor()
        OR id IN (SELECT public.my_member_ids())
        OR id IN (SELECT public.my_cell_member_ids())
    );

DROP POLICY IF EXISTS "cell_members_select_scoped" ON public.cell_members;
CREATE POLICY "cell_members_select_scoped"
    ON public.cell_members FOR SELECT TO authenticated
    USING (
        public.is_admin_or_pastor()
        OR cell_id IN (SELECT public.my_cell_ids())
        OR member_id IN (SELECT public.my_member_ids())
    );

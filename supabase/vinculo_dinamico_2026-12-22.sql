-- =========================================================================
-- VÍNCULO DINÂMICO POR CÉLULA/REDE — 22/12/2026
-- Igreja Nova Aliança Esperança
--
-- Regra (aprovada pelo dono em 22/12/2026):
--   * admin e pastor enxergam tudo;
--   * líder enxerga somente a(s) célula(s) que lidera;
--   * supervisor enxerga somente a(s) célula(s) que supervisiona;
--   * membro do louvor enxerga a célula do Ministério de Louvor;
--   * cada pessoa sempre enxerga o próprio cadastro.
--
-- A fonte da liderança é o cadastro sincronizado da inChurch
-- (cells.leaders / cells.supervisors, casados pelo e-mail do perfil).
-- Célula nova, rede nova (cells.category) ou troca de líder na inChurch
-- mudam o acesso automaticamente na sincronização seguinte, sem editar
-- permissão manualmente. O vínculo membro<->célula (cell_members) é
-- mantido no painel, porque a inChurch não entrega essa relação.
--
-- Idempotente: pode rodar mais de uma vez.
-- =========================================================================

-- 1. Funções auxiliares ----------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_app_email()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT lower(email) FROM public.app_profiles WHERE id = auth.uid()
$$;

CREATE OR REPLACE FUNCTION public.is_admin_or_pastor()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE(public.current_app_role() IN ('admin', 'pastor'), false)
$$;

-- Células sob responsabilidade da pessoa logada, calculadas na hora
-- a partir dos dados sincronizados da inChurch.
CREATE OR REPLACE FUNCTION public.my_cell_ids()
RETURNS SETOF BIGINT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    -- Líder ou supervisor no cadastro da célula (inChurch)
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
    -- Líder ou supervisor registrado no vínculo do painel
    SELECT cm.cell_id
    FROM public.cell_members cm
    JOIN public.members m ON m.id = cm.member_id
    WHERE cm.role IN ('leader', 'supervisor')
      AND public.current_app_email() IS NOT NULL
      AND lower(m.email) = public.current_app_email()
    UNION
    -- Membro do louvor: célula do Ministério de Louvor
    SELECT c.id
    FROM public.cells c
    WHERE c.name ILIKE '%louvor%'
      AND EXISTS (
          SELECT 1 FROM public.app_profiles p
          WHERE p.id = auth.uid() AND p.is_louvor_member
      )
$$;

-- 2. Políticas de leitura restrita por célula ------------------------------
DROP POLICY IF EXISTS "members_select_leadership" ON public.members;
DROP POLICY IF EXISTS "members_select_scoped" ON public.members;
CREATE POLICY "members_select_scoped"
    ON public.members FOR SELECT TO authenticated
    USING (
        public.is_admin_or_pastor()
        OR (public.current_app_email() IS NOT NULL
            AND lower(email) = public.current_app_email())
        OR id IN (
            SELECT cm.member_id FROM public.cell_members cm
            WHERE cm.cell_id IN (SELECT public.my_cell_ids())
        )
    );

DROP POLICY IF EXISTS "cells_select_leadership" ON public.cells;
DROP POLICY IF EXISTS "cells_select_scoped" ON public.cells;
CREATE POLICY "cells_select_scoped"
    ON public.cells FOR SELECT TO authenticated
    USING (
        public.is_admin_or_pastor()
        OR id IN (SELECT public.my_cell_ids())
    );

DROP POLICY IF EXISTS "cell_members_select_leadership" ON public.cell_members;
DROP POLICY IF EXISTS "cell_members_select_scoped" ON public.cell_members;
CREATE POLICY "cell_members_select_scoped"
    ON public.cell_members FOR SELECT TO authenticated
    USING (
        public.is_admin_or_pastor()
        OR cell_id IN (SELECT public.my_cell_ids())
        OR member_id IN (
            SELECT m.id FROM public.members m
            WHERE public.current_app_email() IS NOT NULL
              AND lower(m.email) = public.current_app_email()
        )
    );

-- Status de sincronização: só admin/pastor
DROP POLICY IF EXISTS "sync_status_select_leadership" ON public.sync_status;
DROP POLICY IF EXISTS "sync_status_select_admin_pastor" ON public.sync_status;
CREATE POLICY "sync_status_select_admin_pastor"
    ON public.sync_status FOR SELECT TO authenticated
    USING (public.is_admin_or_pastor());

-- 3. Líder/supervisor gerencia a lista da própria célula -------------------
DROP POLICY IF EXISTS "cell_members_insert_own_cell" ON public.cell_members;
CREATE POLICY "cell_members_insert_own_cell"
    ON public.cell_members FOR INSERT TO authenticated
    WITH CHECK (cell_id IN (SELECT public.my_cell_ids()));

DROP POLICY IF EXISTS "cell_members_update_own_cell" ON public.cell_members;
CREATE POLICY "cell_members_update_own_cell"
    ON public.cell_members FOR UPDATE TO authenticated
    USING (cell_id IN (SELECT public.my_cell_ids()))
    WITH CHECK (cell_id IN (SELECT public.my_cell_ids()));

DROP POLICY IF EXISTS "cell_members_delete_own_cell" ON public.cell_members;
CREATE POLICY "cell_members_delete_own_cell"
    ON public.cell_members FOR DELETE TO authenticated
    USING (cell_id IN (SELECT public.my_cell_ids()));

-- Escrita em members/cells continua só admin/pastor (políticas existentes
-- members_write_admin_pastor, cells_write_admin_pastor e
-- cell_members_write_admin_pastor permanecem).

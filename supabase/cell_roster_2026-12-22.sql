-- =========================================================================
-- LISTA DE MEMBROS POR CÉLULA — 22/12/2026
-- A inChurch não entrega o vínculo membro<->célula, então a lista de
-- cada célula é mantida no painel (cell_roster), semeada das listas
-- da liderança. member_id liga ao cadastro sincronizado quando o
-- casamento é inequívoco; nomes ainda sem cadastro ficam só com
-- display_name até serem registrados na inChurch.
-- Acesso segue o vínculo dinâmico: líder/supervisor só a própria
-- célula, admin/pastor tudo. Idempotente.
-- =========================================================================

CREATE TABLE IF NOT EXISTS public.cell_roster (
    id BIGSERIAL PRIMARY KEY,
    cell_id BIGINT NOT NULL REFERENCES public.cells(id) ON DELETE CASCADE,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member'
        CHECK (role IN ('leader', 'supervisor', 'member')),
    member_id BIGINT REFERENCES public.members(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),
    UNIQUE (cell_id, display_name, role)
);

CREATE INDEX IF NOT EXISTS idx_cell_roster_cell ON public.cell_roster (cell_id);

ALTER TABLE public.cell_roster ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "cell_roster_select_scoped" ON public.cell_roster;
CREATE POLICY "cell_roster_select_scoped"
    ON public.cell_roster FOR SELECT TO authenticated
    USING (
        public.is_admin_or_pastor()
        OR cell_id IN (SELECT public.my_cell_ids())
    );

DROP POLICY IF EXISTS "cell_roster_write_own_cell" ON public.cell_roster;
CREATE POLICY "cell_roster_write_own_cell"
    ON public.cell_roster FOR ALL TO authenticated
    USING (
        public.is_admin_or_pastor()
        OR cell_id IN (SELECT public.my_cell_ids())
    )
    WITH CHECK (
        public.is_admin_or_pastor()
        OR cell_id IN (SELECT public.my_cell_ids())
    );

REVOKE ALL ON public.cell_roster FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cell_roster TO authenticated;

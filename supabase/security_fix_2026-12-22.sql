-- =========================================================================
-- CORREÇÃO DE SEGURANÇA — 22/12/2026
-- Igreja Nova Aliança Esperança (site + painel da liderança)
--
-- O que este script faz (idempotente, pode rodar mais de uma vez):
--   1. Cria public.app_profiles (cargo de cada usuário do Supabase Auth).
--   2. Garante as tabelas públicas church_words / church_news.
--   3. Liga RLS em TODAS as tabelas e apaga TODAS as políticas antigas
--      (incluindo as permissivas "USING (true)").
--   4. Fecha dados pessoais: members, cells, cell_members e sync_status
--      só podem ser lidos por usuário logado COM cargo liberado, e só
--      podem ser alterados por admin/pastor.
--   5. Mantém público apenas o que é do site: events (show_on_site),
--      church_words e church_news — somente leitura.
--   6. Se existir a tabela antiga app_users (senhas em hash no navegador),
--      ela fica sem nenhum acesso pela API.
--
-- ANTES de rodar: crie os usuários em Authentication > Users no painel do
-- Supabase (e-mail + senha nova, diferente de qualquer senha já exposta).
-- DEPOIS de rodar: cadastre o perfil de cada usuário (modelo no fim do
-- arquivo). Sem perfil, a pessoa até autentica, mas não acessa o painel.
-- =========================================================================

-- 1. Perfis/cargos ligados ao Supabase Auth -------------------------------
CREATE TABLE IF NOT EXISTS public.app_profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    username TEXT UNIQUE,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'pastor', 'supervisor', 'leader', 'louvor')),
    network TEXT,
    supervisor_name TEXT,
    is_louvor_member BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

-- 2. Tabelas públicas do site ---------------------------------------------
CREATE TABLE IF NOT EXISTS public.church_words (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    subtitle TEXT,
    preacher TEXT,
    "preacherRole" TEXT,
    date DATE,
    reference TEXT,
    image TEXT,
    category TEXT,
    summary TEXT,
    content TEXT,
    "audioUrl" TEXT,
    "videoUrl" TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.church_news (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    date DATE,
    category TEXT,
    badge TEXT,
    image TEXT,
    summary TEXT,
    content TEXT,
    author TEXT,
    featured BOOLEAN DEFAULT false,
    evergreen BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.church_news ADD COLUMN IF NOT EXISTS evergreen BOOLEAN DEFAULT false;

-- 3. Funções auxiliares (SECURITY DEFINER evita recursão de RLS) ----------
CREATE OR REPLACE FUNCTION public.current_app_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT role FROM public.app_profiles WHERE id = auth.uid()
$$;

CREATE OR REPLACE FUNCTION public.has_app_profile()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (SELECT 1 FROM public.app_profiles WHERE id = auth.uid())
$$;

-- 4. RLS ligada e políticas antigas removidas ------------------------------
DO $$
DECLARE
    t TEXT;
    pol RECORD;
BEGIN
    FOREACH t IN ARRAY ARRAY[
        'members', 'cells', 'cell_members', 'sync_status',
        'events', 'church_words', 'church_news', 'app_profiles', 'app_users'
    ]
    LOOP
        IF to_regclass('public.' || t) IS NOT NULL THEN
            EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
            FOR pol IN
                SELECT policyname FROM pg_policies
                WHERE schemaname = 'public' AND tablename = t
            LOOP
                EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, t);
            END LOOP;
        END IF;
    END LOOP;
END $$;

-- 5. Perfis: cada um lê o próprio; só admin gerencia ----------------------
CREATE POLICY "app_profiles_select_own_or_admin"
    ON public.app_profiles FOR SELECT TO authenticated
    USING (id = auth.uid() OR public.current_app_role() = 'admin');

CREATE POLICY "app_profiles_write_admin"
    ON public.app_profiles FOR ALL TO authenticated
    USING (public.current_app_role() = 'admin')
    WITH CHECK (public.current_app_role() = 'admin');

-- 6. Dados pessoais: leitura só com cargo; escrita só admin/pastor --------
CREATE POLICY "members_select_leadership"
    ON public.members FOR SELECT TO authenticated
    USING (public.has_app_profile());

CREATE POLICY "members_write_admin_pastor"
    ON public.members FOR ALL TO authenticated
    USING (public.current_app_role() IN ('admin', 'pastor'))
    WITH CHECK (public.current_app_role() IN ('admin', 'pastor'));

CREATE POLICY "cells_select_leadership"
    ON public.cells FOR SELECT TO authenticated
    USING (public.has_app_profile());

CREATE POLICY "cells_write_admin_pastor"
    ON public.cells FOR ALL TO authenticated
    USING (public.current_app_role() IN ('admin', 'pastor'))
    WITH CHECK (public.current_app_role() IN ('admin', 'pastor'));

CREATE POLICY "cell_members_select_leadership"
    ON public.cell_members FOR SELECT TO authenticated
    USING (public.has_app_profile());

CREATE POLICY "cell_members_write_admin_pastor"
    ON public.cell_members FOR ALL TO authenticated
    USING (public.current_app_role() IN ('admin', 'pastor'))
    WITH CHECK (public.current_app_role() IN ('admin', 'pastor'));

CREATE POLICY "sync_status_select_leadership"
    ON public.sync_status FOR SELECT TO authenticated
    USING (public.has_app_profile());

CREATE POLICY "sync_status_write_admin_pastor"
    ON public.sync_status FOR ALL TO authenticated
    USING (public.current_app_role() IN ('admin', 'pastor'))
    WITH CHECK (public.current_app_role() IN ('admin', 'pastor'));

-- 7. Conteúdo público do site: leitura para todos, escrita admin/pastor ---
CREATE POLICY "events_public_select"
    ON public.events FOR SELECT TO anon, authenticated
    USING (show_on_site IS DISTINCT FROM false);

CREATE POLICY "events_write_admin_pastor"
    ON public.events FOR ALL TO authenticated
    USING (public.current_app_role() IN ('admin', 'pastor'))
    WITH CHECK (public.current_app_role() IN ('admin', 'pastor'));

CREATE POLICY "church_words_public_select"
    ON public.church_words FOR SELECT TO anon, authenticated
    USING (true);

CREATE POLICY "church_words_write_admin_pastor"
    ON public.church_words FOR ALL TO authenticated
    USING (public.current_app_role() IN ('admin', 'pastor'))
    WITH CHECK (public.current_app_role() IN ('admin', 'pastor'));

CREATE POLICY "church_news_public_select"
    ON public.church_news FOR SELECT TO anon, authenticated
    USING (true);

CREATE POLICY "church_news_write_admin_pastor"
    ON public.church_news FOR ALL TO authenticated
    USING (public.current_app_role() IN ('admin', 'pastor'))
    WITH CHECK (public.current_app_role() IN ('admin', 'pastor'));

-- 8. Grants: anônimo não encosta em dado pessoal ---------------------------
REVOKE ALL ON public.members, public.cells, public.cell_members,
              public.sync_status, public.app_profiles FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE
    ON public.members, public.cells, public.cell_members,
       public.sync_status, public.app_profiles TO authenticated;
GRANT SELECT ON public.events, public.church_words, public.church_news
    TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE
    ON public.events, public.church_words, public.church_news TO authenticated;

-- Tabela antiga de senhas: nenhum acesso pela API (RLS sem políticas).
DO $$
BEGIN
    IF to_regclass('public.app_users') IS NOT NULL THEN
        EXECUTE 'REVOKE ALL ON public.app_users FROM anon, authenticated';
    END IF;
END $$;

-- =========================================================================
-- CADASTRO DOS PERFIS (rode depois de criar os usuários no Auth)
-- Troque os valores de exemplo. O e-mail precisa ser o mesmo do Auth.
-- =========================================================================
-- INSERT INTO public.app_profiles (id, username, name, email, role, is_louvor_member)
-- SELECT id, 'admin', 'Nome do Administrador', email, 'admin', true
-- FROM auth.users WHERE email = 'admin@exemplo.com'
-- ON CONFLICT (id) DO UPDATE
--   SET role = EXCLUDED.role, name = EXCLUDED.name, email = EXCLUDED.email;
--
-- Repita para pastor/supervisor/leader/louvor, ajustando role, network,
-- supervisor_name e is_louvor_member de cada pessoa.

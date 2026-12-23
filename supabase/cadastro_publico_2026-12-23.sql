-- Cadastro público: visitante e membro — 2026-12-23
alter table public.app_profiles drop constraint if exists app_profiles_role_check;
alter table public.app_profiles add constraint app_profiles_role_check
  check (role in ('admin','pastor','supervisor','leader','louvor','member','kids','visitor'));
alter table public.app_profiles add column if not exists phone text;

create table if not exists public.signup_requests (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  full_name text not null,
  phone text,
  kind text not null check (kind in ('visitor','member')),
  cell_id bigint references public.cells(id) on delete set null,
  cell_name text,
  data jsonb not null default '{}'::jsonb,
  status text not null default 'aguardando_confirmacao'
    check (status in ('aguardando_confirmacao','confirmado','exportado','erro_exportacao')),
  inchurch_person_id bigint,
  export_error text,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  exported_at timestamptz
);
alter table public.signup_requests enable row level security;
drop policy if exists signup_requests_admin on public.signup_requests;
create policy signup_requests_admin on public.signup_requests
  for all to authenticated
  using (public.is_admin_or_pastor()) with check (public.is_admin_or_pastor());
drop policy if exists signup_requests_own_select on public.signup_requests;
create policy signup_requests_own_select on public.signup_requests
  for select to authenticated
  using (lower(email) = public.current_app_email());
revoke all on public.signup_requests from anon;
grant select, insert, update, delete on public.signup_requests to authenticated;

notify pgrst, 'reload schema';

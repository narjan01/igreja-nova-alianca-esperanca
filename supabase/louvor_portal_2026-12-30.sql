-- Portal do Louvor (réplica Sheets+Apps Script) — dados reais no Supabase
-- Acesso pelo cadastro geral do site: membro do louvor visualiza e paga;
-- só administrador do louvor (flag) ou admin/pastor do site edita.
alter table public.app_profiles add column if not exists is_louvor_admin boolean not null default false;
create or replace function public.is_louvor_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin_or_pastor() or exists (
    select 1 from public.app_profiles
    where lower(email) = public.current_app_email() and is_louvor_admin
  );
$$;
create or replace function public.is_louvor_team() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin_or_pastor() or exists (
    select 1 from public.app_profiles
    where lower(email) = public.current_app_email()
      and (is_louvor_member or role = 'louvor')
  );
$$;

create table if not exists public.louvor_members (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  function text not null default '',
  active boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.louvor_monthly (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.louvor_members(id) on delete cascade,
  year int not null, month int not null check (month between 1 and 12),
  status text not null default 'pendente' check (status in ('pago','pendente','adiantamento')),
  paid_at timestamptz,
  unique (member_id, year, month)
);
create table if not exists public.louvor_entries (
  id uuid primary key default gen_random_uuid(),
  year int not null, month int not null check (month between 1 and 12),
  kind text not null check (kind in ('despesa','oferta')),
  description text not null default '',
  amount numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.louvor_confra (
  id uuid primary key default gen_random_uuid(),
  year int not null default 2026,
  name text not null,
  invited_by text not null default '',
  kinship text not null default '',
  set_status text not null default 'pendente' check (set_status in ('pago','pendente')),
  out_status text not null default 'pendente' check (out_status in ('pago','pendente')),
  nov_status text not null default 'pendente' check (nov_status in ('pago','pendente')),
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.louvor_events (
  id uuid primary key default gen_random_uuid(),
  event_date date not null,
  title text not null,
  category text not null default 'Reunião Geral',
  escalados text[] not null default '{}',
  created_at timestamptz not null default now()
);
create table if not exists public.louvor_attendance (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.louvor_events(id) on delete cascade,
  member_name text not null,
  status text not null default 'pendente' check (status in ('presente','falta','pendente')),
  unique (event_id, member_name)
);
create table if not exists public.louvor_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb
);
insert into public.louvor_settings (key, value) values ('config', '{"monthlyFee":10,"confraFee":15,"openingBalance":0}'::jsonb)
on conflict (key) do nothing;

alter table public.louvor_members enable row level security;
alter table public.louvor_monthly enable row level security;
alter table public.louvor_entries enable row level security;
alter table public.louvor_confra enable row level security;
alter table public.louvor_events enable row level security;
alter table public.louvor_attendance enable row level security;
alter table public.louvor_settings enable row level security;

drop policy if exists louvor_read on public.louvor_members;
create policy louvor_read on public.louvor_members for select using (public.is_louvor_team());
drop policy if exists louvor_write on public.louvor_members;
create policy louvor_write on public.louvor_members for all using (public.is_louvor_admin()) with check (public.is_louvor_admin());
drop policy if exists louvor_read on public.louvor_monthly;
create policy louvor_read on public.louvor_monthly for select using (public.is_louvor_team());
drop policy if exists louvor_write on public.louvor_monthly;
create policy louvor_write on public.louvor_monthly for all using (public.is_louvor_admin()) with check (public.is_louvor_admin());
drop policy if exists louvor_read on public.louvor_entries;
create policy louvor_read on public.louvor_entries for select using (public.is_louvor_team());
drop policy if exists louvor_write on public.louvor_entries;
create policy louvor_write on public.louvor_entries for all using (public.is_louvor_admin()) with check (public.is_louvor_admin());
drop policy if exists louvor_read on public.louvor_confra;
create policy louvor_read on public.louvor_confra for select using (public.is_louvor_team());
drop policy if exists louvor_write on public.louvor_confra;
create policy louvor_write on public.louvor_confra for all using (public.is_louvor_admin()) with check (public.is_louvor_admin());
drop policy if exists louvor_read on public.louvor_events;
create policy louvor_read on public.louvor_events for select using (public.is_louvor_team());
drop policy if exists louvor_write on public.louvor_events;
create policy louvor_write on public.louvor_events for all using (public.is_louvor_admin()) with check (public.is_louvor_admin());
drop policy if exists louvor_read on public.louvor_attendance;
create policy louvor_read on public.louvor_attendance for select using (public.is_louvor_team());
drop policy if exists louvor_write on public.louvor_attendance;
create policy louvor_write on public.louvor_attendance for all using (public.is_louvor_admin()) with check (public.is_louvor_admin());
drop policy if exists louvor_read on public.louvor_settings;
create policy louvor_read on public.louvor_settings for select using (public.is_louvor_team());
drop policy if exists louvor_write on public.louvor_settings;
create policy louvor_write on public.louvor_settings for all using (public.is_louvor_admin()) with check (public.is_louvor_admin());
notify pgrst, 'reload schema';

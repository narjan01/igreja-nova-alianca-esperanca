-- Módulo Financeiro (importado da inChurch + gestão local) — 2026-12-23
-- Tesoureiro é um acesso à parte (como o Louvor): a pessoa mantém o cargo
-- (supervisor, líder etc.) e ganha a flag is_tesoureiro.
alter table public.app_profiles add column if not exists is_tesoureiro boolean not null default false;

create or replace function public.is_finance_team()
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin_or_pastor() or exists (
    select 1 from public.app_profiles
    where email = public.current_app_email() and is_tesoureiro
  );
$$;

create table if not exists public.fin_accounts (
  id bigint primary key,
  name text not null,
  account_type text,
  is_active boolean default true,
  initial_balance numeric(14,2) default 0,
  current_balance numeric(14,2),
  raw_data jsonb,
  updated_at timestamptz not null default now()
);
create table if not exists public.fin_categories (
  id bigint primary key,
  name text not null,
  description text,
  transaction_type text,
  section text,
  raw_data jsonb,
  updated_at timestamptz not null default now()
);
create table if not exists public.fin_cost_centers (
  id bigint primary key,
  name text not null,
  description text,
  raw_data jsonb,
  updated_at timestamptz not null default now()
);
create table if not exists public.fin_suppliers (
  id bigint primary key,
  name text not null,
  email text,
  phone text,
  is_supplier boolean,
  is_payer boolean,
  updated_at timestamptz not null default now()
);
create table if not exists public.fin_entries (
  id uuid primary key default gen_random_uuid(),
  inchurch_id bigint unique,
  source text not null default 'local' check (source in ('inchurch','local')),
  description text not null default '',
  transaction_type text not null check (transaction_type in ('credit','debit')),
  amount numeric(14,2) not null default 0,
  paid_amount numeric(14,2),
  due_date date,
  accrual_date date,
  payment_date date,
  is_paid boolean not null default false,
  payment_method text,
  account_id bigint,
  account_name text,
  category_id bigint,
  category_name text,
  cost_center_name text,
  supplier_name text,
  status text,
  notes text,
  raw_data jsonb,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_fin_entries_dates on public.fin_entries (accrual_date, due_date, payment_date);
create index if not exists idx_fin_entries_type on public.fin_entries (transaction_type, is_paid);

-- Categorias locais complementares (despesa enxuta na inChurch)
create table if not exists public.fin_local_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  transaction_type text not null check (transaction_type in ('credit','debit')),
  created_at timestamptz not null default now(),
  unique (name, transaction_type)
);
insert into public.fin_local_categories (name, transaction_type) values
  ('Aluguel','debit'),('Pessoal / Salários','debit'),('Missões','debit'),
  ('Ação Social','debit'),('Água','debit'),('Internet / Telefone','debit'),
  ('Material de Limpeza','debit'),('Som e Mídia','debit'),('Transporte','debit'),
  ('Eventos','debit'),('Administrativo','debit'),('Outras Despesas','debit')
on conflict do nothing;

do $$
declare t text;
begin
  foreach t in array array['fin_accounts','fin_categories','fin_cost_centers','fin_suppliers','fin_entries','fin_local_categories']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_finance', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_finance_team()) with check (public.is_finance_team())', t || '_finance', t);
  end loop;
end $$;
notify pgrst, 'reload schema';

-- Contas criadas no painel (a inChurch só entra por sincronização)
create table if not exists public.fin_local_accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  initial_balance numeric(14,2) not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.fin_local_accounts enable row level security;
drop policy if exists fin_local_accounts_finance on public.fin_local_accounts;
create policy fin_local_accounts_finance on public.fin_local_accounts
  for all to authenticated
  using (public.is_finance_team()) with check (public.is_finance_team());
notify pgrst, 'reload schema';

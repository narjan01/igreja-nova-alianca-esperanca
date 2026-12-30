-- Controle de Consolidações (réplica Rede Ekballo, para todas as redes/células)
-- Líder: só a própria célula. Supervisor: células da sua rede (supervisiona).
-- Pastor/Admin: todas. Escopo via my_cell_ids() (inChurch, dinâmico).
create table if not exists public.consolidations (
  id uuid primary key default gen_random_uuid(),
  legacy_id text,
  cell_id bigint not null references public.cells(id) on delete cascade,
  cell_name text not null default '',
  kind text not null default 'Consolidação' check (kind in ('Consolidação','Acolhimento')),
  consolidator text not null default '',
  integrated text not null,
  step int not null default 0 check (step between 0 and 12),
  record_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists consolidations_integrated_unique
  on public.consolidations (lower(trim(integrated)));
create table if not exists public.consolidation_agenda (
  id uuid primary key default gen_random_uuid(),
  consolidation_id uuid references public.consolidations(id) on delete cascade,
  cell_id bigint not null references public.cells(id) on delete cascade,
  cell_name text not null default '',
  integrated text not null default '',
  consolidator text not null default '',
  step int not null default 0,
  meeting_date date,
  created_at timestamptz not null default now()
);
create table if not exists public.consolidation_history (
  id uuid primary key default gen_random_uuid(),
  consolidation_id uuid references public.consolidations(id) on delete set null,
  legacy_id text,
  action text not null,
  cell_id bigint,
  cell_name text not null default '',
  kind text not null default '',
  consolidator text not null default '',
  integrated text not null default '',
  step text not null default '',
  event_date text not null default '',
  created_at timestamptz not null default now()
);
alter table public.consolidations enable row level security;
alter table public.consolidation_agenda enable row level security;
alter table public.consolidation_history enable row level security;
drop policy if exists consolidations_scope on public.consolidations;
create policy consolidations_scope on public.consolidations for all
  using (public.is_admin_or_pastor() or cell_id in (select public.my_cell_ids()))
  with check (public.is_admin_or_pastor() or cell_id in (select public.my_cell_ids()));
drop policy if exists consolidation_agenda_scope on public.consolidation_agenda;
create policy consolidation_agenda_scope on public.consolidation_agenda for all
  using (public.is_admin_or_pastor() or cell_id in (select public.my_cell_ids()))
  with check (public.is_admin_or_pastor() or cell_id in (select public.my_cell_ids()));
drop policy if exists consolidation_history_scope on public.consolidation_history;
create policy consolidation_history_scope on public.consolidation_history for all
  using (public.is_admin_or_pastor() or cell_id in (select public.my_cell_ids()))
  with check (public.is_admin_or_pastor() or cell_id in (select public.my_cell_ids()));
notify pgrst, 'reload schema';
alter table public.consolidations add column if not exists consolidator_member_ids bigint[] not null default '{}';
alter table public.consolidations add column if not exists integrated_member_ids bigint[] not null default '{}';
alter table public.consolidations add column if not exists photo_url text;

-- Membro da célula: vê só consolidações em que participa e cadastra
-- apenas sendo acolhedor (obrigatório).
create or replace function public.my_member_id()
returns bigint language sql stable security definer set search_path = public as $$
  select id from public.members where lower(email) = public.current_app_email() limit 1
$$;
drop policy if exists consolidations_scope on public.consolidations;
create policy consolidations_select on public.consolidations for select
  using (public.is_admin_or_pastor() or cell_id in (select public.my_cell_ids())
    or public.my_member_id() = any(consolidator_member_ids)
    or public.my_member_id() = any(integrated_member_ids));
create policy consolidations_insert on public.consolidations for insert
  with check (public.is_admin_or_pastor() or cell_id in (select public.my_cell_ids())
    or public.my_member_id() = any(consolidator_member_ids));
create policy consolidations_update on public.consolidations for update
  using (public.is_admin_or_pastor() or cell_id in (select public.my_cell_ids())
    or public.my_member_id() = any(consolidator_member_ids))
  with check (public.is_admin_or_pastor() or cell_id in (select public.my_cell_ids())
    or public.my_member_id() = any(consolidator_member_ids));
create policy consolidations_delete on public.consolidations for delete
  using (public.is_admin_or_pastor() or cell_id in (select public.my_cell_ids()));
drop policy if exists consolidation_agenda_scope on public.consolidation_agenda;
create policy consolidation_agenda_scope on public.consolidation_agenda for all
  using (public.is_admin_or_pastor() or cell_id in (select public.my_cell_ids())
    or exists (select 1 from public.consolidations c where c.id = consolidation_id
      and (public.my_member_id() = any(c.consolidator_member_ids) or public.my_member_id() = any(c.integrated_member_ids))))
  with check (public.is_admin_or_pastor() or cell_id in (select public.my_cell_ids())
    or exists (select 1 from public.consolidations c where c.id = consolidation_id
      and public.my_member_id() = any(c.consolidator_member_ids)));
drop policy if exists consolidation_history_scope on public.consolidation_history;
create policy consolidation_history_scope on public.consolidation_history for all
  using (public.is_admin_or_pastor() or cell_id in (select public.my_cell_ids())
    or exists (select 1 from public.consolidations c where c.id = consolidation_id
      and (public.my_member_id() = any(c.consolidator_member_ids) or public.my_member_id() = any(c.integrated_member_ids))))
  with check (public.is_admin_or_pastor() or cell_id in (select public.my_cell_ids())
    or exists (select 1 from public.consolidations c where c.id = consolidation_id
      and public.my_member_id() = any(c.consolidator_member_ids)));
notify pgrst, 'reload schema';

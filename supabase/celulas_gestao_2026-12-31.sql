alter table public.cells add column if not exists banner_url text;
create table if not exists public.cell_sync_queue(
 id uuid primary key default gen_random_uuid(), cell_id bigint references public.cells(id) on delete cascade,
 kind text not null, payload jsonb not null default '{}', status text not null default 'pendente',
 error text, created_by text, created_at timestamptz default now(), synced_at timestamptz);
alter table public.cell_sync_queue enable row level security;
drop policy if exists cell_sync_scope on public.cell_sync_queue;
create policy cell_sync_scope on public.cell_sync_queue for all
 using (public.is_admin_or_pastor() or cell_id in (select public.my_cell_ids()))
 with check (public.is_admin_or_pastor() or cell_id in (select public.my_cell_ids()));
drop policy if exists cells_update_scope on public.cells;
create policy cells_update_scope on public.cells for update
 using (public.is_admin_or_pastor() or id in (select public.my_cell_ids()))
 with check (public.is_admin_or_pastor() or id in (select public.my_cell_ids()));
notify pgrst,'reload schema';

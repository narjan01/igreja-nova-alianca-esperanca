-- Relatórios de célula (líder lança presença/visitantes/valor/observações)
create table if not exists public.cell_reports (
  id uuid primary key default gen_random_uuid(),
  cell_id bigint not null references public.cells(id) on delete cascade,
  report_date date not null,
  present_names jsonb not null default '[]'::jsonb,
  visitors_count int not null default 0,
  visitors_names text,
  amount numeric(12,2),
  notes text,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (cell_id, report_date)
);
alter table public.cell_reports enable row level security;
drop policy if exists cell_reports_select on public.cell_reports;
create policy cell_reports_select on public.cell_reports for select
  using (public.is_admin_or_pastor() or cell_id in (select public.my_cell_ids())
         or cell_id in (select public.my_roster_cell_ids()));
drop policy if exists cell_reports_write on public.cell_reports;
create policy cell_reports_write on public.cell_reports for all
  using (public.is_admin_or_pastor() or cell_id in (select public.my_cell_ids()))
  with check (public.is_admin_or_pastor() or cell_id in (select public.my_cell_ids()));
notify pgrst, 'reload schema';

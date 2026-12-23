-- Área do membro: ver a própria célula e os colegas dela — 2026-12-23
create or replace function public.my_roster_cell_ids()
returns setof bigint language sql stable security definer set search_path = public as $$
  select distinct r.cell_id
  from public.cell_roster r
  join public.members m on m.id = r.member_id
  where lower(m.email) = public.current_app_email();
$$;

drop policy if exists cell_roster_select_member on public.cell_roster;
create policy cell_roster_select_member on public.cell_roster
  for select to authenticated
  using (cell_id in (select public.my_roster_cell_ids()));

drop policy if exists cells_select_member on public.cells;
create policy cells_select_member on public.cells
  for select to authenticated
  using (id in (select public.my_roster_cell_ids()));

notify pgrst, 'reload schema';

-- Trilhas RBAC: membro só lê a própria; líder célula, supervisor rede (my_cell_ids), pastor/admin global; estrutura só admin.
create or replace function public.is_trail_leadership() returns boolean language sql stable security definer set search_path=public as $$
 select coalesce((select role in ('admin','pastor','supervisor','leader') from public.app_profiles where lower(email)=lower(coalesce(auth.jwt()->>'email',''))),false) $$;
create or replace function public.can_manage_trail_enrollment(p_member_id bigint,p_email text) returns boolean language sql stable security definer set search_path=public as $$
 select public.is_admin_or_pastor() or (public.is_trail_leadership() and exists(
   select 1 from public.cell_roster r join public.members m on m.id=r.member_id
   where r.cell_id in (select public.my_cell_ids())
     and ((p_member_id is not null and r.member_id=p_member_id) or (p_email is not null and lower(m.email)=lower(p_email))))) $$;
-- limpa políticas antigas das tabelas de trilhas
do $$ declare p record; begin
 for p in select policyname,tablename from pg_policies where schemaname='public' and tablename in ('trails','trail_stages','trail_steps','trail_enrollments','trail_progress') loop
  execute format('drop policy if exists %I on public.%I',p.policyname,p.tablename); end loop; end $$;
alter table public.trails enable row level security; alter table public.trail_stages enable row level security;
alter table public.trail_steps enable row level security; alter table public.trail_enrollments enable row level security;
alter table public.trail_progress enable row level security;
create policy trails_select on public.trails for select using (public.current_app_role() is not null and public.current_app_role()<>'visitor' and ((is_active and not is_private) or public.is_trail_leadership()));
create policy trails_write_admin on public.trails for all using (public.current_app_role()='admin') with check (public.current_app_role()='admin');
create policy stages_select on public.trail_stages for select using (exists(select 1 from public.trails t where t.id=trail_id));
create policy stages_write_admin on public.trail_stages for all using (public.current_app_role()='admin') with check (public.current_app_role()='admin');
create policy steps_select on public.trail_steps for select using (exists(select 1 from public.trail_stages s where s.id=stage_id));
create policy steps_write_admin on public.trail_steps for all using (public.current_app_role()='admin') with check (public.current_app_role()='admin');
create policy enroll_select on public.trail_enrollments for select using (lower(coalesce(email,''))=lower(coalesce(auth.jwt()->>'email','')) or public.can_manage_trail_enrollment(member_id,email));
create policy enroll_insert on public.trail_enrollments for insert with check (public.can_manage_trail_enrollment(member_id,email));
create policy enroll_update on public.trail_enrollments for update using (public.can_manage_trail_enrollment(member_id,email)) with check (public.can_manage_trail_enrollment(member_id,email));
create policy enroll_delete on public.trail_enrollments for delete using (public.can_manage_trail_enrollment(member_id,email));
create policy progress_select on public.trail_progress for select using (exists(select 1 from public.trail_enrollments e where e.id=enrollment_id and (lower(coalesce(e.email,''))=lower(coalesce(auth.jwt()->>'email','')) or public.can_manage_trail_enrollment(e.member_id,e.email))));
create policy progress_write on public.trail_progress for all using (exists(select 1 from public.trail_enrollments e where e.id=enrollment_id and public.can_manage_trail_enrollment(e.member_id,e.email)))
 with check (exists(select 1 from public.trail_enrollments e where e.id=enrollment_id and public.can_manage_trail_enrollment(e.member_id,e.email)));
notify pgrst,'reload schema';
-- Etapas independentes fora de ordem:
drop trigger if exists trg_trail_sequential on public.trail_progress;
update public.trails set sequential=false;

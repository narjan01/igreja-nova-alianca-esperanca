-- Kids: permissão à parte (flag) + avaliação no check-out — 2026-12-23
alter table public.app_profiles add column if not exists is_kids_team_member boolean not null default false;

create or replace function public.is_kids_team()
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin_or_pastor()
    or coalesce(public.current_app_role() = 'kids', false)
    or exists (
      select 1 from public.app_profiles
      where email = public.current_app_email() and is_kids_team_member
    );
$$;

alter table public.kids_checkins add column if not exists behavior_score int
  check (behavior_score is null or (behavior_score >= 0 and behavior_score <= 5));
alter table public.kids_checkins add column if not exists checkout_notes text;

notify pgrst, 'reload schema';

-- Responsável enxerga os check-ins das próprias crianças (está na salinha / quando foi liberado)
drop policy if exists kids_checkins_select_guardian on public.kids_checkins;
create policy kids_checkins_select_guardian on public.kids_checkins
  for select to authenticated
  using (exists (
    select 1 from public.kids_guardians g
    where g.child_id = kids_checkins.child_id
      and lower(g.email) = public.current_app_email()
  ));

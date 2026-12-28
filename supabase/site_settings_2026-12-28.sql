create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.site_settings enable row level security;
drop policy if exists site_settings_select_public on public.site_settings;
create policy site_settings_select_public on public.site_settings for select using (true);
drop policy if exists site_settings_write_admin on public.site_settings;
create policy site_settings_write_admin on public.site_settings for all
  using (public.is_admin_or_pastor()) with check (public.is_admin_or_pastor());
insert into public.site_settings (key, value) values ('front', '{}'::jsonb) on conflict (key) do nothing;
notify pgrst, 'reload schema';

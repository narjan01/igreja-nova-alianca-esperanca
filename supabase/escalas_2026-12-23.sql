-- Módulo Escalas: quem faz o quê em cada culto.
-- Ao salvar, o painel dispara e-mail personalizado (Edge Function
-- send-schedule-email via Resend) com as instruções da função.
create table if not exists public.service_schedules (
  id uuid primary key default gen_random_uuid(),
  service_date date not null,
  service_name text not null,
  function_key text not null,
  function_label text not null,
  person_name text not null,
  person_email text,
  member_id bigint,
  instructions text not null default '',
  email_status text not null default 'pendente',
  email_sent_at timestamptz,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (service_date, service_name, function_key)
);

create index if not exists idx_service_schedules_date
  on public.service_schedules (service_date desc);

alter table public.service_schedules enable row level security;

drop policy if exists service_schedules_admin on public.service_schedules;
create policy service_schedules_admin on public.service_schedules
  for all using (public.is_admin_or_pastor())
  with check (public.is_admin_or_pastor());

drop policy if exists service_schedules_own_select on public.service_schedules;
create policy service_schedules_own_select on public.service_schedules
  for select using (lower(person_email) = public.current_app_email());

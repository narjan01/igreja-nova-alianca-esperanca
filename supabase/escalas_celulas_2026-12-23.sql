-- Escalas das células (limpeza/apoio) com e-mail em lote — 2026-12-23
create table if not exists public.cell_service_schedules (
  id uuid primary key default gen_random_uuid(),
  service_date date not null,
  service_name text not null,
  function_key text not null,
  function_label text not null,
  cell_id bigint not null,
  cell_name text not null,
  instructions text not null default '',
  email_status text not null default 'pendente',
  email_sent_at timestamptz,
  recipients_count int,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (service_date, service_name, function_key)
);
alter table public.cell_service_schedules enable row level security;
drop policy if exists cell_service_schedules_admin on public.cell_service_schedules;
create policy cell_service_schedules_admin on public.cell_service_schedules
  for all to authenticated
  using (public.is_admin_or_pastor())
  with check (public.is_admin_or_pastor());

-- Pregações dinâmicas via YouTube (canal NVA Esperança JP PB).
-- A sync automática (scripts/sync_youtube.py, no mesmo agendamento da inChurch)
-- lê o RSS público do canal e faz upsert aqui. Leitura pública; escrita só
-- pela service role (sync) ou admin/pastor.
create table if not exists public.sermons (
  video_id text primary key,
  title text not null,
  description text not null default '',
  published_at timestamptz not null,
  thumbnail_url text,
  channel_id text not null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_sermons_published_at
  on public.sermons (published_at desc);

alter table public.sermons enable row level security;

drop policy if exists sermons_select_public on public.sermons;
create policy sermons_select_public on public.sermons
  for select using (true);

drop policy if exists sermons_write_admin on public.sermons;
create policy sermons_write_admin on public.sermons
  for all using (public.is_admin_or_pastor())
  with check (public.is_admin_or_pastor());

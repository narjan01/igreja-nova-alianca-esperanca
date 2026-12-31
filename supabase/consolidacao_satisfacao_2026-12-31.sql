alter table public.consolidations add column if not exists satisfaction int check (satisfaction between 1 and 5);
alter table public.consolidations add column if not exists satisfaction_comment text;
alter table public.consolidations add column if not exists satisfaction_at timestamptz;
alter table public.consolidations add column if not exists rating_token uuid not null default gen_random_uuid();

create table if not exists public.first_access_codes (
  email text primary key, code_hash text not null,
  expires_at timestamptz not null, attempts int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.first_access_codes enable row level security;
alter table public.app_profiles add column if not exists auth_provider text not null default 'email';
alter table public.app_profiles add column if not exists has_password boolean not null default true;
notify pgrst, 'reload schema';

-- Relatórios importados da inChurch: status e origem
alter table public.cell_reports add column if not exists status text not null default 'preenchido';
alter table public.cell_reports add column if not exists source text not null default 'app';
alter table public.cell_reports add column if not exists present_count int;
notify pgrst, 'reload schema';

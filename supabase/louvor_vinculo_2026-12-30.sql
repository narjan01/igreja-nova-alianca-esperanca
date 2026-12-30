-- Vínculo membros do Louvor <-> cadastro geral + virada de mês + e-mail dia 1º
alter table public.louvor_members add column if not exists member_id bigint;
alter table public.louvor_members add column if not exists email text;

-- De/para automático por nome (sem acento/caixa; nome completo ou primeiro+último)
create extension if not exists unaccent;
update public.louvor_members lm
set member_id = m.id, email = m.email
from public.members m
where lm.member_id is null
  and (
    unaccent(lower(trim(m.full_name))) = unaccent(lower(trim(lm.name)))
    or unaccent(lower(trim(m.full_name))) like unaccent(lower(trim(lm.name))) || ' %'
  );

insert into public.louvor_settings (key, value) values ('email_template', '{
  "subject": "Taxa Ministerial - {mes}/{ano} - Ministério de Louvor",
  "body": "Olá {nome}, graça e paz!\n\nPassando para lembrar da taxa ministerial do Ministério de Louvor referente a {mes}/{ano}, no valor de {valor}.\n\nVocê pode pagar pelo Pix direto no painel do site (Área do Membro > Louvor > Recibo), tocando no botão PIX ao lado do seu nome. A baixa é automática.\n\nContamos com a sua contribuição para a manutenção do ministério. Deus abençoe!"
}'::jsonb) on conflict (key) do nothing;

select
  (select count(*) from louvor_members) total,
  (select count(*) from louvor_members where member_id is not null) vinculados,
  (select count(*) from louvor_members where email is not null and email <> '') com_email,
  (select string_agg(name, ', ' order by sort) from louvor_members where member_id is null) sem_vinculo;
alter table public.louvor_members add column if not exists removed_year int;
alter table public.louvor_members add column if not exists removed_month int;

alter table public.louvor_entries drop constraint if exists louvor_entries_kind_check;
alter table public.louvor_entries add constraint louvor_entries_kind_check check (kind in ('despesa','oferta','adiantamento'));

insert into public.louvor_settings (key, value) values ('reminder_template', '{
  "subject": "Lembrete: Taxa Ministerial - {mes}/{ano} - Ministério de Louvor",
  "body": "Olá {nome}, graça e paz!\n\nPassando para lembrar da taxa ministerial do Ministério de Louvor de {mes}/{ano}, no valor de {valor}, que ainda não consta como paga.\n\nVocê pode pagar pelo Pix direto no painel do site (Área do Membro > Louvor > Recibo), tocando no botão PIX ao lado do seu nome. A baixa é automática.\n\nSe já pagou, desconsidere. Deus abençoe!"
}'::jsonb) on conflict (key) do nothing;

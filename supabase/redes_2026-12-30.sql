alter table public.cells add column if not exists network text;
update public.cells set network = case
  when lower(name) like '%canaã%' or lower(name) like '%canaa%' or lower(name) like '%louvor%' then 'Ministérios'
  when lower(name) like '%amigos do noivo%' or lower(name) like '%getsêmani%' or lower(name) like '%getsemani%' or lower(name) like '%precursores%' then 'Rede Avivar'
  when lower(name) like '%fluir%' then 'Rede Despertar'
  when lower(name) like '%frutificar%' or lower(name) like '%kairós%' or lower(name) like '%kairos%' or lower(name) like '%luz do mundo%' or lower(name) like '%manancial%' or lower(name) like '%novo tempo%' then 'Rede Ekballo'
  when lower(name) like '%atraídas%' or lower(name) like '%atraidas%' or lower(name) like '%prostradas%' or lower(name) like '%renascer%' or lower(name) like '%restauração%' or lower(name) like '%restauracao%' then 'Rede Lapidação'
  when lower(name) like '%jardim da fé%' or lower(name) like '%jardim da fe%' then 'Rede Luz'
  else network end;
notify pgrst, 'reload schema';

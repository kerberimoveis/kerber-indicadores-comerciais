-- Agendamento do relatório diário Kerber Imóveis
-- Execute UMA ÚNICA VEZ no Supabase SQL Editor, depois de publicar a Edge Function
-- "relatorio-diario" e cadastrar CRON_SECRET nos Edge Function Secrets.
--
-- Antes de executar:
-- 1) Substitua o texto COLE_AQUI_O_MESMO_CRON_SECRET pelo valor de CRON_SECRET
--    cadastrado em Edge Functions > Secrets.
-- 2) Se já existir um job com esse nome, remova-o antes de executar novamente.

create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret(
  'https://onspunarilnyylvjxacs.supabase.co/functions/v1/relatorio-diario',
  'relatorio_diario_url',
  'URL da Edge Function do relatório diário'
);

select vault.create_secret(
  'COLE_AQUI_O_MESMO_CRON_SECRET',
  'relatorio_diario_cron_secret',
  'Segredo compartilhado para autenticar o cron do relatório diário'
);

select cron.schedule(
  'relatorio-diario-kerber',
  '0 3 * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'relatorio_diario_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'relatorio_diario_cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);

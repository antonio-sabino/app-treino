-- Tönus Dieta · 0005: dispara os Lembretes a cada minuto
-- Rode no SQL Editor DEPOIS de publicar a Edge Function meal-reminders.
-- URL do projeto app-treino (ref yfksusawrjnhpoaxbjen). Se o projeto mudar, troque aqui.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Remove um agendamento anterior com o mesmo nome (permite rodar de novo)
select cron.unschedule(jobid) from cron.job where jobname = 'lembretes-refeicoes';

select cron.schedule(
  'lembretes-refeicoes',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://yfksusawrjnhpoaxbjen.supabase.co/functions/v1/meal-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select value from public.app_secrets where name = 'cron_secret')
    ),
    body := '{"tick": true}'::jsonb
  );
  $$
);

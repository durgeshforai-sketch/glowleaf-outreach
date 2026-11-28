-- Run reminders / no-response timeouts every minute by calling the app's tick endpoint.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.unschedule(jobid) from cron.job where jobname = 'glowleaf-tick';

select cron.schedule(
  'glowleaf-tick',
  '* * * * *',
  $$ select net.http_get(url := 'https://glowleaf-outreach-gamma.vercel.app/api/tick', timeout_milliseconds := 30000); $$
);

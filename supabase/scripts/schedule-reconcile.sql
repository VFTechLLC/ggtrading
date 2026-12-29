-- Run in the Supabase SQL editor AFTER enabling pg_cron and pg_net (Database → Extensions) and creating the secret:
--   select vault.create_secret('<random string>', 'RECONCILE_TOKEN');
-- and setting the function secret: supabase secrets set RECONCILE_TOKEN=<the same string>
select cron.unschedule(jobid) from cron.job where jobname = 'billing-reconcile-daily';
select cron.schedule('billing-reconcile-daily', '0 9 * * *', $job$
  select net.http_post(
    url     := 'https://gbiribpgeolhwfsduluy.supabase.co/functions/v1/billing-reconcile',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'RECONCILE_TOKEN'),
      'Content-Type',  'application/json'),
    body    := '{}'::jsonb
  );
$job$);

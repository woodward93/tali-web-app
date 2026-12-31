/*
  # Send transaction reminders every day at 6pm Lagos time (17:00 UTC)

  Apply only once the /unsubscribe page is live, send-transaction-reminders and
  unsubscribe-reminders are deployed, and any other automation sending these
  reminders is off.
*/

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;

SELECT cron.schedule(
  'send-transaction-reminders',
  '0 17 * * *',
  $$
  SELECT net.http_post(
    url := 'https://mrdjlcvybphxeqmnbtpi.supabase.co/functions/v1/send-transaction-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  $$
);

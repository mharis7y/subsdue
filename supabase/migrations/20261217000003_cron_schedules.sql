-- SubsDue v2.0 scheduled push notification jobs (pg_cron + pg_net)
--
-- PREREQUISITE: Add these two secrets in Supabase Vault (SQL Editor or Dashboard -> Vault):
--   SELECT vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
--   SELECT vault.create_secret('<your-random-cron-secret>', 'cron_secret');
-- And set the same `CRON_SECRET` via `supabase secrets set CRON_SECRET=<your-random-cron-secret>`.

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

DO $$
DECLARE
    v_job_id BIGINT;
BEGIN
    -- Replace daily renewal reminder job if it already exists
    SELECT jobid INTO v_job_id FROM cron.job WHERE jobname = 'subsdue-renewal-reminders';
    IF v_job_id IS NOT NULL THEN
        PERFORM cron.unschedule(v_job_id);
    END IF;

    -- Replace weekly digest job if it already exists
    SELECT jobid INTO v_job_id FROM cron.job WHERE jobname = 'subsdue-weekly-digest';
    IF v_job_id IS NOT NULL THEN
        PERFORM cron.unschedule(v_job_id);
    END IF;
END;
$$;

-- Daily at 09:00 UTC: dispatch 7/5/3/1-day renewal & trial-end push reminders
SELECT cron.schedule(
    'subsdue-renewal-reminders',
    '0 9 * * *',
    $$
    SELECT net.http_post(
        url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url') || '/functions/v1/send-renewal-reminders',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret')
        ),
        body := '{}'::jsonb
    ) AS request_id;
    $$
);

-- Every Sunday at 09:00 UTC: dispatch weekly subscription spend digest
SELECT cron.schedule(
    'subsdue-weekly-digest',
    '0 9 * * 0',
    $$
    SELECT net.http_post(
        url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url') || '/functions/v1/send-weekly-digest',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret')
        ),
        body := '{}'::jsonb
    ) AS request_id;
    $$
);

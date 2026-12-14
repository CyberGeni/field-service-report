/*
  # Sending the reminders

  The phone keeps the reminder choices and hands the server a push subscription with a
  copy of them (20261214140000). This adds what the server needs to act on them.

  1. Changes
    - `push_subscriptions.timer_started_at` (timestamptz, optional): when the timer on
      that phone started, while it runs. The timer lives on the phone, so it reports
      here; the server reminds about a timer left going for six hours.
    - `push_sent`: one row per reminder sent to a phone, keyed by kind and the day (or
      person, or timer run) it was for, so a reminder goes out once however often the
      sender runs. Old rows are cleared after 60 days.
    - `save_push_subscription(...)`: stores this phone's subscription for the signed-in
      user. A phone that changes hands (one person signs out, another signs in) keeps
      its push endpoint, so the row moves to the new user rather than failing on the
      unique endpoint.
    - A pg_cron job every 15 minutes that calls the `send-reminders` edge function. The
      function's address and its shared secret are read from Vault
      (`trackah_reminders_url`, `trackah_cron_secret`), so neither is in this file; the
      job does nothing until both are set.

  2. Security
    - `push_sent` has row-level security on and no policies: only the service role,
      which the edge function uses, can read or write it.
    - `save_push_subscription` runs as its owner but only ever writes a row for
      `auth.uid()`, and refuses anyone not signed in. A push endpoint is a long random
      URL the push service hands to one browser, so knowing one is proof of holding it.
*/

ALTER TABLE push_subscriptions
  ADD COLUMN IF NOT EXISTS timer_started_at timestamptz;

CREATE TABLE IF NOT EXISTS push_sent (
  subscription_id uuid NOT NULL REFERENCES push_subscriptions(id) ON DELETE CASCADE,
  kind text NOT NULL,
  period text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (subscription_id, kind, period)
);

CREATE INDEX IF NOT EXISTS push_sent_sent_at_idx ON push_sent (sent_at);

ALTER TABLE push_sent ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.save_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_prefs jsonb,
  p_timezone text
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not signed in';
  END IF;

  INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, prefs, timezone, updated_at)
  VALUES (auth.uid(), p_endpoint, p_p256dh, p_auth, coalesce(p_prefs, '{}'::jsonb), coalesce(nullif(p_timezone, ''), 'UTC'), now())
  ON CONFLICT (endpoint) DO UPDATE SET
    user_id = excluded.user_id,
    p256dh = excluded.p256dh,
    auth = excluded.auth,
    prefs = excluded.prefs,
    timezone = excluded.timezone,
    -- A phone that changes hands does not carry the last person's timer over
    timer_started_at = CASE WHEN push_subscriptions.user_id = excluded.user_id THEN push_subscriptions.timer_started_at END,
    updated_at = now();
END;
$$;

REVOKE ALL ON FUNCTION public.save_push_subscription(text, text, text, jsonb, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.save_push_subscription(text, text, text, jsonb, text) TO authenticated;

-- ── The schedule ─────────────────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION public.run_trackah_reminders() RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target text;
  secret text;
BEGIN
  SELECT decrypted_secret INTO target FROM vault.decrypted_secrets WHERE name = 'trackah_reminders_url';
  SELECT decrypted_secret INTO secret FROM vault.decrypted_secrets WHERE name = 'trackah_cron_secret';
  IF target IS NULL OR secret IS NULL THEN
    RETURN;
  END IF;

  PERFORM net.http_post(
    url := target,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  );

  DELETE FROM push_sent WHERE sent_at < now() - interval '60 days';
END;
$$;

REVOKE ALL ON FUNCTION public.run_trackah_reminders() FROM public, anon, authenticated;

SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'trackah-reminders';
SELECT cron.schedule('trackah-reminders', '*/15 * * * *', 'SELECT public.run_trackah_reminders()');

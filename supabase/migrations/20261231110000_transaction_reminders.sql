/*
  # Daily transaction reminders

  - transaction_reminders: when each business was last reminded, and whether its
    owner has unsubscribed. Only the edge functions (service role) can use it.
  - claim_transaction_reminders: picks businesses that have added no
    transactions today (Lagos time) and marks them as reminded in the same
    step, so nobody gets two emails in a day.
  - is_cron_secret: lets send-transaction-reminders check that the call came
    from the scheduled job. The secret is generated here and stays in Vault.
*/

CREATE TABLE IF NOT EXISTS public.transaction_reminders (
  business_id uuid PRIMARY KEY REFERENCES public.businesses(id) ON DELETE CASCADE,
  unsubscribe_token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  last_sent_on date,
  unsubscribed_at timestamptz
);

ALTER TABLE public.transaction_reminders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.transaction_reminders FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.claim_transaction_reminders(batch_size integer)
RETURNS TABLE (business_id uuid, email text, first_name text, unsubscribe_token uuid)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH today AS (
    SELECT
      (now() AT TIME ZONE 'Africa/Lagos')::date AS day,
      date_trunc('day', now() AT TIME ZONE 'Africa/Lagos') AT TIME ZONE 'Africa/Lagos' AS starts_at
  ),
  due AS (
    SELECT b.id, u.email, p.first_name, today.day
    FROM public.businesses b
    CROSS JOIN today
    JOIN auth.users u ON u.id = b.user_id
    LEFT JOIN public.user_profiles p ON p.user_id = b.user_id
    WHERE u.email <> ''
      AND u.deleted_at IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM public.transactions t
        WHERE t.business_id = b.id AND t.created_at >= today.starts_at
      )
      AND NOT EXISTS (
        SELECT 1 FROM public.transaction_reminders r
        WHERE r.business_id = b.id
          AND (r.unsubscribed_at IS NOT NULL OR r.last_sent_on >= today.day)
      )
    ORDER BY b.id
    LIMIT batch_size
  ),
  claimed AS (
    INSERT INTO public.transaction_reminders AS r (business_id, last_sent_on)
    SELECT due.id, due.day FROM due
    ON CONFLICT ON CONSTRAINT transaction_reminders_pkey DO UPDATE
      SET last_sent_on = excluded.last_sent_on
      WHERE r.unsubscribed_at IS NULL
        AND (r.last_sent_on IS NULL OR r.last_sent_on < excluded.last_sent_on)
    RETURNING r.business_id, r.unsubscribe_token
  )
  SELECT due.id, due.email::text, due.first_name, claimed.unsubscribe_token
  FROM claimed
  JOIN due ON due.id = claimed.business_id;
$$;

REVOKE ALL ON FUNCTION public.claim_transaction_reminders(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_transaction_reminders(integer) TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'cron_secret') THEN
    PERFORM vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'cron_secret');
  END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.is_cron_secret(candidate text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM vault.decrypted_secrets
    WHERE name = 'cron_secret' AND decrypted_secret = candidate
  );
$$;

REVOKE ALL ON FUNCTION public.is_cron_secret(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_cron_secret(text) TO service_role;

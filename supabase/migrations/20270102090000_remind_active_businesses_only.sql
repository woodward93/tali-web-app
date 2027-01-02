/*
  # Only remind active businesses

  Daily reminders now go only to businesses that added a transaction in the
  last 30 days. Most businesses have never added one, and emailing them every
  day risks spam complaints that would also hurt order and welcome emails.
*/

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
      AND EXISTS (
        SELECT 1 FROM public.transactions t
        WHERE t.business_id = b.id AND t.created_at >= today.starts_at - interval '30 days'
      )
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

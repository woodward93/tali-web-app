/*
  # WhatsApp agent support

  Backs the n8n WhatsApp agent and the `whatsapp-agent-api` edge function.
  Users are recognised by their WhatsApp number matching `user_profiles.phone`.

  1. New tables (service role only: RLS on, no policies)
    - `whatsapp_sessions`: a Supabase session per WhatsApp number, so the agent can call
      Tali's existing edge functions (save-transaction, get-analytics-data, ...) as the user.
    - `whatsapp_processed_messages`: WhatsApp message ids already handled, so a webhook
      Meta delivers twice does not record a sale twice.
    - `n8n_chat_histories`: conversation memory for the n8n agent (the shape the n8n
      "Postgres Chat Memory" node expects).

  2. Functions
    - `wa_profile_candidates(tail)`: user profiles whose phone digits end with `tail`,
      whatever way the phone was typed (spaces, +, leading 0). Service role only.

  3. Storage
    - Private bucket `whatsapp-documents` for receipt/invoice PDFs, shared with signed URLs.
*/

CREATE TABLE IF NOT EXISTS public.whatsapp_sessions (
  wa_id text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  access_token text NOT NULL,
  refresh_token text NOT NULL,
  expires_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS whatsapp_sessions_user_id_idx ON public.whatsapp_sessions (user_id);
ALTER TABLE public.whatsapp_sessions ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.whatsapp_processed_messages (
  message_id text PRIMARY KEY,
  wa_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS whatsapp_processed_messages_created_idx
  ON public.whatsapp_processed_messages (created_at);
ALTER TABLE public.whatsapp_processed_messages ENABLE ROW LEVEL SECURITY;

-- Created here with RLS on, so n8n does not create it without RLS (which would
-- expose every conversation through the public REST API).
CREATE TABLE IF NOT EXISTS public.n8n_chat_histories (
  id serial PRIMARY KEY,
  session_id varchar(255) NOT NULL,
  message jsonb NOT NULL
);

CREATE INDEX IF NOT EXISTS n8n_chat_histories_session_id_idx ON public.n8n_chat_histories (session_id);
ALTER TABLE public.n8n_chat_histories ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.wa_profile_candidates(p_tail text)
RETURNS TABLE (user_id uuid, phone text, email text, first_name text, country text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.user_id, p.phone, p.email, p.first_name, b.country
  FROM public.user_profiles p
  LEFT JOIN LATERAL (
    SELECT country FROM public.businesses
    WHERE businesses.user_id = p.user_id
    ORDER BY created_at
    LIMIT 1
  ) b ON true
  WHERE length(p_tail) >= 7
    AND regexp_replace(coalesce(p.phone, ''), '\D', '', 'g') LIKE '%' || p_tail
  LIMIT 20;
$$;

REVOKE ALL ON FUNCTION public.wa_profile_candidates(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wa_profile_candidates(text) TO service_role;

INSERT INTO storage.buckets (id, name, public)
VALUES ('whatsapp-documents', 'whatsapp-documents', false)
ON CONFLICT (id) DO NOTHING;

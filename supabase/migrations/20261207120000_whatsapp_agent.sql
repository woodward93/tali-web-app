/*
  # WhatsApp agent support

  Backs the n8n WhatsApp agent and the `whatsapp-agent-api` edge function.

  1. New tables
    - `whatsapp_links`: one row per WhatsApp number linked to a Tali user and business.
    - `whatsapp_link_codes`: hashed one-time codes emailed to existing users to prove
      they own the Tali account they want to connect a WhatsApp number to.
    - `whatsapp_processed_messages`: WhatsApp message ids already handled, so a webhook
      that Meta delivers twice does not record a sale twice.
    - `n8n_chat_histories`: conversation memory for the n8n agent (the exact shape the
      n8n "Postgres Chat Memory" node expects).

  2. Functions
    - `wa_find_user_by_email(email)`: looks a user up in auth.users. Service role only.

  3. Storage
    - Private bucket `whatsapp-documents` for receipt/invoice PDFs sent over WhatsApp.
      Files are shared with signed URLs, never public links.

  4. Security
    - RLS is enabled on every new table. Only `whatsapp_links` has policies (owners can
      see and remove their own links from the web app). The other tables are reachable
      only with the service role (edge function) or a direct database connection (n8n).
*/

-- ---------------------------------------------------------------------------
-- whatsapp_links
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.whatsapp_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wa_id text NOT NULL UNIQUE,                       -- WhatsApp id: international number, digits only
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  wa_profile_name text,
  linked_via text NOT NULL CHECK (linked_via IN ('signup', 'email_code')),
  linked_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz
);

CREATE INDEX IF NOT EXISTS whatsapp_links_user_id_idx ON public.whatsapp_links (user_id);
CREATE INDEX IF NOT EXISTS whatsapp_links_business_id_idx ON public.whatsapp_links (business_id);

ALTER TABLE public.whatsapp_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their WhatsApp links" ON public.whatsapp_links;
CREATE POLICY "Users can view their WhatsApp links"
  ON public.whatsapp_links FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can remove their WhatsApp links" ON public.whatsapp_links;
CREATE POLICY "Users can remove their WhatsApp links"
  ON public.whatsapp_links FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- whatsapp_link_codes
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.whatsapp_link_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wa_id text NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS whatsapp_link_codes_wa_id_created_idx
  ON public.whatsapp_link_codes (wa_id, created_at DESC);

ALTER TABLE public.whatsapp_link_codes ENABLE ROW LEVEL SECURITY;
-- No policies: service role only.

-- ---------------------------------------------------------------------------
-- whatsapp_processed_messages (idempotency)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.whatsapp_processed_messages (
  message_id text PRIMARY KEY,
  wa_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS whatsapp_processed_messages_created_idx
  ON public.whatsapp_processed_messages (created_at);

ALTER TABLE public.whatsapp_processed_messages ENABLE ROW LEVEL SECURITY;
-- No policies: service role only.

-- ---------------------------------------------------------------------------
-- n8n_chat_histories (n8n Postgres Chat Memory)
-- Created here, with RLS on, so that n8n does not create it itself without RLS
-- (which would expose every conversation through the public REST API).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.n8n_chat_histories (
  id serial PRIMARY KEY,
  session_id varchar(255) NOT NULL,
  message jsonb NOT NULL
);

CREATE INDEX IF NOT EXISTS n8n_chat_histories_session_id_idx
  ON public.n8n_chat_histories (session_id);

ALTER TABLE public.n8n_chat_histories ENABLE ROW LEVEL SECURITY;
-- No policies: only reachable through a direct database connection.

-- ---------------------------------------------------------------------------
-- Look up an auth user by email (service role only)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.wa_find_user_by_email(p_email text)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT id
  FROM auth.users
  WHERE lower(email) = lower(trim(p_email))
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.wa_find_user_by_email(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.wa_find_user_by_email(text) TO service_role;

-- ---------------------------------------------------------------------------
-- Private bucket for receipts and invoices sent over WhatsApp
-- ---------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('whatsapp-documents', 'whatsapp-documents', false)
ON CONFLICT (id) DO NOTHING;

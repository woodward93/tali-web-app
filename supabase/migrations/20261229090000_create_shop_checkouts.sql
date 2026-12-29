/*
  # Orders waiting for payment

  start-checkout saves each order here, priced by the server, before the shopper
  pays. complete-checkout copies it into shop_orders once Paystack confirms the
  payment. Only those functions (service role) may read or write it.
*/

CREATE TABLE IF NOT EXISTS public.shop_checkouts (
  payment_reference text PRIMARY KEY,
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  order_details jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shop_checkouts_shop ON public.shop_checkouts (shop_id);

ALTER TABLE public.shop_checkouts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.shop_checkouts FROM PUBLIC, anon, authenticated;

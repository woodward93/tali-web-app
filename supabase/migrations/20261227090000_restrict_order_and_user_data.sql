/*
  # Stop exposing customer and user details to the public API key

  Apply only after the web app version that no longer reads shop_orders as an
  anonymous shopper is live. The earlier checkout reads the order back after
  inserting it, and would fail after the customer has paid.

  - shop_orders: anyone could read every order for active shops, including
    customer names, emails, phone numbers and addresses. Shoppers can still
    create orders, and sellers can still read their own.
  - daily_non_trnsacting_businesses: this view bypasses RLS, so it exposed the
    name and email of every business owner listed. Only the service role and
    direct database connections can read it now.
*/

DROP POLICY IF EXISTS "Anonymous users can view orders for active shops" ON public.shop_orders;

REVOKE ALL ON public.daily_non_trnsacting_businesses FROM PUBLIC, anon, authenticated;

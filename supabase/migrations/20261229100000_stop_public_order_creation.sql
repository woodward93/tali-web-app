/*
  # Stop the public creating orders, sales and customers

  Apply only after the web app version that uses start-checkout and
  complete-checkout is live. The earlier checkout inserts orders from the
  browser, and would fail after the customer has paid.

  Anyone could insert a "completed" order without paying, or insert sales and
  customers straight into a shop's records. Orders are now created only by
  complete-checkout. The trigger that records each order's sale and customer is
  SECURITY DEFINER, so it never needed the policies written for it.
*/

DROP POLICY IF EXISTS "Anyone can create shop orders for active shops" ON public.shop_orders;
DROP POLICY IF EXISTS "Anonymous users can create orders for active shops" ON public.shop_orders;
DROP POLICY IF EXISTS "Allow trigger function to create transactions from orders" ON public.transactions;
DROP POLICY IF EXISTS "Allow trigger function to create customer contacts from orders" ON public.contacts;

// Replaced by start-checkout, which works out the price itself. This stays only
// so that shop pages opened before the change ask the shopper to refresh rather
// than take a payment that can't become an order.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve((req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  return new Response(
    JSON.stringify({ error: "This page is out of date. Please refresh it and try again." }),
    { status: 410, headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
});

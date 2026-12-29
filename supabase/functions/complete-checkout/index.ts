import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-Client-Info, Apikey",
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// Creates the order saved by start-checkout once Paystack confirms it was paid
// in full. Safe to call repeatedly: the order number comes from the payment
// reference and is unique, so one payment only ever makes one order.
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  try {
    const body = await req.json().catch(() => null);
    const reference = body?.reference;
    if (typeof reference !== "string" || !reference || reference.length > 100) {
      return json(400, { error: "No payment reference found" });
    }

    const paystackKey = Deno.env.get("PAYSTACK_SECRET_KEY");
    if (!paystackKey) {
      console.error("PAYSTACK_SECRET_KEY is not set");
      return json(500, { error: "Payments are not available right now" });
    }

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const orderNumber = `ORD-${reference}`;
    const findOrder = () =>
      admin.from("shop_orders").select("id").eq("order_number", orderNumber).maybeSingle();

    const { data: existing, error: existingError } = await findOrder();
    if (existingError) throw existingError;
    if (existing) return json(200, { order_id: existing.id, order_number: orderNumber });

    const { data: checkout, error: checkoutError } = await admin
      .from("shop_checkouts")
      .select("shop_id, order_details")
      .eq("payment_reference", reference)
      .maybeSingle();
    if (checkoutError) throw checkoutError;
    if (!checkout) {
      console.error("No checkout for payment", reference);
      return json(404, {
        error: `We could not find an order for this payment. If you were charged, write to hello@tali.ng and quote ${reference}.`,
      });
    }

    const paystackResponse = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      { headers: { Authorization: `Bearer ${paystackKey}` } },
    );
    const payment = (await paystackResponse.json().catch(() => null))?.data;
    if (!paystackResponse.ok || !payment) {
      console.error("Paystack verify failed", reference, paystackResponse.status);
      return json(502, { error: "We could not confirm your payment yet. Please refresh this page in a minute." });
    }
    if (payment.status !== "success") {
      const ended = ["failed", "abandoned", "reversed"].includes(payment.status);
      return json(402, {
        error: ended
          ? "Your payment was not completed."
          : "Your payment has not been confirmed yet. If you have paid, refresh this page in a minute.",
      });
    }

    const order = checkout.order_details;
    // Written so that a missing amount is rejected too
    if (payment.currency !== "NGN" || !(payment.amount >= Math.round(order.total * 100))) {
      console.error("Payment does not cover the order", reference, payment.amount, payment.currency);
      return json(409, {
        error: `This payment does not match the order total. Write to hello@tali.ng and quote ${reference}.`,
      });
    }

    const { data: created, error: createError } = await admin
      .from("shop_orders")
      .insert({
        ...order,
        shop_id: checkout.shop_id,
        order_number: orderNumber,
        payment_reference: reference,
        status: "completed",
      })
      .select("id")
      .single();
    if (!createError) return json(200, { order_id: created.id, order_number: orderNumber });

    // 23505 is a unique violation: another request just saved this order
    if (createError.code !== "23505") throw createError;
    const { data: saved, error: savedError } = await findOrder();
    if (savedError || !saved) throw savedError ?? createError;
    return json(200, { order_id: saved.id, order_number: orderNumber });
  } catch (err) {
    console.error("Error in complete-checkout:", err);
    return json(500, { error: "We could not save your order yet. Please refresh this page to try again." });
  }
});

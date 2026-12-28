import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { buildBuyerEmail, buildSellerEmail, type OrderDetails, SUPPORT_EMAIL } from "./email.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-Client-Info, Apikey",
};

// Must stay below the 24 hours Resend remembers idempotency keys, which is what
// prevents duplicate emails.
const PAYMENT_WINDOW_MS = 60 * 60 * 1000;

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function sendEmail(
  apiKey: string,
  idempotencyKey: string,
  email: Record<string, unknown>,
): Promise<boolean> {
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify(email),
    });
    if (!response.ok) {
      console.error("Order email failed", idempotencyKey, response.status, await response.text());
    }
    return response.ok;
  } catch (err) {
    console.error("Order email failed", idempotencyKey, err);
    return false;
  }
}

// Shoppers aren't signed in, and anyone can insert a shop_orders row, so an
// order is only trusted once Paystack confirms a matching payment: same total,
// same buyer email, paid recently. Idempotency keys use the payment reference,
// so one payment can only ever produce one email to each side.
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  try {
    const body = await req.json().catch(() => null);
    const orderId = body?.order_id;
    if (typeof orderId !== "string" || !UUID.test(orderId)) {
      return json(400, { error: "order_id is required" });
    }

    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const paystackKey = Deno.env.get("PAYSTACK_SECRET_KEY");
    if (!resendApiKey || !paystackKey) {
      console.error("RESEND_API_KEY or PAYSTACK_SECRET_KEY is not set");
      return json(500, { error: "Order emails not configured" });
    }

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: order, error: orderError } = await admin
      .from("shop_orders")
      .select("*, shop:shops(name, domain, business:businesses(user_id))")
      .eq("id", orderId)
      .maybeSingle();
    if (orderError) throw orderError;
    if (!order) return json(404, { error: "Order not found" });
    if (order.status !== "completed" || !order.payment_reference) {
      return json(409, { error: "Order is not paid" });
    }

    const paystackResponse = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(order.payment_reference)}`,
      { headers: { Authorization: `Bearer ${paystackKey}` } },
    );
    const payment = (await paystackResponse.json().catch(() => null))?.data;
    const paidKobo = Number(payment?.requested_amount ?? payment?.amount);
    const matches = paystackResponse.ok &&
      payment?.status === "success" &&
      paidKobo === Math.round(Number(order.total) * 100) &&
      payment.customer?.email?.toLowerCase() === order.customer_email.trim().toLowerCase();
    if (!matches) {
      console.error("Order does not match its payment", orderId, paystackResponse.status);
      return json(409, { error: "Order does not match a successful payment" });
    }
    // Written so that a missing or invalid date is rejected too
    if (!(Date.now() - Date.parse(payment.paid_at) <= PAYMENT_WINDOW_MS)) {
      return json(200, { sent: false, reason: "Not a recent payment" });
    }

    const sellerId = order.shop.business.user_id;
    const [{ data: seller, error: sellerError }, { data: profile }] = await Promise.all([
      admin.auth.admin.getUserById(sellerId),
      admin.from("user_profiles").select("first_name").eq("user_id", sellerId).maybeSingle(),
    ]);
    if (sellerError) console.error("Could not load seller", sellerId, sellerError);

    const sellerEmail = seller?.user?.email;
    const customerEmail = order.customer_email.trim();
    const shippingCost = Number(order.shipping_cost) || 0;
    const items = Array.isArray(order.items) ? order.items : [];
    const details: OrderDetails = {
      orderNumber: order.order_number,
      createdAt: order.created_at,
      currency: payment.currency,
      channel: payment.channel,
      items: items.map((item: Record<string, unknown>) => ({
        name: String(item.name ?? "Item"),
        quantity: Number(item.quantity) || 0,
        price: Number(item.price) || 0,
        total: Number(item.total) || 0,
      })),
      subtotal: Number(order.total) - shippingCost,
      shippingCost,
      total: Number(order.total),
      customerName: order.customer_name,
      customerPhone: order.shipping_address?.phone,
      deliverTo: [order.shipping_address?.address, order.shipping_address?.state]
        .filter(Boolean)
        .join(", "),
      shopName: order.shop.name,
      sellerFirstName: profile?.first_name,
    };

    // Quotes, angle brackets and line breaks would break the From header
    const senderName = details.shopName.replace(/[^\p{L}\p{N}\p{M} &'’.,-]/gu, "").trim();

    const [sellerSent, buyerSent] = await Promise.all([
      sellerEmail
        ? sendEmail(resendApiKey, `order-seller/${order.payment_reference}`, {
          from: "Tali <no-reply@tali.ng>",
          to: [sellerEmail],
          reply_to: customerEmail,
          ...buildSellerEmail(details),
        })
        : false,
      sendEmail(resendApiKey, `order-buyer/${order.payment_reference}`, {
        from: `"${senderName ? `${senderName} via Tali` : "Tali"}" <no-reply@tali.ng>`,
        to: [customerEmail],
        // Buyers go through Tali, never straight to the seller
        reply_to: SUPPORT_EMAIL,
        ...buildBuyerEmail(details),
      }),
    ]);

    return json(sellerSent && buyerSent ? 200 : 502, {
      seller_sent: sellerSent,
      buyer_sent: buyerSent,
    });
  } catch (err) {
    console.error("Error in send-order-emails:", err);
    return json(500, { error: "Failed to send order emails" });
  }
});

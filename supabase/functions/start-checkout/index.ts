import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-Client-Info, Apikey",
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_ITEMS = 100;
const MAX_QUANTITY = 999;

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function isId(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

function text(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function toKobo(value: unknown) {
  return Math.round(Number(value) * 100);
}

// Starts a payment for a shopper's cart. The browser only says what is being
// bought: every price comes from the database. The order is saved here, before
// payment, so complete-checkout never has to trust the browser either.
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  try {
    const body = await req.json().catch(() => null);
    const cart: { product_id: string; quantity: number }[] = Array.isArray(body?.items) ? body.items : [];
    const validCart = cart.length > 0 && cart.length <= MAX_ITEMS &&
      cart.every((item) =>
        isId(item?.product_id) && Number.isInteger(item.quantity) &&
        item.quantity > 0 && item.quantity <= MAX_QUANTITY
      );
    if (
      !validCart || !isId(body.shop_id) || !isId(body.shipping_method_id) ||
      typeof body.callback_url !== "string"
    ) {
      return json(400, { error: "Your cart could not be read. Please refresh the page and try again." });
    }

    const customer = {
      name: text(body.customer?.name, 200),
      email: text(body.customer?.email, 254),
      phone: text(body.customer?.phone, 40),
      state: text(body.customer?.state, 100),
      address: text(body.customer?.address, 500),
    };
    if (!customer.name || !customer.address || !EMAIL.test(customer.email)) {
      return json(400, { error: "Please check your name, email and delivery address." });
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

    const [shopResult, productsResult, shippingResult] = await Promise.all([
      admin.from("shops").select("id").eq("id", body.shop_id).eq("active", true).maybeSingle(),
      admin.from("shop_products").select("id, name, price")
        .eq("shop_id", body.shop_id).eq("active", true)
        .in("id", cart.map((item) => item.product_id)),
      admin.from("shop_shipping_methods").select("name, cost")
        .eq("id", body.shipping_method_id).eq("shop_id", body.shop_id).eq("enabled", true)
        .maybeSingle(),
    ]);
    const loadError = shopResult.error ?? productsResult.error ?? shippingResult.error;
    if (loadError) throw loadError;
    if (!shopResult.data) return json(404, { error: "This shop is not available" });

    const products = new Map(productsResult.data!.map((product) => [product.id, product]));
    const unavailable = cart.map((item) => item.product_id.toLowerCase()).filter((id) => !products.has(id));
    if (unavailable.length > 0) {
      return json(409, {
        error: "Some items in your cart are no longer available from this shop.",
        unavailable,
      });
    }
    const shipping = shippingResult.data;
    if (!shipping) {
      return json(409, { error: "That delivery method is no longer available. Please choose another.", prices: {} });
    }

    // Added up in kobo to avoid rounding errors
    const items = cart.map((item) => {
      const product = products.get(item.product_id.toLowerCase())!;
      return {
        product_id: product.id,
        name: product.name,
        quantity: item.quantity,
        price: Number(product.price),
        total: (toKobo(product.price) * item.quantity) / 100,
      };
    });
    const totalKobo = items.reduce((sum, item) => sum + toKobo(item.total), toKobo(shipping.cost));
    if (!(totalKobo > 0)) return json(400, { error: "This order has nothing to pay for" });

    // Never charge an amount the shopper hasn't seen
    if (toKobo(body.expected_total) !== totalKobo) {
      return json(409, {
        error: "Prices have changed. Please check the new total, then pay.",
        prices: Object.fromEntries(items.map((item) => [item.product_id, item.price])),
      });
    }

    const paystackResponse = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${paystackKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: customer.email,
        amount: totalKobo,
        currency: "NGN",
        callback_url: body.callback_url,
      }),
    });
    const payment = await paystackResponse.json().catch(() => null);
    if (!paystackResponse.ok || !payment?.data?.reference) {
      console.error("Paystack initialize failed", paystackResponse.status, payment?.message);
      return json(502, { error: "Could not start the payment. Please try again." });
    }

    // Must succeed before the shopper can pay
    const { error: saveError } = await admin.from("shop_checkouts").insert({
      payment_reference: payment.data.reference,
      shop_id: body.shop_id,
      order_details: {
        customer_name: customer.name,
        customer_email: customer.email,
        total: totalKobo / 100,
        shipping_method: shipping.name,
        shipping_cost: Number(shipping.cost),
        items,
        shipping_address: {
          name: customer.name,
          phone: customer.phone,
          state: customer.state,
          address: customer.address,
        },
      },
    });
    if (saveError) throw saveError;

    return json(200, { authorization_url: payment.data.authorization_url });
  } catch (err) {
    console.error("Error in start-checkout:", err);
    return json(500, { error: "Could not start the payment. Please try again." });
  }
});

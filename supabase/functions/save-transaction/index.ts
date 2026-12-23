import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-Client-Info, Apikey",
};

function normalizePaymentMethod(method: string | undefined): string | undefined {
  if (!method) return undefined;
  const map: Record<string, string> = {
    "cash": "cash",
    "bank transfer": "bank_transfer",
    "pos/card": "card",
    "card": "card",
    "mobile money": "mobile_money",
  };
  return map[method.toLowerCase()] ?? "cash";
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: "Missing authorization header" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body = await req.json();
    const { id, ...fields } = body;

    // Get user's business
    const { data: business, error: bizError } = await supabase
      .from("businesses")
      .select("id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (bizError || !business) {
      return new Response(
        JSON.stringify({ error: "Business not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // UPDATE existing transaction
    if (id) {
      // Verify ownership
      const { data: existing, error: fetchError } = await supabase
        .from("transactions")
        .select("*")
        .eq("id", id)
        .eq("business_id", business.id)
        .maybeSingle();

      if (fetchError || !existing) {
        return new Response(
          JSON.stringify({ error: "Transaction not found" }),
          { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Build update payload with only allowed fields
      const updatePayload: Record<string, unknown> = {};

      if (fields.date !== undefined) updatePayload.date = fields.date;
      if (fields.contact_id !== undefined) updatePayload.contact_id = fields.contact_id;
      if (fields.contact_info !== undefined) updatePayload.contact_info = fields.contact_info;
      if (fields.items !== undefined) updatePayload.items = fields.items;
      if (fields.subtotal !== undefined) updatePayload.subtotal = fields.subtotal;
      if (fields.total !== undefined) updatePayload.total = fields.total;
      if (fields.discount !== undefined) updatePayload.discount = fields.discount;
      if (fields.amount_paid !== undefined) updatePayload.amount_paid = fields.amount_paid;
      if (fields.payment_status !== undefined) updatePayload.payment_status = fields.payment_status;
      if (fields.payment_method !== undefined) updatePayload.payment_method = normalizePaymentMethod(fields.payment_method);
      if (fields.type !== undefined) updatePayload.type = fields.type;

      if (Object.keys(updatePayload).length === 0) {
        return new Response(
          JSON.stringify(existing),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: updated, error: updateError } = await supabase
        .from("transactions")
        .update(updatePayload)
        .eq("id", id)
        .eq("business_id", business.id)
        .select("*, contacts(name)")
        .single();

      if (updateError) {
        return new Response(
          JSON.stringify({ error: updateError.message }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Record payment history if amount_paid increased
      if (fields.amount_paid !== undefined && fields.amount_paid > (existing.amount_paid ?? 0)) {
        const paymentAmount = fields.amount_paid - (existing.amount_paid ?? 0);
        await supabase.from("payment_history").insert({
          transaction_id: id,
          business_id: business.id,
          amount: paymentAmount,
          payment_method: normalizePaymentMethod(fields.payment_method) ?? existing.payment_method ?? "cash",
          paid_at: new Date().toISOString(),
        });
      }

      return new Response(
        JSON.stringify(updated),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // CREATE new transaction
    const {
      type,
      items,
      subtotal,
      discount = 0,
      total,
      payment_method,
      payment_status,
      date,
      contact_id,
      amount_paid: rawAmountPaid = 0,
    } = fields;

    const amount_paid = payment_status === 'paid' ? total : rawAmountPaid;

    if (!type || !items || subtotal === undefined || total === undefined || !payment_method || !payment_status || !date) {
      return new Response(
        JSON.stringify({ error: "Missing required fields" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const insertPayload = {
      business_id: business.id,
      type,
      items,
      subtotal,
      discount,
      total,
      payment_method: normalizePaymentMethod(payment_method) ?? "cash",
      payment_status,
      date,
      contact_id: contact_id || null,
      amount_paid,
    };

    const { data: created, error: createError } = await supabase
      .from("transactions")
      .insert(insertPayload)
      .select("*, contacts(name)")
      .single();

    if (createError) {
      return new Response(
        JSON.stringify({ error: createError.message }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (amount_paid > 0) {
      await supabase.from("payment_history").insert({
        transaction_id: created.id,
        business_id: business.id,
        amount: amount_paid,
        payment_method: normalizePaymentMethod(payment_method) ?? "cash",
        paid_at: date || new Date().toISOString(),
      });
    }

    return new Response(
      JSON.stringify(created),
      { status: 201, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

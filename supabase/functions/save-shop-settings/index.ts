import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-Client-Info, Apikey",
};

const ALLOWED_TYPES = new Set([
  "free",
  "pickup",
  "standard",
  "flat_rate",
  "custom",
]);

type MethodInput = {
  id?: string;
  type: string;
  name: string;
  cost: number;
  location?: string | null;
  enabled: boolean;
};

type BankInput = {
  bank_name: string;
  account_number: string;
  account_holder_name: string;
} | null;

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return jsonResponse({ error: "Missing authorization header" }, 401);
    }

    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );

    const {
      data: { user },
      error: userError,
    } = await userClient.auth.getUser();

    if (userError || !user) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return jsonResponse({ error: "Invalid request body" }, 400);
    }

    const {
      shop_id,
      methods,
      removed_method_ids,
      bank,
    } = body as {
      shop_id?: string;
      methods?: MethodInput[];
      removed_method_ids?: string[];
      bank?: BankInput;
    };

    if (!shop_id || typeof shop_id !== "string") {
      return jsonResponse({ error: "Missing shop_id" }, 400);
    }

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: shopRow, error: shopError } = await admin
      .from("shops")
      .select("id, business_id")
      .eq("id", shop_id)
      .maybeSingle();

    if (shopError) {
      return jsonResponse({ error: shopError.message }, 400);
    }
    if (!shopRow) {
      return jsonResponse({ error: "Shop not found" }, 404);
    }

    const businessId = (shopRow as { business_id: string | null }).business_id;
    if (!businessId) {
      return jsonResponse({ error: "Shop is not linked to a business" }, 400);
    }

    const { data: businessRow, error: businessError } = await admin
      .from("businesses")
      .select("user_id")
      .eq("id", businessId)
      .maybeSingle();

    if (businessError) {
      return jsonResponse({ error: businessError.message }, 400);
    }
    if (!businessRow || businessRow.user_id !== user.id) {
      return jsonResponse({ error: "You don't have permission to change this shop" }, 403);
    }

    const now = new Date().toISOString();

    if (Array.isArray(removed_method_ids) && removed_method_ids.length > 0) {
      const { error } = await admin
        .from("shop_shipping_methods")
        .delete()
        .in("id", removed_method_ids)
        .eq("shop_id", shop_id);
      if (error) return jsonResponse({ error: error.message }, 400);
    }

    const list: MethodInput[] = Array.isArray(methods) ? methods : [];
    for (const m of list) {
      if (!ALLOWED_TYPES.has(m.type)) {
        return jsonResponse({ error: `Unsupported method type: ${m.type}` }, 400);
      }
      if (!m.name || !m.name.trim()) {
        return jsonResponse({ error: "Every method needs a name" }, 400);
      }
      const cost = m.type === "free" ? 0 : Number(m.cost);
      if (!isFinite(cost) || cost < 0) {
        return jsonResponse({ error: "Cost must be a non-negative number" }, 400);
      }
    }

    const toInsert = list
      .filter((m) => !m.id)
      .map((m) => ({
        shop_id,
        type: m.type,
        name: m.name.trim(),
        cost: m.type === "free" ? 0 : Number(m.cost),
        location: m.location?.trim() || null,
        enabled: !!m.enabled,
      }));

    if (toInsert.length > 0) {
      const { error } = await admin.from("shop_shipping_methods").insert(toInsert);
      if (error) return jsonResponse({ error: error.message }, 400);
    }

    const toUpdate = list.filter((m) => !!m.id);
    for (const m of toUpdate) {
      const { error } = await admin
        .from("shop_shipping_methods")
        .update({
          type: m.type,
          name: m.name.trim(),
          cost: m.type === "free" ? 0 : Number(m.cost),
          location: m.location?.trim() || null,
          enabled: !!m.enabled,
          updated_at: now,
        })
        .eq("id", m.id!)
        .eq("shop_id", shop_id);
      if (error) return jsonResponse({ error: error.message }, 400);
    }

    if (bank !== undefined) {
      if (bank === null) {
        const { error } = await admin
          .from("shop_bank_details")
          .delete()
          .eq("shop_id", shop_id);
        if (error) return jsonResponse({ error: error.message }, 400);
      } else {
        const bn = (bank.bank_name || "").trim();
        const an = (bank.account_number || "").trim();
        const ah = (bank.account_holder_name || "").trim();
        if (!bn || !an || !ah) {
          return jsonResponse(
            { error: "Bank name, account number, and account holder name are all required" },
            400,
          );
        }
        const { data: existing, error: fetchError } = await admin
          .from("shop_bank_details")
          .select("id")
          .eq("shop_id", shop_id)
          .maybeSingle();
        if (fetchError) return jsonResponse({ error: fetchError.message }, 400);

        if (existing) {
          const { error } = await admin
            .from("shop_bank_details")
            .update({
              bank_name: bn,
              account_number: an,
              account_holder_name: ah,
              updated_at: now,
            })
            .eq("id", existing.id);
          if (error) return jsonResponse({ error: error.message }, 400);
        } else {
          const { error } = await admin.from("shop_bank_details").insert({
            shop_id,
            bank_name: bn,
            account_number: an,
            account_holder_name: ah,
          });
          if (error) return jsonResponse({ error: error.message }, 400);
        }
      }
    }

    return jsonResponse({ ok: true });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Internal server error";
    return jsonResponse({ error: message }, 500);
  }
});

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-Client-Info, Apikey",
};

function json(status: number, body: Record<string, unknown>) {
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
    if (!authHeader) return json(401, { error: "Missing authorization" });

    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );

    const {
      data: { user },
      error: userError,
    } = await userClient.auth.getUser();
    if (userError || !user) return json(401, { error: "Unauthorized" });

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return json(400, { error: "Invalid request body" });
    }

    const { name, country, preferred_currency, logo_url, address } = body as {
      name?: string;
      country?: string;
      preferred_currency?: string;
      logo_url?: string;
      address?: string;
    };

    if (!name || !name.trim()) {
      return json(400, { error: "Business name is required" });
    }

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: existing, error: fetchErr } = await admin
      .from("businesses")
      .select("id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (fetchErr) return json(500, { error: fetchErr.message });

    const now = new Date().toISOString();
    const payload: Record<string, unknown> = {
      name: name.trim(),
      country: country?.trim() || null,
      preferred_currency: preferred_currency?.trim() || null,
      logo_url: logo_url?.trim() || null,
      address: address?.trim() || null,
      updated_at: now,
    };

    if (existing) {
      const { data, error } = await admin
        .from("businesses")
        .update(payload)
        .eq("id", existing.id)
        .select()
        .single();
      if (error) return json(500, { error: error.message });
      return json(200, { data });
    } else {
      payload.user_id = user.id;
      const { data, error } = await admin
        .from("businesses")
        .insert(payload)
        .select()
        .single();
      if (error) return json(500, { error: error.message });
      return json(200, { data });
    }
  } catch (err) {
    return json(500, { error: (err as Error).message });
  }
});

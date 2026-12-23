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

    const { first_name, last_name, phone, address } = body as {
      first_name?: string;
      last_name?: string;
      phone?: string;
      address?: string;
    };

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: existing, error: fetchErr } = await admin
      .from("user_profiles")
      .select("id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (fetchErr) return json(500, { error: fetchErr.message });

    const now = new Date().toISOString();
    const payload: Record<string, unknown> = {
      first_name: first_name?.trim() || null,
      last_name: last_name?.trim() || null,
      phone: phone?.trim() || null,
      email: user.email || null,
      address: address?.trim() || null,
      updated_at: now,
    };

    if (existing) {
      const { data, error } = await admin
        .from("user_profiles")
        .update(payload)
        .eq("id", existing.id)
        .select()
        .single();
      if (error) return json(500, { error: error.message });
      return json(200, { data });
    } else {
      payload.user_id = user.id;
      const { data, error } = await admin
        .from("user_profiles")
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

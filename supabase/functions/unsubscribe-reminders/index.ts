import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-Client-Info, Apikey",
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// Stops transaction reminders. Called by the /unsubscribe page and directly by
// email apps, neither signed in: the token from the email is the permission.
// POST only, because link scanners open every link in an email.
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  try {
    const token = new URL(req.url).searchParams.get("token") ?? "";
    if (!UUID.test(token)) return json(400, { error: "This unsubscribe link is not valid." });

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const { data, error } = await admin
      .from("transaction_reminders")
      .update({ unsubscribed_at: new Date().toISOString() })
      .eq("unsubscribe_token", token)
      .select("business_id");
    if (error) throw error;
    if (data.length === 0) return json(404, { error: "This unsubscribe link is not valid." });

    return json(200, { unsubscribed: true });
  } catch (err) {
    console.error("Error in unsubscribe-reminders:", err);
    return json(500, { error: "Something went wrong. Please try again." });
  }
});

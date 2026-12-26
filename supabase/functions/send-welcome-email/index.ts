import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { buildWelcomeEmail } from "./email.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-Client-Info, Apikey",
};

// Only accounts created this recently are welcomed. Must stay below the 24 hours
// Resend remembers idempotency keys, which is what prevents duplicate emails.
const NEW_ACCOUNT_WINDOW_MS = 60 * 60 * 1000;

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
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json(401, { error: "Missing authorization" });

    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );

    // The recipient always comes from the verified session, never the request
    // body, so this can't be used to email arbitrary addresses.
    const {
      data: { user },
      error: userError,
    } = await userClient.auth.getUser();
    if (userError || !user) return json(401, { error: "Unauthorized" });
    if (!user.email) return json(400, { error: "Account has no email address" });

    if (Date.now() - Date.parse(user.created_at) > NEW_ACCOUNT_WINDOW_MS) {
      return json(200, { sent: false, reason: "Not a new account" });
    }

    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    if (!resendApiKey) {
      console.error("RESEND_API_KEY is not set; welcome email not sent");
      return json(500, { error: "Email service not configured" });
    }

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
        // Repeat calls for the same user don't send a second email.
        "Idempotency-Key": `welcome-email/${user.id}`,
      },
      body: JSON.stringify({
        from: "Tali <no-reply@tali.ng>",
        to: [user.email],
        reply_to: "hello@tali.ng",
        subject: "Welcome to Tali",
        // The address is unverified, so nothing the user typed goes in the email
        ...buildWelcomeEmail(),
      }),
    });

    const result = await response.json().catch(() => null);
    if (!response.ok) {
      console.error("Welcome email failed", user.id, response.status, result);
      return json(502, { error: "Failed to send welcome email" });
    }

    return json(200, { sent: true, id: result?.id });
  } catch (err) {
    console.error("Error in send-welcome-email:", err);
    return json(500, { error: "Failed to send welcome email" });
  }
});

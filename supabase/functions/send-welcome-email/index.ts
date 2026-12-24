import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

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

// The address is unverified at this point, so nothing supplied by the caller
// goes into the email.
function buildEmail(appUrl: string | undefined) {
  const steps = [
    ["Set up your business profile", "Add your business details in Settings."],
    ["Add your products", "Keep track of stock in Inventory."],
    ["Record your first transaction", "Log sales and expenses to see how your business is doing."],
  ];

  const text = [
    "Welcome to Tali!",
    "",
    "Your account is ready. Here's how to get started:",
    "",
    ...steps.map(([title, detail], i) => `${i + 1}. ${title}: ${detail}`),
    "",
    ...(appUrl ? [`Open Tali: ${appUrl}`, ""] : []),
    "Need a hand? Just reply to this email.",
    "",
    "The Tali team",
    "",
    "If you didn't create a Tali account, let us know at hello@tali.ng.",
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:32px 16px;background:#F5F6F8;font-family:'Plus Jakarta Sans',Arial,sans-serif;color:#111827;">
    <table role="presentation" align="center" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;">
      <tr>
        <td style="padding:32px;">
          <p style="margin:0 0 24px;font-size:22px;font-weight:700;color:#0066FF;">tali</p>
          <h1 style="margin:0 0 12px;font-size:22px;line-height:30px;">Welcome to Tali!</h1>
          <p style="margin:0 0 24px;font-size:15px;line-height:24px;color:#4b5563;">Your account is ready. Here's how to get started:</p>
          ${steps.map(([title, detail], i) => `
          <p style="margin:0 0 16px;font-size:15px;line-height:22px;">
            <strong>${i + 1}. ${title}</strong><br>
            <span style="color:#4b5563;">${detail}</span>
          </p>`).join("")}
          ${appUrl ? `
          <p style="margin:28px 0;">
            <a href="${appUrl}" style="display:inline-block;padding:12px 24px;background:#0066FF;color:#ffffff;font-size:15px;font-weight:600;text-decoration:none;border-radius:12px;">Open Tali</a>
          </p>` : ""}
          <p style="margin:24px 0 0;font-size:15px;line-height:24px;color:#4b5563;">Need a hand? Just reply to this email.<br>The Tali team</p>
          <p style="margin:24px 0 0;padding-top:20px;border-top:1px solid #e5e7eb;font-size:12px;line-height:18px;color:#6b7280;">If you didn't create a Tali account, let us know at <a href="mailto:hello@tali.ng" style="color:#0066FF;">hello@tali.ng</a>.</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  return { text, html };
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
        ...buildEmail(Deno.env.get("APP_URL")),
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

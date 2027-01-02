import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { buildReminderEmail } from "./email.ts";

// The most Resend accepts in one request
const BATCH_SIZE = 100;

interface Recipient {
  business_id: string;
  email: string;
  first_name: string | null;
  unsubscribe_token: string;
}

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function toEmail(recipient: Recipient) {
  const token = recipient.unsubscribe_token;
  return {
    from: "Tali <no-reply@tali.ng>",
    to: [recipient.email],
    reply_to: "hello@tali.ng",
    // Lets Gmail and others show their own unsubscribe button
    headers: {
      "List-Unsubscribe": `<${Deno.env.get("SUPABASE_URL")}/functions/v1/unsubscribe-reminders?token=${token}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
    ...buildReminderEmail(recipient.first_name, `https://app.tali.ng/unsubscribe?token=${token}`),
  };
}

// Called once a day by the database's scheduled job, which is the only caller
// that knows the secret. Safe to run again: businesses already reminded today
// are skipped.
Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });

  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: allowed, error: secretError } = await admin.rpc("is_cron_secret", {
      candidate: req.headers.get("x-cron-secret") ?? "",
    });
    if (secretError) throw secretError;
    if (allowed !== true) return json(401, { error: "Unauthorized" });

    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    if (!resendApiKey) {
      console.error("RESEND_API_KEY is not set; reminders not sent");
      return json(500, { error: "Email service not configured" });
    }

    let sent = 0;
    let failed = 0;
    while (true) {
      const { data, error } = await admin.rpc("claim_transaction_reminders", { batch_size: BATCH_SIZE });
      if (error) throw error;
      const recipients = data as Recipient[];
      if (recipients.length === 0) break;

      const response = await fetch("https://api.resend.com/emails/batch", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
          // One bad address must not stop the rest of the batch
          "x-batch-validation": "permissive",
        },
        body: JSON.stringify(recipients.map(toEmail)),
      });
      const result = await response.json().catch(() => null);

      if (!response.ok) {
        console.error("Reminder batch failed", response.status, result);
        // Nothing was sent, so let another run today pick these up
        const { error: releaseError } = await admin
          .from("transaction_reminders")
          .update({ last_sent_on: null })
          .in("business_id", recipients.map((recipient) => recipient.business_id));
        if (releaseError) console.error("Could not release reminders", releaseError);
        return json(502, { error: "Failed to send reminders", sent, failed: failed + recipients.length });
      }

      const rejected: { index: number; message: string }[] = result?.errors ?? [];
      for (const { index, message } of rejected) {
        console.error("Reminder rejected", recipients[index]?.business_id, message);
      }
      failed += rejected.length;
      sent += recipients.length - rejected.length;
    }

    console.log(`Transaction reminders: ${sent} sent, ${failed} failed`);
    return json(200, { sent, failed });
  } catch (err) {
    console.error("Error in send-transaction-reminders:", err);
    return json(500, { error: "Failed to send reminders" });
  }
});

const APP_URL = "https://app.tali.ng";

const SANS = "Inter,Helvetica,Arial,sans-serif";
const DISPLAY = "'Inter Tight',Inter,Helvetica,Arial,sans-serif";
const MONO = "'IBM Plex Mono',Menlo,Consolas,monospace";

const SUBJECT = "Add today’s sales and expenses";
const HEADING = "Nothing recorded today yet.";
const BODY =
  "Add today’s sales and expenses while you still remember them, so your records stay right.";
const SKIP =
  "Then there’s nothing to do. We only send this on days when nothing has been recorded.";

// Email addresses aren't verified at sign-up, so keep anything that could pass
// for a message or a link out of the greeting.
function greeting(firstName: string | null) {
  const name = (firstName ?? "").trim().split(/\s+/)[0];
  return /^[\p{L}\p{M}'’-]{1,30}$/u.test(name) ? `Hi ${name}, a quick reminder. ` : "Hi, a quick reminder. ";
}

// Email clients ignore flexbox and scripts, so the layout is tables with inline
// styles. Desktop is the default; the media query switches to the phone design.
export function buildReminderEmail(firstName: string | null, unsubscribeUrl: string) {
  const year = new Date().getFullYear();
  const intro = `${greeting(firstName).replace(/'/g, "’")}${BODY}`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${SUBJECT}</title>
<!--[if !mso]><!-->
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500&amp;family=Inter+Tight:wght@600&amp;family=Inter:wght@400;500&amp;display=swap">
<!--<![endif]-->
<style>
@media only screen and (max-width:600px) {
  .outer { padding:0 0 32px !important; }
  .card { border-radius:0 !important; }
  .hero { padding:32px 24px 40px !important; }
  .logo { width:104px !important; }
  .eyebrow { margin-top:40px !important; }
  .h1 { font-size:36px !important; line-height:39px !important; }
  .intro { margin-top:20px !important; }
  .button { width:100% !important; margin-top:28px !important; }
  .button a { display:block !important; padding:15px 12px !important; text-align:center !important; }
  .h2 { font-size:30px !important; line-height:34px !important; }
  .help { padding:0 24px 40px !important; }
  .help-box { padding:24px !important; }
  .footer { padding:28px 24px 0 !important; }
}
</style>
</head>
<body style="margin:0;padding:0;background:#f1f0eb;-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">Add them now while you still remember them.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f1f0eb" style="background:#f1f0eb;">
  <tr>
    <td class="outer" align="center" style="padding:40px 16px;">
      <!--[if mso]><table role="presentation" width="640" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
      <table class="card" role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#fbfbf9" style="max-width:640px;background:#fbfbf9;border-radius:16px;">
        <tr>
          <td class="hero" align="left" style="padding:48px 48px 56px;font-family:${SANS};">
            <img class="logo" src="${APP_URL}/email/logo.png" width="120" alt="Tali" style="display:block;width:120px;height:auto;border:0;">
            <p class="eyebrow" style="margin:48px 0 0;font-family:${MONO};font-size:11px;line-height:17px;font-weight:500;letter-spacing:0.14em;text-transform:uppercase;color:#5d626f;">Daily reminder</p>
            <h1 class="h1" style="margin:12px 0 0;font-family:${DISPLAY};font-size:48px;line-height:52px;font-weight:600;letter-spacing:-0.022em;color:#0a0f1c;">${HEADING}</h1>
            <p class="intro" style="margin:24px 0 0;max-width:500px;font-size:17px;line-height:28px;color:#5d626f;">${intro}</p>
            <table class="button" role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:32px;border-collapse:separate;">
              <tr>
                <td bgcolor="#0056b4" style="background:#0056b4;border-radius:999px;">
                  <a href="${APP_URL}/transactions?new=sale" style="display:inline-block;padding:13px 28px;font-family:${SANS};font-size:15px;line-height:22px;font-weight:500;color:#ffffff;text-decoration:none;border-radius:999px;">Record a sale</a>
                </td>
              </tr>
            </table>
            <p style="margin:20px 0 0;font-size:15px;line-height:23px;"><a href="${APP_URL}/transactions?new=expense" style="font-weight:500;color:#0056b4;text-decoration:underline;text-underline-offset:4px;">Record an expense</a></p>
          </td>
        </tr>
        <tr>
          <td class="help" style="padding:0 48px 56px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;">
              <tr>
                <td class="help-box" align="left" bgcolor="#f1f0eb" style="padding:32px;background:#f1f0eb;border-radius:16px;font-family:${SANS};font-size:16px;line-height:24px;color:#0a0f1c;">
                  <h2 class="h2" style="margin:0;font-family:${DISPLAY};font-size:34px;line-height:38px;font-weight:600;letter-spacing:-0.022em;">Didn’t trade today?</h2>
                  <p style="margin:12px 0 0;">${SKIP}</p>
                  <p style="margin:24px 0 0;">Stuck on something? Write to <a href="mailto:hello@tali.ng" style="font-weight:500;color:#0056b4;">hello@tali.ng</a> or call <a href="tel:+2348043258172" style="font-weight:500;color:#0056b4;white-space:nowrap;">+234 804 325 8172</a>.</p>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:640px;">
        <tr>
          <td class="footer" align="left" style="padding:32px 48px 8px;font-family:${SANS};font-size:13px;line-height:20px;color:#5d626f;">
            <p style="margin:0;">You’re getting this email because you have a Tali account and haven’t added a transaction today.</p>
            <p style="margin:8px 0 0;"><a href="${unsubscribeUrl}" style="color:#5d626f;">Stop these reminders</a></p>
            <p style="margin:8px 0 0;"><a href="https://tali.ng/privacy" style="color:#5d626f;">Privacy policy</a> &nbsp;·&nbsp; <a href="https://tali.ng/terms" style="color:#5d626f;">Terms of Service</a></p>
            <p style="margin:8px 0 0;">© ${year} Tali. Made in Lagos.</p>
          </td>
        </tr>
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td>
  </tr>
</table>
</body>
</html>`;

  const text = [
    HEADING,
    intro,
    `Record a sale: ${APP_URL}/transactions?new=sale\nRecord an expense: ${APP_URL}/transactions?new=expense`,
    `DIDN’T TRADE TODAY?\n${SKIP}`,
    "Stuck on something? Write to hello@tali.ng or call +234 804 325 8172.",
    `You’re getting this email because you have a Tali account and haven’t added a transaction today.\nStop these reminders: ${unsubscribeUrl}`,
    `© ${year} Tali. Made in Lagos.`,
  ].join("\n\n");

  return { subject: SUBJECT, html, text };
}

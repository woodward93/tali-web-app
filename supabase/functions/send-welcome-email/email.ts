const APP_URL = "https://app.tali.ng";
// Served from public/email in the web app
const IMAGES_URL = `${APP_URL}/email`;

const SANS = "Inter,Helvetica,Arial,sans-serif";
const DISPLAY = "'Inter Tight',Inter,Helvetica,Arial,sans-serif";
const MONO = "'IBM Plex Mono',Menlo,Consolas,monospace";

const INTRO =
  "Hi, we’re glad you’re here. Tali keeps your sales, stock and receipts in one place, for free. Four short steps will get you started in no time.";

const STEPS = [
  {
    title: "Add your first product or service",
    detail: "Enter what you sell and its price. For products, add how many you have in stock.",
    link: "Add a product or service",
    path: "/inventory",
  },
  {
    title: "Record your first sale",
    detail: "Pick what you sold and how the customer paid. Your stock updates on its own.",
    link: "Record a sale",
    path: "/transactions",
  },
  {
    title: "Create your shop and start selling online",
    detail: "Set up your free online shop, then share the link so customers can order and pay.",
    link: "Create your shop",
    path: "/online-shop",
  },
  {
    title: "Issue a receipt or invoice",
    detail: "Send one with your business name on it, before the customer leaves.",
    link: "Issue a receipt or invoice",
    path: "/documents",
  },
];

function stepRow(step: (typeof STEPS)[number], index: number) {
  const border = `border-top:1px solid #e6e4e0;${
    index === STEPS.length - 1 ? "border-bottom:1px solid #e6e4e0;" : ""
  }`;
  return `
              <tr>
                <td class="step-number" width="56" valign="top" style="width:56px;padding:24px 0 24px;${border}font-family:${DISPLAY};font-size:34px;line-height:34px;font-weight:600;letter-spacing:-0.03em;color:#0a0f1c;">${index + 1}</td>
                <td valign="top" style="padding:24px 0 24px;${border}font-family:${SANS};">
                  <h3 style="margin:0;font-size:17px;line-height:26px;font-weight:500;color:#0a0f1c;">${step.title}</h3>
                  <p style="margin:4px 0 0;font-size:16px;line-height:24px;color:#5d626f;">${step.detail}</p>
                  <p style="margin:11px 0 0;font-size:15px;line-height:23px;"><a href="${APP_URL}${step.path}" style="font-weight:500;color:#0056b4;text-decoration:underline;text-underline-offset:4px;">${step.link}</a></p>
                </td>
              </tr>`;
}

// Email clients ignore flexbox and scripts, so the layout is tables with inline
// styles. Desktop is the default; the media query switches to the phone design.
export function buildWelcomeEmail() {
  const year = new Date().getFullYear();

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>Welcome to Tali</title>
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
  .shot { padding:32px 24px !important; }
  .shot-desktop { display:none !important; }
  .shot-phone { display:block !important; max-height:none !important; overflow:visible !important; }
  .shot-phone img { width:100% !important; }
  .steps { padding:48px 24px 32px !important; }
  .step-number { width:40px !important; }
  .h2 { font-size:30px !important; line-height:34px !important; }
  .help { padding:0 24px 40px !important; }
  .help-box { padding:24px !important; }
  .footer { padding:28px 24px 0 !important; }
}
</style>
</head>
<body style="margin:0;padding:0;background:#f1f0eb;-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">Your account is ready. Four short steps will get you started.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f1f0eb" style="background:#f1f0eb;">
  <tr>
    <td class="outer" align="center" style="padding:40px 16px;">
      <!--[if mso]><table role="presentation" width="640" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
      <table class="card" role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#fbfbf9" style="max-width:640px;background:#fbfbf9;border-radius:16px;">
        <tr>
          <td class="hero" align="left" style="padding:48px 48px 56px;font-family:${SANS};">
            <img class="logo" src="${IMAGES_URL}/logo.png" width="120" alt="Tali" style="display:block;width:120px;height:auto;border:0;">
            <p class="eyebrow" style="margin:48px 0 0;font-family:${MONO};font-size:11px;line-height:17px;font-weight:500;letter-spacing:0.14em;text-transform:uppercase;color:#5d626f;">Your account is ready</p>
            <h1 class="h1" style="margin:12px 0 0;font-family:${DISPLAY};font-size:48px;line-height:52px;font-weight:600;letter-spacing:-0.022em;color:#0a0f1c;">Welcome to Tali.<br>Let’s get you set up.</h1>
            <p class="intro" style="margin:24px 0 0;max-width:500px;font-size:17px;line-height:28px;color:#5d626f;">${INTRO}</p>
            <table class="button" role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:32px;border-collapse:separate;">
              <tr>
                <td bgcolor="#0056b4" style="background:#0056b4;border-radius:999px;">
                  <a href="${APP_URL}/inventory" style="display:inline-block;padding:13px 28px;font-family:${SANS};font-size:15px;line-height:22px;font-weight:500;color:#ffffff;text-decoration:none;border-radius:999px;">Add your first product or service</a>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td class="shot" bgcolor="#0056b4" style="padding:48px;background:#0056b4;">
            <img class="shot-desktop" src="${IMAGES_URL}/dashboard-desktop.png" width="544" alt="The Tali dashboard for a sample shop, Ade’s Fabrics: total sales 1,885,000 naira, expenses 1,140,000, 64 products in stock, a cash flow chart and a list of customers who owe money." style="display:block;width:100%;height:auto;border:0;border-radius:12px;font-family:${SANS};font-size:14px;color:#ffffff;">
            <!--[if !mso]><!-->
            <div class="shot-phone" style="display:none;max-height:0;overflow:hidden;">
              <img src="${IMAGES_URL}/dashboard-phone.png" width="342" alt="The Tali dashboard for a sample shop, Ade’s Fabrics: New sale and Record expense buttons, total sales 1,885,000 naira and total expenses 1,140,000." style="display:block;height:auto;border:0;border-radius:12px;font-family:${SANS};font-size:14px;color:#ffffff;">
            </div>
            <!--<![endif]-->
          </td>
        </tr>
        <tr>
          <td class="steps" align="left" style="padding:56px 48px 48px;">
            <h2 class="h2" style="margin:0 0 24px;font-family:${DISPLAY};font-size:34px;line-height:38px;font-weight:600;letter-spacing:-0.022em;color:#0a0f1c;">Your next four steps</h2>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${STEPS.map(stepRow).join("")}
            </table>
          </td>
        </tr>
        <tr>
          <td class="help" style="padding:0 48px 56px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;">
              <tr>
                <td class="help-box" align="left" bgcolor="#f1f0eb" style="padding:32px;background:#f1f0eb;border-radius:16px;font-family:${SANS};font-size:16px;line-height:24px;color:#0a0f1c;">
                  <h2 class="h2" style="margin:0;font-family:${DISPLAY};font-size:34px;line-height:38px;font-weight:600;letter-spacing:-0.022em;">Free. Not a trial.</h2>
                  <p style="margin:12px 0 0;">No card, no time limit and no monthly fee.</p>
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
            <p style="margin:0;">You’re getting this email because you created a Tali account.</p>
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
    "Welcome to Tali. Let’s get you set up.",
    INTRO,
    "YOUR NEXT FOUR STEPS",
    ...STEPS.map((s, i) => `${i + 1}. ${s.title}\n${s.detail}\n${s.link}: ${APP_URL}${s.path}`),
    "FREE. NOT A TRIAL.\nNo card, no time limit and no monthly fee.",
    "Stuck on something? Write to hello@tali.ng or call +234 804 325 8172.",
    "You’re getting this email because you created a Tali account.\nPrivacy policy: https://tali.ng/privacy\nTerms of Service: https://tali.ng/terms",
    `© ${year} Tali. Made in Lagos.`,
  ].join("\n\n");

  return { html, text };
}

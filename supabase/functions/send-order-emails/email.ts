const APP_URL = "https://app.tali.ng";
const SUPPORT_EMAIL = "hello@tali.ng";
const SUPPORT_PHONE = "+234 804 325 8172";

const SANS = "Inter,Helvetica,Arial,sans-serif";
const DISPLAY = "'Inter Tight',Inter,Helvetica,Arial,sans-serif";
const MONO = "'IBM Plex Mono',Menlo,Consolas,monospace";

// Paystack payment channels, as shown after "Paid"
const PAID_BY: Record<string, string> = {
  card: "by card",
  bank: "by bank",
  bank_transfer: "by transfer",
  ussd: "by USSD",
  qr: "by QR code",
  mobile_money: "by mobile money",
};

export interface OrderDetails {
  orderNumber: string;
  createdAt: string;
  currency: string;
  channel?: string | null;
  items: { name: string; quantity: number; price: number; total: number }[];
  subtotal: number;
  shippingCost: number;
  total: number;
  customerName: string;
  customerPhone?: string | null;
  deliverTo: string;
  shopName: string;
  sellerFirstName?: string | null;
  sellerEmail?: string | null;
  sellerPhone?: string | null;
}

interface Detail {
  label: string;
  value: string;
  href?: string;
}

interface Content {
  subject: string;
  preheader: string;
  eyebrow: string;
  heading: string;
  intro: string;
  button?: { label: string; url: string; phoneOnly?: boolean };
  receiptTitle: string;
  receiptMeta: string[];
  detailsTitle: string;
  details: Detail[];
  helpTitle: string;
  helpLead: string;
  contact: { email: string; phone?: string | null };
  footer: string;
  promo?: boolean;
}

// Names, addresses and item names are typed by shoppers and sellers
function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function oneLine(value?: string | null) {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

function firstName(name?: string | null) {
  return oneLine(name).split(" ")[0];
}

function telLink(phone: string) {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

function amount(value: number) {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

function money(value: number, currency: string) {
  return currency === "NGN" ? `₦${amount(value)}` : `${currency} ${amount(value)}`;
}

// "26 Dec 2026, 11:20am"
function formatDate(value: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Africa/Lagos",
  }).formatToParts(new Date(value));
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("day")} ${get("month")} ${get("year")}, ${get("hour")}:${get("minute")}${get("dayPeriod").toLowerCase()}`;
}

// Email clients ignore flexbox and scripts, so the layout is tables with inline
// styles. Desktop is the default; the media query switches to the phone design.
function render(order: OrderDetails, content: Content) {
  const year = new Date().getFullYear();
  const paidBy = PAID_BY[order.channel ?? ""];
  const delivery = order.shippingCost > 0 ? amount(order.shippingCost) : "Free";
  const total = money(order.total, order.currency);
  const phoneTotalSize = total.length > 8 ? 24 : 34; // Must fit a 320px screen
  const { button, contact } = content;
  const link = "font-weight:500;color:#0056b4;";

  const receiptRow = (label: string, value: string) => `
                    <tr>
                      <td align="left" style="padding:0 16px 8px 0;font-size:16px;line-height:24px;color:#5d626f;">${label}</td>
                      <td align="right" style="padding:0 0 8px;font-size:16px;line-height:24px;white-space:nowrap;">${escapeHtml(value)}</td>
                    </tr>`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(content.subject)}</title>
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
  .phone-only { display:block !important; max-height:none !important; overflow:visible !important; }
  .band { padding:32px 24px !important; }
  .receipt { padding:24px !important; }
  .total { font-size:${phoneTotalSize}px !important; }
  .details { padding:48px 24px 40px !important; }
  .h2 { font-size:30px !important; line-height:34px !important; }
  .detail-label { display:block !important; width:auto !important; padding:16px 0 2px !important; }
  .detail-value { display:block !important; padding:0 0 16px !important; border-top:0 !important; }
  .help { padding:0 24px 40px !important; }
  .help-box { padding:24px !important; }
  .help-title { font-size:26px !important; line-height:30px !important; }
  .footer { padding:28px 24px 0 !important; }
}
</style>
</head>
<body style="margin:0;padding:0;background:#f1f0eb;-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${escapeHtml(content.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f1f0eb" style="background:#f1f0eb;">
  <tr>
    <td class="outer" align="center" style="padding:40px 16px;">
      <!--[if mso]><table role="presentation" width="640" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
      <table class="card" role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#fbfbf9" style="max-width:640px;background:#fbfbf9;border-radius:16px;">
        <tr>
          <td class="hero" align="left" style="padding:48px 48px 56px;font-family:${SANS};word-break:break-word;">
            <img class="logo" src="${APP_URL}/email/logo.png" width="120" alt="Tali" style="display:block;width:120px;height:auto;border:0;">
            <p class="eyebrow" style="margin:48px 0 0;font-family:${MONO};font-size:11px;line-height:17px;font-weight:500;letter-spacing:0.14em;text-transform:uppercase;color:#5d626f;">${escapeHtml(content.eyebrow)}</p>
            <h1 class="h1" style="margin:12px 0 0;font-family:${DISPLAY};font-size:48px;line-height:52px;font-weight:600;letter-spacing:-0.022em;text-wrap:balance;color:#0a0f1c;">${escapeHtml(content.heading)}</h1>
            <p class="intro" style="margin:24px 0 0;max-width:500px;font-size:17px;line-height:28px;color:#5d626f;">${escapeHtml(content.intro)}</p>${button ? `
            ${button.phoneOnly ? `<!--[if !mso]><!--><div class="phone-only" style="display:none;max-height:0;overflow:hidden;">` : ""}<table class="button" role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:32px;border-collapse:separate;">
              <tr>
                <td bgcolor="#0056b4" style="background:#0056b4;border-radius:999px;">
                  <a href="${escapeHtml(button.url)}" style="display:inline-block;padding:13px 28px;font-family:${SANS};font-size:15px;line-height:22px;font-weight:500;color:#ffffff;text-decoration:none;border-radius:999px;">${escapeHtml(button.label)}</a>
                </td>
              </tr>
            </table>${button.phoneOnly ? "</div><!--<![endif]-->" : ""}` : ""}
          </td>
        </tr>
        <tr>
          <td class="band" bgcolor="#0056b4" style="padding:48px;background:#0056b4;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;">
              <tr>
                <td class="receipt" align="left" bgcolor="#ffffff" style="padding:32px;background:#ffffff;border-radius:16px;font-family:${SANS};color:#0a0f1c;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                    <tr>
                      <td align="left" valign="top" style="padding:0 16px 24px 0;word-break:break-word;">
                        <h2 style="margin:0;font-family:${DISPLAY};font-size:22px;line-height:29px;font-weight:600;letter-spacing:-0.01em;">${escapeHtml(content.receiptTitle)}</h2>
                        <p style="margin:2px 0 0;font-size:14px;line-height:21px;color:#5d626f;">${content.receiptMeta.map(escapeHtml).join("<br>")}</p>
                      </td>
                      <td align="right" valign="top" style="padding:0 0 24px;"><span style="display:inline-block;padding:3px 12px;border-radius:999px;background:#e7f4ed;color:#0f7b4a;font-size:13px;line-height:20px;font-weight:500;">Paid</span></td>
                    </tr>
                  </table>
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px dashed #dad8d2;border-bottom:1px dashed #dad8d2;">
                    <tr><td colspan="2" height="20" style="height:20px;font-size:0;line-height:0;">&nbsp;</td></tr>${order.items.map((item, i) => {
    const gap = i === order.items.length - 1 ? 20 : 16;
    return `
                    <tr>
                      <td align="left" valign="top" style="padding:0 16px ${gap}px 0;word-break:break-word;">
                        <p style="margin:0;font-size:16px;line-height:24px;font-weight:500;">${escapeHtml(item.name)}</p>
                        <p style="margin:2px 0 0;font-size:14px;line-height:21px;color:#5d626f;">${amount(item.quantity)} × ${amount(item.price)}</p>
                      </td>
                      <td align="right" valign="top" style="padding:0 0 ${gap}px;font-size:16px;line-height:24px;white-space:nowrap;">${amount(item.total)}</td>
                    </tr>`;
  }).join("")}
                  </table>
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                    <tr><td colspan="2" height="20" style="height:20px;font-size:0;line-height:0;">&nbsp;</td></tr>${receiptRow("Items", amount(order.subtotal))}${receiptRow("Delivery", delivery)}
                    <tr>
                      <td align="left" valign="bottom" style="padding:8px 16px 6px 0;font-size:16px;line-height:24px;font-weight:500;">Total</td>
                      <td class="total" align="right" valign="bottom" style="padding:8px 0 0;font-family:${DISPLAY};font-size:40px;line-height:48px;font-weight:600;letter-spacing:-0.03em;white-space:nowrap;">${escapeHtml(total)}</td>
                    </tr>
                  </table>${paidBy ? `
                  <p style="margin:4px 0 0;font-size:14px;line-height:21px;color:#5d626f;">Paid ${paidBy}</p>` : ""}
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td class="details" align="left" style="padding:56px 48px;font-family:${SANS};">
            <h2 class="h2" style="margin:0 0 24px;font-family:${DISPLAY};font-size:34px;line-height:38px;font-weight:600;letter-spacing:-0.022em;color:#0a0f1c;">${escapeHtml(content.detailsTitle)}</h2>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-bottom:1px solid #e6e4e0;">${content.details.map((detail) => `
              <tr>
                <td class="detail-label" width="152" align="left" valign="top" style="width:152px;padding:16px 24px 16px 0;border-top:1px solid #e6e4e0;font-size:16px;line-height:24px;color:#5d626f;">${escapeHtml(detail.label)}</td>
                <td class="detail-value" align="left" valign="top" style="padding:16px 0;border-top:1px solid #e6e4e0;font-size:16px;line-height:24px;font-weight:500;color:#0a0f1c;word-break:break-word;">${detail.href ? `<a href="${escapeHtml(detail.href)}" style="${link}">${escapeHtml(detail.value)}</a>` : escapeHtml(detail.value)}</td>
              </tr>`).join("")}
            </table>
          </td>
        </tr>
        <tr>
          <td class="help" style="padding:0 48px 56px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;">
              <tr>
                <td class="help-box" align="left" bgcolor="#f1f0eb" style="padding:32px;background:#f1f0eb;border-radius:16px;font-family:${SANS};font-size:16px;line-height:24px;color:#0a0f1c;word-break:break-word;">
                  <h2 class="help-title" style="margin:0;font-family:${DISPLAY};font-size:30px;line-height:34px;font-weight:600;letter-spacing:-0.022em;">${escapeHtml(content.helpTitle)}</h2>
                  <p style="margin:12px 0 0;">${escapeHtml(content.helpLead)} write to <a href="mailto:${escapeHtml(contact.email)}" style="${link}">${escapeHtml(contact.email)}</a>${contact.phone ? ` or call <a href="${telLink(contact.phone)}" style="${link}white-space:nowrap;">${escapeHtml(contact.phone)}</a>` : ""}.</p>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:640px;">
        <tr>
          <td class="footer" align="left" style="padding:32px 48px 8px;font-family:${SANS};font-size:13px;line-height:20px;color:#5d626f;">
            <p style="margin:0;">${escapeHtml(content.footer)}</p>${content.promo ? `
            <p style="margin:8px 0 0;">Do you sell too? <a href="https://tali.ng/" style="color:#5d626f;">Open your own free shop at tali.ng</a></p>` : ""}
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
    content.heading,
    content.intro,
    ...(button && !button.phoneOnly ? [`${button.label}: ${button.url}`] : []),
    [content.receiptTitle, ...content.receiptMeta].join("\n"),
    [
      ...order.items.map((item) =>
        `${item.name}, ${amount(item.quantity)} × ${amount(item.price)}: ${amount(item.total)}`
      ),
      `Items: ${amount(order.subtotal)}`,
      `Delivery: ${delivery}`,
      `Total: ${total}${paidBy ? ` (paid ${paidBy})` : ""}`,
    ].join("\n"),
    [content.detailsTitle.toUpperCase(), ...content.details.map((d) => `${d.label}: ${d.value}`)].join("\n"),
    `${content.helpTitle}\n${content.helpLead} write to ${contact.email}${contact.phone ? ` or call ${contact.phone}` : ""}.`,
    content.footer,
  ].join("\n\n");

  return { subject: content.subject, html, text };
}

export function buildSellerEmail(order: OrderDetails) {
  const customer = oneLine(order.customerName);
  const phone = oneLine(order.customerPhone);
  const seller = firstName(order.sellerFirstName);
  const total = money(order.total, order.currency);
  const paidBy = PAID_BY[order.channel ?? ""];

  return render(order, {
    subject: `New order from ${customer}: ${total}`,
    preheader: "Paid in full. See what to pack and where to deliver it.",
    eyebrow: "New online order",
    heading: `You have a new order from ${firstName(customer)}.`,
    intro: `${seller ? `Hi ${seller}, ` : ""}${customer} has paid ${total}${paidBy ? ` ${paidBy}` : ""}. Pack the items below, then ${phone ? "call" : "reply to this email"} to agree a delivery time.`,
    button: { label: "View this order", url: `${APP_URL}/online-shop` },
    receiptTitle: "Order summary",
    receiptMeta: [`Order ${order.orderNumber}`, formatDate(order.createdAt)],
    detailsTitle: "Customer and delivery",
    details: [
      { label: "Customer", value: customer },
      { label: "Phone", value: phone, href: telLink(phone) },
      { label: "Deliver to", value: oneLine(order.deliverTo) },
    ].filter((detail) => detail.value),
    helpTitle: "Need a hand?",
    helpLead: "If something about this order looks wrong,",
    contact: { email: SUPPORT_EMAIL, phone: SUPPORT_PHONE },
    footer: "You’re getting this email because someone ordered from your Tali online shop.",
  });
}

export function buildBuyerEmail(order: OrderDetails) {
  const shop = oneLine(order.shopName);
  const contact = order.sellerEmail
    ? { email: order.sellerEmail, phone: oneLine(order.sellerPhone) }
    : { email: SUPPORT_EMAIL, phone: SUPPORT_PHONE };

  return render(order, {
    subject: `Your order from ${shop}`,
    preheader: `${shop} has your order and your payment.`,
    eyebrow: "Order received",
    heading: `Thank you, ${firstName(order.customerName)}. Your order is in.`,
    intro: `${shop} has your order and your payment of ${money(order.total, order.currency)}. The shop will reach out to you about delivery.`,
    button: {
      label: "Contact the shop",
      url: `mailto:${contact.email}?subject=${encodeURIComponent(`Order ${order.orderNumber}`)}`,
      phoneOnly: true,
    },
    receiptTitle: shop,
    receiptMeta: [`Order ${order.orderNumber}`, formatDate(order.createdAt)],
    detailsTitle: "Your delivery details",
    details: [
      { label: "Name", value: oneLine(order.customerName) },
      { label: "Phone", value: oneLine(order.customerPhone) },
      { label: "Deliver to", value: oneLine(order.deliverTo) },
    ].filter((detail) => detail.value),
    helpTitle: "Questions about your order?",
    helpLead: `${shop} packs and delivers it. To change something or ask about delivery,`,
    contact,
    footer: `You’re getting this email because you ordered from ${shop}, a shop on Tali.`,
    promo: true,
  });
}

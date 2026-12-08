// Receipts and invoices: same records as the web app's Documents page
// (receipts_invoices), plus a server-side PDF the agent can send on WhatsApp.

import { jsPDF } from 'npm:jspdf@2.5.1';
import { AgentError, fromDbError, money, oneOf, round2, shortRef, str } from './util.ts';
import type { LinkedCtx } from './context.ts';
import { findTransaction, type TxRow } from './transactions.ts';

const BUCKET = 'whatsapp-documents';
const LINK_TTL_SECONDS = 60 * 60 * 24; // WhatsApp downloads the file right away; a day covers retries

export async function issueDocument(ctx: LinkedCtx, params: Record<string, unknown>) {
  const ref = str(params.transaction, 'transaction', { required: true, max: 64 })!;
  const tx = await findTransaction(ctx, ref);
  if (tx.type !== 'sale') {
    throw new AgentError('VALIDATION', 'Receipts and invoices can only be issued for sales.');
  }
  // Same rule as the web app: paid -> receipt, otherwise invoice.
  const docType = oneOf(params.type, 'type', ['receipt', 'invoice'] as const, tx.payment_status === 'paid' ? 'receipt' : 'invoice');

  const { data: existing } = await ctx.db
    .from('receipts_invoices')
    .select('id')
    .eq('business_id', ctx.business.id)
    .eq('transaction_id', tx.id)
    .eq('type', docType)
    .limit(1)
    .maybeSingle();

  let docId = existing?.id as string | undefined;
  const sentAt = new Date().toISOString();
  if (docId) {
    await ctx.db.from('receipts_invoices').update({ status: 'sent', sent_at: sentAt }).eq('id', docId);
  } else {
    const { data, error } = await ctx.db
      .from('receipts_invoices')
      .insert({ business_id: ctx.business.id, transaction_id: tx.id, type: docType, status: 'sent', sent_at: sentAt })
      .select('id')
      .single();
    if (error) throw fromDbError(error, `create the ${docType}`);
    docId = data.id as string;
  }

  const number = `${docType === 'receipt' ? 'RCT' : 'INV'}-${shortRef(docId)}`;
  const pdf = await renderPdf(ctx, tx, docType, number);

  const path = `${ctx.business.id}/${docId}.pdf`;
  const { error: upErr } = await ctx.admin.storage
    .from(BUCKET)
    .upload(path, pdf, { contentType: 'application/pdf', upsert: true });
  if (upErr) {
    console.error('Upload failed', upErr);
    throw new AgentError('DB_ERROR', `Could not save the ${docType} PDF.`);
  }
  const { data: signed, error: signErr } = await ctx.admin.storage.from(BUCKET).createSignedUrl(path, LINK_TTL_SECONDS);
  if (signErr || !signed) throw new AgentError('DB_ERROR', `Could not create a link for the ${docType}.`);

  const safeBiz = ctx.business.name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_') || 'Tali';
  const total = Number(tx.total);
  const balance = round2(Math.max(total - Number(tx.amount_paid ?? 0), 0));

  return {
    document_id: docId,
    type: docType,
    number,
    url: signed.signedUrl,
    filename: `${safeBiz}_${number}.pdf`,
    caption:
      docType === 'receipt'
        ? `Receipt ${number} for ${tx.contact?.name ?? 'customer'}: ${money(total, ctx.currency)} paid.`
        : `Invoice ${number} for ${tx.contact?.name ?? 'customer'}: ${money(balance, ctx.currency)} due.`,
    customer_phone: tx.contact?.phone ?? null,
  };
}

async function fetchLogo(url: string): Promise<{ data: Uint8Array; format: 'PNG' | 'JPEG' } | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const type = res.headers.get('content-type') ?? '';
    const format = type.includes('png') ? 'PNG' : type.includes('jpeg') || type.includes('jpg') ? 'JPEG' : null;
    if (!format) return null;
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength > 2_000_000) return null;
    return { data: buf, format };
  } catch {
    return null;
  }
}

export async function renderPdf(ctx: LinkedCtx, tx: TxRow, docType: 'receipt' | 'invoice', number: string): Promise<Uint8Array> {
  const cur = ctx.currency;
  const fmt = (n: number) => money(n, cur);
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210;
  const M = 18;
  const brand: [number, number, number] = [37, 99, 235];
  const grey: [number, number, number] = [107, 114, 128];
  const dark: [number, number, number] = [17, 24, 39];

  doc.setFillColor(...brand);
  doc.rect(0, 0, W, 3, 'F');

  let x = M;
  const logo = ctx.business.logo_url ? await fetchLogo(String(ctx.business.logo_url)) : null;
  if (logo) {
    try {
      doc.addImage(logo.data, logo.format, M, 14, 16, 16);
      x = M + 20;
    } catch {
      /* unreadable image: skip the logo */
    }
  }
  doc.setTextColor(...dark).setFont('helvetica', 'bold').setFontSize(15);
  doc.text(ctx.business.name, x, 21);
  if (ctx.business.address) {
    doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(...grey);
    doc.text(doc.splitTextToSize(String(ctx.business.address), 95), x, 27);
  }

  doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(...brand);
  doc.text(docType.toUpperCase(), W - M, 19, { align: 'right' });
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(...grey);
  doc.text(number, W - M, 25, { align: 'right' });
  const dateStr = new Date(`${String(tx.date).slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  doc.text(dateStr, W - M, 30, { align: 'right' });

  // Parties
  let y = 44;
  doc.setFillColor(249, 250, 251);
  doc.roundedRect(M, y, W - 2 * M, 20, 2, 2, 'F');
  doc.setFontSize(8).setTextColor(...grey);
  doc.text('BILLED TO', M + 4, y + 6);
  const paid = tx.payment_status === 'paid';
  const balance = round2(Math.max(Number(tx.total) - Number(tx.amount_paid ?? 0), 0));
  doc.text(paid ? 'AMOUNT PAID' : 'BALANCE DUE', W - M - 4, y + 6, { align: 'right' });
  doc.setFont('helvetica', 'bold').setFontSize(11).setTextColor(...dark);
  doc.text(tx.contact?.name ?? 'Customer', M + 4, y + 12);
  if (!paid) doc.setTextColor(220, 38, 38);
  doc.text(fmt(paid ? Number(tx.total) : balance), W - M - 4, y + 13, { align: 'right' });
  if (tx.contact?.phone) {
    doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(...grey);
    doc.text(String(tx.contact.phone), M + 4, y + 17);
  }

  // Items
  y += 30;
  const cols = { item: M, qty: 125, price: 155, total: W - M };
  doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(...grey);
  doc.text('ITEM', cols.item, y);
  doc.text('QTY', cols.qty, y, { align: 'right' });
  doc.text('PRICE', cols.price, y, { align: 'right' });
  doc.text('TOTAL', cols.total, y, { align: 'right' });
  y += 2;
  doc.setDrawColor(229, 231, 235).line(M, y, W - M, y);
  y += 6;

  doc.setFontSize(10);
  for (const item of tx.items ?? []) {
    const nameLines = doc.splitTextToSize(String(item.name), 95) as string[];
    if (y + nameLines.length * 5 > 260) {
      doc.addPage();
      y = 20;
    }
    doc.setTextColor(...dark).text(nameLines, cols.item, y);
    doc.setTextColor(...grey);
    doc.text(String(item.quantity_selected), cols.qty, y, { align: 'right' });
    doc.text(fmt(Number(item.selling_price)), cols.price, y, { align: 'right' });
    doc.setTextColor(...dark).text(fmt(Number(item.subtotal)), cols.total, y, { align: 'right' });
    y += nameLines.length * 5 + 3;
  }

  // Totals
  y += 2;
  doc.setDrawColor(229, 231, 235).line(110, y, W - M, y);
  y += 7;
  const row = (label: string, value: string, bold = false, color: [number, number, number] = dark) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(bold ? 11 : 10);
    doc.setTextColor(...grey).text(label, 112, y);
    doc.setTextColor(...color).text(value, W - M, y, { align: 'right' });
    y += 7;
  };
  row('Subtotal', fmt(Number(tx.subtotal)));
  if (Number(tx.discount) > 0) row('Discount', `-${fmt(Number(tx.discount))}`);
  row('Total', fmt(Number(tx.total)), true);
  if (!paid) {
    row('Amount paid', fmt(Number(tx.amount_paid ?? 0)));
    row('Balance due', fmt(balance), true, [220, 38, 38]);
  }
  row('Payment method', tx.payment_method.replace(/_/g, ' '));

  doc.setFont('helvetica', 'bold').setFontSize(10).setTextColor(...dark);
  doc.text('Thank you for your business!', W / 2, 280, { align: 'center' });
  doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(...grey);
  doc.text('Generated with Tali', W / 2, 285, { align: 'center' });

  return new Uint8Array(doc.output('arraybuffer'));
}

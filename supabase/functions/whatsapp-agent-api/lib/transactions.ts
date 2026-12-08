// Sales, expenses, payments and contacts.

import { AgentError, fromDbError, likeEscape, num, oneOf, round2, shortRef, str } from './util.ts';
import type { LinkedCtx } from './context.ts';
import { type InventoryRow, LOW_STOCK_AT, resolveItem } from './inventory.ts';
import { callTaliFunction } from './edge.ts';
import { dayBounds, type Period, PERIODS, resolveRange, transactionDate } from './dates.ts';

const PAYMENT_METHODS = ['cash', 'card', 'bank_transfer', 'mobile_money'] as const;
const PAYMENT_STATUSES = ['paid', 'partially_paid', 'unpaid'] as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface TxRow {
  id: string;
  type: 'sale' | 'expense';
  items: Array<{ id?: string; name: string; type?: string; quantity_selected: number; selling_price: number; cost_price?: number | null; subtotal: number }>;
  subtotal: number;
  discount: number;
  total: number;
  amount_paid: number;
  balance?: number | null;
  payment_method: string;
  payment_status: 'paid' | 'partially_paid' | 'unpaid';
  date: string;
  created_at: string;
  contact_id: string | null;
  contact?: { name: string; phone?: string | null } | null;
}

export function txSummary(t: TxRow) {
  const total = Number(t.total);
  const paid = Number(t.amount_paid ?? 0);
  return {
    id: t.id,
    ref: shortRef(t.id),
    type: t.type,
    date: String(t.date).slice(0, 10),
    contact: t.contact?.name ?? null,
    items: (t.items ?? []).map((i) => `${i.quantity_selected} x ${i.name} @ ${Number(i.selling_price)}`),
    total,
    amount_paid: paid,
    balance: round2(Math.max(total - paid, 0)),
    payment_status: t.payment_status,
    payment_method: t.payment_method,
  };
}

// ---------------------------------------------------------------------------
// Contacts
// ---------------------------------------------------------------------------

async function findOrCreateContact(
  ctx: LinkedCtx,
  type: 'customer' | 'supplier',
  name: string,
  phone?: string,
): Promise<{ id: string; name: string; created: boolean }> {
  // Contact names are unique per business (across customers and suppliers).
  const { data: existing } = await ctx.db
    .from('contacts')
    .select('id, name, phone')
    .eq('business_id', ctx.business.id)
    .ilike('name', likeEscape(name))
    .limit(1)
    .maybeSingle();
  if (existing) {
    if (phone && !existing.phone) {
      await ctx.db.from('contacts').update({ phone }).eq('id', existing.id);
    }
    return { id: existing.id, name: existing.name, created: false };
  }
  const { data, error } = await ctx.db
    .from('contacts')
    .insert({ business_id: ctx.business.id, type, name, phone: phone ?? null })
    .select('id, name')
    .single();
  if (error) throw fromDbError(error, 'save the contact');
  return { id: data.id, name: data.name, created: true };
}

export async function listContacts(ctx: LinkedCtx, params: Record<string, unknown>) {
  const type = params.type ? oneOf(params.type, 'type', ['customer', 'supplier'] as const) : undefined;
  const search = str(params.search, 'search', { max: 100 });
  let q = ctx.db
    .from('contacts')
    .select('id, name, phone, type')
    .eq('business_id', ctx.business.id)
    .order('name')
    .limit(30);
  if (type) q = q.eq('type', type);
  if (search) q = q.ilike('name', `%${likeEscape(search)}%`);
  const { data, error } = await q;
  if (error) throw fromDbError(error, 'load contacts');
  return { contacts: data };
}

// ---------------------------------------------------------------------------
// Record a sale or an expense
// ---------------------------------------------------------------------------

export async function recordTransaction(ctx: LinkedCtx, params: Record<string, unknown>) {
  const type = oneOf(params.type, 'type', ['sale', 'expense'] as const);
  const rawItems = params.items;
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new AgentError('VALIDATION', 'items must list at least one item with a quantity.');
  }
  if (rawItems.length > 50) throw new AgentError('VALIDATION', 'At most 50 items per transaction.');

  const discount = round2(num(params.discount, 'discount', { min: 0 }) ?? 0);
  const paymentMethod = oneOf(params.payment_method, 'payment_method', PAYMENT_METHODS, 'cash');
  const date = transactionDate(str(params.date, 'date', { max: 10 }), ctx.tz);
  const contactName =
    str(params.contact_name, 'contact_name', { max: 120 }) ?? (type === 'sale' ? 'Walk-in Customer' : 'General Supplier');
  const contactPhone = str(params.contact_phone, 'contact_phone', { max: 30 });

  // Resolve every line before writing anything.
  const lines: Array<{ item: InventoryRow; qty: number; unit: number }> = [];
  for (const [index, raw] of rawItems.entries()) {
    const line = (raw ?? {}) as Record<string, unknown>;
    const ref = str(line.item ?? line.item_id ?? line.name, `items[${index}].item`, { required: true, max: 200 })!;
    const qty = num(line.quantity ?? 1, `items[${index}].quantity`, { min: 1 })!;
    if (!Number.isInteger(qty)) throw new AgentError('VALIDATION', 'Quantities must be whole numbers.');
    const item = await resolveItem(ctx, ref);
    const unitOverride = num(line.unit_price, `items[${index}].unit_price`, { min: 0 });
    const unit =
      unitOverride ??
      (type === 'expense' && item.cost_price !== null && item.cost_price !== undefined
        ? Number(item.cost_price)
        : Number(item.selling_price));
    lines.push({ item, qty, unit: round2(unit) });
  }

  // Stock check for products being sold (services have no stock).
  if (type === 'sale') {
    const needed = new Map<string, { item: InventoryRow; qty: number }>();
    for (const l of lines) {
      if (l.item.type !== 'product') continue;
      const cur = needed.get(l.item.id) ?? { item: l.item, qty: 0 };
      cur.qty += l.qty;
      needed.set(l.item.id, cur);
    }
    for (const { item, qty } of needed.values()) {
      const available = Number(item.quantity ?? 0);
      if (qty > available) {
        throw new AgentError('INSUFFICIENT_STOCK', `Only ${available} ${item.name} in stock, but ${qty} requested.`, {
          item: item.name,
          available,
          requested: qty,
          hint: 'Ask whether to restock first (adjust_stock) or sell fewer.',
        });
      }
    }
  }

  // Same item snapshot shape the web app stores in transactions.items.
  const items = lines.map(({ item, qty, unit }) => ({
    id: item.id,
    business_id: ctx.business.id,
    category_id: item.category_id ?? null,
    description: item.description ?? '',
    name: item.name,
    sku: item.sku ?? null,
    type: item.type,
    quantity: item.quantity,
    unit_price: unit,
    selling_price: unit,
    cost_price: item.cost_price ?? null,
    quantity_selected: qty,
    subtotal: round2(qty * unit),
  }));
  const subtotal = round2(items.reduce((s, i) => s + i.subtotal, 0));
  if (discount > subtotal) throw new AgentError('VALIDATION', 'Discount cannot be more than the subtotal.');
  const total = round2(subtotal - discount);

  let paymentStatus: (typeof PAYMENT_STATUSES)[number];
  let amountPaid: number;
  const paidInput = num(params.amount_paid, 'amount_paid', { min: 0 });
  if (params.payment_status) {
    paymentStatus = oneOf(params.payment_status, 'payment_status', PAYMENT_STATUSES);
    amountPaid = paymentStatus === 'paid' ? total : paymentStatus === 'unpaid' ? 0 : round2(paidInput ?? NaN);
    if (paymentStatus === 'partially_paid' && !(amountPaid > 0 && amountPaid < total)) {
      throw new AgentError('VALIDATION', `For a part payment, amount_paid must be more than 0 and less than ${total}.`);
    }
  } else if (paidInput !== undefined) {
    amountPaid = round2(Math.min(paidInput, total));
    paymentStatus = amountPaid >= total ? 'paid' : amountPaid > 0 ? 'partially_paid' : 'unpaid';
  } else {
    paymentStatus = 'paid';
    amountPaid = total;
  }

  const contact = await findOrCreateContact(ctx, type === 'sale' ? 'customer' : 'supplier', contactName, contactPhone);

  // Saved through Tali's own save-transaction function (also writes payment_history).
  // Stock for products sold is reduced by the database trigger on transactions.
  const tx = await callTaliFunction<{ id: string }>(
    ctx,
    'save-transaction',
    {
      type,
      items,
      subtotal,
      discount,
      total,
      payment_method: paymentMethod,
      payment_status: paymentStatus,
      amount_paid: amountPaid,
      date,
      contact_id: contact.id,
    },
    `record the ${type}`,
  );

  const stock: Array<{ item: string; quantity: number; low_stock: boolean }> = [];
  if (type === 'sale') {
    const productIds = [...new Set(lines.filter((l) => l.item.type === 'product').map((l) => l.item.id))];
    if (productIds.length) {
      const { data: after } = await ctx.db.from('inventory_items').select('name, quantity').in('id', productIds);
      for (const a of after ?? []) {
        const q = Number(a.quantity ?? 0);
        stock.push({ item: a.name, quantity: q, low_stock: q <= LOW_STOCK_AT });
      }
    }
  }

  return {
    recorded: true,
    transaction_id: tx.id,
    ref: shortRef(tx.id),
    type,
    date,
    currency: ctx.currency,
    contact: contact.name,
    contact_created: contact.created,
    items: items.map((i) => ({ name: i.name, quantity: i.quantity_selected, unit_price: i.selling_price, subtotal: i.subtotal })),
    subtotal,
    discount,
    total,
    amount_paid: amountPaid,
    balance: round2(total - amountPaid),
    payment_status: paymentStatus,
    payment_method: paymentMethod,
    stock_after: stock,
  };
}

/** Read-modify-write with a retry if someone else changed the stock meanwhile. */
async function changeStock(ctx: LinkedCtx, itemId: string, delta: number): Promise<number | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: row } = await ctx.db
      .from('inventory_items')
      .select('quantity')
      .eq('id', itemId)
      .eq('business_id', ctx.business.id)
      .maybeSingle();
    if (!row) return null; // item deleted since; nothing to update
    const before = Number(row.quantity ?? 0);
    const after = before + delta;
    let q = ctx.db.from('inventory_items').update({ quantity: after }).eq('id', itemId);
    q = row.quantity === null ? q.is('quantity', null) : q.eq('quantity', before);
    const { data: updated, error } = await q.select('id');
    if (error) throw fromDbError(error, 'update stock');
    if (updated && updated.length === 1) return after;
  }
  console.error('Stock update kept conflicting for item', itemId);
  return null;
}

// ---------------------------------------------------------------------------
// Find, list, pay, delete
// ---------------------------------------------------------------------------

const TX_SELECT = '*, contact:contacts(name, phone)';

export async function findTransaction(ctx: LinkedCtx, ref: string): Promise<TxRow> {
  const r = ref.trim().replace(/^#/, '');
  if (UUID_RE.test(r)) {
    const { data } = await ctx.db
      .from('transactions')
      .select(TX_SELECT)
      .eq('business_id', ctx.business.id)
      .eq('id', r)
      .maybeSingle();
    if (data) return data as TxRow;
  } else if (/^[0-9a-f]{6,12}$/i.test(r)) {
    // Short reference: the first characters of the id. Search recent transactions.
    const want = r.toLowerCase();
    for (let page = 0; page < 10; page++) {
      const { data } = await ctx.db
        .from('transactions')
        .select(TX_SELECT)
        .eq('business_id', ctx.business.id)
        .order('created_at', { ascending: false })
        .range(page * 500, page * 500 + 499);
      const hit = (data as TxRow[] | null)?.find((t) => t.id.replace(/-/g, '').startsWith(want));
      if (hit) return hit;
      if (!data || data.length < 500) break;
    }
  }
  throw new AgentError('TRANSACTION_NOT_FOUND', `No transaction found for "${ref}". Use list_transactions to find it.`);
}

export async function listTransactions(ctx: LinkedCtx, params: Record<string, unknown>) {
  const type = params.type ? oneOf(params.type, 'type', ['sale', 'expense'] as const) : undefined;
  const status = params.payment_status
    ? oneOf(params.payment_status, 'payment_status', [...PAYMENT_STATUSES, 'owing'] as const)
    : undefined;
  const contact = str(params.contact, 'contact', { max: 120 });
  const limit = Math.min(Math.max(num(params.limit, 'limit') ?? 10, 1), 50);
  const period = params.period
    ? oneOf(params.period, 'period', PERIODS)
    : params.from
      ? ('custom' as Period)
      : undefined;

  let q = ctx.db
    .from('transactions')
    .select(contact ? '*, contact:contacts!inner(name, phone)' : TX_SELECT)
    .eq('business_id', ctx.business.id)
    .order('date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit);
  if (type) q = q.eq('type', type);
  if (status === 'owing') q = q.neq('payment_status', 'paid');
  else if (status) q = q.eq('payment_status', status);
  if (contact) q = q.ilike('contact.name', `%${likeEscape(contact)}%`);
  if (period) {
    const range = resolveRange(period, ctx.tz, new Date(), str(params.from, 'from'), str(params.to, 'to'));
    const { fromDay, toDay } = dayBounds(range, ctx.tz);
    q = q.gte('date', fromDay).lt('date', toDay);
  }

  const { data, error } = await q;
  if (error) throw fromDbError(error, 'load transactions');
  return { currency: ctx.currency, transactions: (data as TxRow[]).map(txSummary) };
}

export async function recordPayment(ctx: LinkedCtx, params: Record<string, unknown>) {
  const ref = str(params.transaction, 'transaction', { required: true, max: 64 })!;
  const amount = num(params.amount, 'amount', { min: 0.01 });
  const tx = await findTransaction(ctx, ref);
  const total = Number(tx.total);
  const before = Number(tx.amount_paid ?? 0);
  if (before >= total) throw new AgentError('ALREADY_PAID', `${shortRef(tx.id)} is already fully paid.`);

  const pay = amount === undefined ? total - before : amount; // no amount = settle in full
  if (pay > total - before + 0.001) {
    throw new AgentError('OVERPAYMENT', `Only ${round2(total - before)} is outstanding on ${shortRef(tx.id)}.`);
  }
  const paid = round2(before + pay);
  const status = paid >= total ? 'paid' : 'partially_paid';
  const method = params.payment_method ? oneOf(params.payment_method, 'payment_method', PAYMENT_METHODS) : undefined;

  // Tali's save-transaction updates the sale and logs the payment in payment_history.
  await callTaliFunction(
    ctx,
    'save-transaction',
    { id: tx.id, amount_paid: paid, payment_status: status, ...(method ? { payment_method: method } : {}) },
    'record the payment',
  );
  return {
    ref: shortRef(tx.id),
    transaction_id: tx.id,
    contact: tx.contact?.name ?? null,
    currency: ctx.currency,
    payment: round2(pay),
    total,
    amount_paid: paid,
    balance: round2(total - paid),
    payment_status: status,
  };
}

export async function deleteTransaction(ctx: LinkedCtx, params: Record<string, unknown>) {
  const ref = str(params.transaction, 'transaction', { required: true, max: 64 })!;
  const restoreStock = params.restore_stock !== false && params.restore_stock !== 'false';
  const tx = await findTransaction(ctx, ref);

  // Tali's delete-transaction removes the transaction and its receipts/invoices.
  await callTaliFunction(ctx, 'delete-transaction', { transaction_id: tx.id }, 'delete the transaction');

  // The database trigger took stock out when the sale was recorded; put it back.
  const restored: Array<{ item: string; quantity: number }> = [];
  if (restoreStock && tx.type === 'sale') {
    for (const line of tx.items ?? []) {
      const qty = Math.round(Number(line.quantity_selected) || 0);
      if (qty <= 0 || !line.name) continue;
      const { data: item } = await ctx.db
        .from('inventory_items')
        .select('id')
        .eq('business_id', ctx.business.id)
        .eq('name', line.name)
        .eq('type', 'product')
        .limit(1)
        .maybeSingle();
      if (!item) continue;
      const after = await changeStock(ctx, item.id, qty);
      if (after !== null) restored.push({ item: line.name, quantity: after });
    }
  }
  return { deleted: true, ref: shortRef(tx.id), summary: txSummary(tx), stock_after: restored };
}

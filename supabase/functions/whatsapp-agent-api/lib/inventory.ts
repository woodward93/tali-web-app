// Products and services (inventory_items).

import { AgentError, fromDbError, likeEscape, num, oneOf, round2, str } from './util.ts';
import type { LinkedCtx } from './context.ts';

export const LOW_STOCK_AT = 5; // same rule as the web app's "Low stock" filter

export interface InventoryRow {
  id: string;
  business_id: string;
  name: string;
  type: 'product' | 'service';
  selling_price: number;
  cost_price: number | null;
  quantity: number | null;
  sku?: string | null;
  description?: string | null;
  [key: string]: unknown;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function itemSummary(i: InventoryRow) {
  return {
    id: i.id,
    name: i.name,
    type: i.type,
    selling_price: Number(i.selling_price),
    cost_price: i.cost_price === null || i.cost_price === undefined ? null : Number(i.cost_price),
    quantity: i.type === 'service' ? null : Number(i.quantity ?? 0),
    low_stock: i.type === 'product' && Number(i.quantity ?? 0) <= LOW_STOCK_AT,
  };
}

/**
 * Find an item by id or by name. Exact (case-insensitive) name wins; otherwise a
 * single partial match is accepted. Anything else is reported back so the agent
 * can ask the user which one they meant.
 */
export async function resolveItem(ctx: LinkedCtx, ref: string): Promise<InventoryRow> {
  const r = ref.trim();
  if (UUID_RE.test(r)) {
    const { data } = await ctx.db
      .from('inventory_items')
      .select('*')
      .eq('business_id', ctx.business.id)
      .eq('id', r)
      .maybeSingle();
    if (data) return data as InventoryRow;
  }

  const { data: exact } = await ctx.db
    .from('inventory_items')
    .select('*')
    .eq('business_id', ctx.business.id)
    .ilike('name', likeEscape(r))
    .limit(2);
  if (exact && exact.length === 1) return exact[0] as InventoryRow;

  const { data: partial } = await ctx.db
    .from('inventory_items')
    .select('*')
    .eq('business_id', ctx.business.id)
    .ilike('name', `%${likeEscape(r)}%`)
    .order('name')
    .limit(6);
  if (partial && partial.length === 1) return partial[0] as InventoryRow;

  if (!partial || partial.length === 0) {
    throw new AgentError('ITEM_NOT_FOUND', `No product or service called "${r}" exists yet.`, {
      item: r,
      hint: 'Ask the user whether to add it (upsert_item) with its type and price.',
    });
  }
  throw new AgentError('ITEM_AMBIGUOUS', `"${r}" matches several items. Ask which one.`, {
    item: r,
    candidates: partial.map((p) => itemSummary(p as InventoryRow)),
  });
}

export async function listItems(ctx: LinkedCtx, params: Record<string, unknown>) {
  const search = str(params.search, 'search', { max: 100 });
  const type = params.type ? oneOf(params.type, 'type', ['product', 'service'] as const) : undefined;
  const lowStockOnly = params.low_stock_only === true || params.low_stock_only === 'true';
  const limit = Math.min(Math.max(num(params.limit, 'limit') ?? 30, 1), 100);

  let q = ctx.db
    .from('inventory_items')
    .select('*', { count: 'exact' })
    .eq('business_id', ctx.business.id)
    .order('name')
    .limit(limit);
  if (search) q = q.ilike('name', `%${likeEscape(search)}%`);
  if (type) q = q.eq('type', type);
  if (lowStockOnly) q = q.eq('type', 'product').lte('quantity', LOW_STOCK_AT);

  const { data, error, count } = await q;
  if (error) throw fromDbError(error, 'load products');
  return { currency: ctx.currency, total_count: count ?? data.length, items: (data as InventoryRow[]).map(itemSummary) };
}

export async function upsertItem(ctx: LinkedCtx, params: Record<string, unknown>) {
  const itemRef = str(params.item_id, 'item_id', { max: 200 });
  const name = str(params.name, 'name', { max: 120 });
  const description = str(params.description, 'description', { max: 500 });
  const sellingPrice = num(params.selling_price, 'selling_price', { min: 0 });
  const costPrice = num(params.cost_price, 'cost_price', { min: 0 });
  const quantity = num(params.quantity, 'quantity', { min: 0 });

  let existing: InventoryRow | null = null;
  if (itemRef) {
    existing = await resolveItem(ctx, itemRef);
  } else if (name) {
    const { data } = await ctx.db
      .from('inventory_items')
      .select('*')
      .eq('business_id', ctx.business.id)
      .ilike('name', likeEscape(name))
      .limit(1)
      .maybeSingle();
    existing = (data as InventoryRow) ?? null;
  }

  if (existing) {
    const type = params.type ? oneOf(params.type, 'type', ['product', 'service'] as const) : existing.type;
    const patch: Record<string, unknown> = { type };
    if (name && itemRef) patch.name = name;
    if (description !== undefined) patch.description = description;
    if (sellingPrice !== undefined) patch.selling_price = round2(sellingPrice);
    if (costPrice !== undefined) patch.cost_price = round2(costPrice);
    if (type === 'service') patch.quantity = null;
    else if (quantity !== undefined) patch.quantity = Math.round(quantity);
    else if (existing.type === 'service') patch.quantity = 0;

    const { data, error } = await ctx.db
      .from('inventory_items')
      .update(patch)
      .eq('id', existing.id)
      .eq('business_id', ctx.business.id)
      .select('*')
      .single();
    if (error) throw fromDbError(error, 'update the item');
    return { updated: true, currency: ctx.currency, item: itemSummary(data as InventoryRow) };
  }

  if (!name) throw new AgentError('VALIDATION', 'name is required to add a new item.');
  const type = oneOf(params.type, 'type', ['product', 'service'] as const);
  if (sellingPrice === undefined) throw new AgentError('VALIDATION', 'selling_price is required to add a new item.');

  const { data, error } = await ctx.db
    .from('inventory_items')
    .insert({
      business_id: ctx.business.id,
      name,
      type,
      description: description ?? null,
      selling_price: round2(sellingPrice),
      cost_price: costPrice === undefined ? null : round2(costPrice),
      quantity: type === 'service' ? null : Math.round(quantity ?? 0),
    })
    .select('*')
    .single();
  if (error) throw fromDbError(error, 'add the item');
  return { created: true, currency: ctx.currency, item: itemSummary(data as InventoryRow) };
}

export async function adjustStock(ctx: LinkedCtx, params: Record<string, unknown>) {
  const ref = str(params.item, 'item', { required: true, max: 200 })!;
  const change = num(params.quantity_change, 'quantity_change');
  const setTo = num(params.set_quantity, 'set_quantity', { min: 0 });
  if ((change === undefined) === (setTo === undefined)) {
    throw new AgentError('VALIDATION', 'Give exactly one of quantity_change (e.g. 10 or -3) or set_quantity.');
  }
  const item = await resolveItem(ctx, ref);
  if (item.type !== 'product') throw new AgentError('VALIDATION', `${item.name} is a service; services have no stock.`);

  const before = Number(item.quantity ?? 0);
  const after = setTo !== undefined ? Math.round(setTo) : before + Math.round(change!);
  if (after < 0) throw new AgentError('VALIDATION', `That would leave ${item.name} at ${after}. Stock is ${before}.`);

  const { error } = await ctx.db
    .from('inventory_items')
    .update({ quantity: after })
    .eq('id', item.id)
    .eq('business_id', ctx.business.id);
  if (error) throw fromDbError(error, 'update stock');
  return { item: item.name, previous_quantity: before, quantity: after, low_stock: after <= LOW_STOCK_AT };
}

export async function deleteItem(ctx: LinkedCtx, params: Record<string, unknown>) {
  const ref = str(params.item, 'item', { required: true, max: 200 })!;
  const item = await resolveItem(ctx, ref);
  const { error } = await ctx.db
    .from('inventory_items')
    .delete()
    .eq('id', item.id)
    .eq('business_id', ctx.business.id);
  if (error) throw fromDbError(error, 'delete the item');
  // Past transactions keep their own copy of the item, so history is unaffected.
  return { deleted: true, item: item.name };
}

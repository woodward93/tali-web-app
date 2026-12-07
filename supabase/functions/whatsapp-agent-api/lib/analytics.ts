// Business analytics for a period, computed the same way as the web app's
// Analytics page (revenue = sale totals, expenses = expense totals).

import { fromDbError, oneOf, round2, str } from './util.ts';
import type { LinkedCtx } from './context.ts';
import { dayBounds, PERIODS, previousRange, type Range, resolveRange } from './dates.ts';
import type { TxRow } from './transactions.ts';
import { LOW_STOCK_AT } from './inventory.ts';

const PAGE = 1000;
const MAX_ROWS = 20000;

async function fetchRange(ctx: LinkedCtx, range: Range, columns: string): Promise<TxRow[]> {
  const { fromDay, toDay } = dayBounds(range, ctx.tz);
  const rows: TxRow[] = [];
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    const { data, error } = await ctx.db
      .from('transactions')
      .select(columns)
      .eq('business_id', ctx.business.id)
      .gte('date', fromDay)
      .lt('date', toDay)
      .order('date', { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw fromDbError(error, 'load transactions');
    rows.push(...((data ?? []) as unknown as TxRow[]));
    if (!data || data.length < PAGE) break;
  }
  return rows;
}

function pctChange(now: number, before: number): number | null {
  if (before === 0) return now === 0 ? 0 : null;
  return round2(((now - before) / Math.abs(before)) * 100);
}

function top<T>(m: Map<string, T>, by: (v: T) => number, n = 5) {
  return [...m.entries()].sort((a, b) => by(b[1]) - by(a[1])).slice(0, n);
}

export async function analytics(ctx: LinkedCtx, params: Record<string, unknown>) {
  const period = oneOf(params.period, 'period', PERIODS, 'this_month');
  const range = resolveRange(period, ctx.tz, new Date(), str(params.from, 'from'), str(params.to, 'to'));

  const rows = await fetchRange(ctx, range, '*, contact:contacts(name)');
  const sales = rows.filter((r) => r.type === 'sale');
  const expenses = rows.filter((r) => r.type === 'expense');
  const sum = (list: TxRow[], f: (r: TxRow) => number) => round2(list.reduce((s, r) => s + f(r), 0));

  const revenue = sum(sales, (r) => Number(r.total));
  const spent = sum(expenses, (r) => Number(r.total));
  const collected = sum(sales, (r) => Number(r.amount_paid ?? 0));

  // Products / services
  const products = new Map<string, { quantity: number; revenue: number; cost: number; costKnown: boolean }>();
  for (const s of sales) {
    for (const i of s.items ?? []) {
      const p = products.get(i.name) ?? { quantity: 0, revenue: 0, cost: 0, costKnown: true };
      p.quantity += Number(i.quantity_selected) || 0;
      p.revenue += Number(i.subtotal) || 0;
      if (i.cost_price === null || i.cost_price === undefined) p.costKnown = false;
      else p.cost += Number(i.cost_price) * (Number(i.quantity_selected) || 0);
      products.set(i.name, p);
    }
  }
  const knownCostItems = [...products.values()].filter((p) => p.costKnown);
  const grossProfitOnCostedItems = knownCostItems.length
    ? round2(knownCostItems.reduce((s, p) => s + p.revenue - p.cost, 0))
    : null;

  // Customers
  const customers = new Map<string, { revenue: number; orders: number }>();
  for (const s of sales) {
    const name = s.contact?.name ?? 'Unknown';
    const c = customers.get(name) ?? { revenue: 0, orders: 0 };
    c.revenue += Number(s.total);
    c.orders += 1;
    customers.set(name, c);
  }

  // Expense categories (the app groups expenses by item name)
  const expenseByItem = new Map<string, number>();
  for (const e of expenses) {
    for (const i of e.items ?? []) expenseByItem.set(i.name, (expenseByItem.get(i.name) ?? 0) + (Number(i.subtotal) || 0));
  }

  const byMethod = new Map<string, number>();
  for (const s of sales) byMethod.set(s.payment_method, (byMethod.get(s.payment_method) ?? 0) + Number(s.total));

  const byDay = new Map<string, number>();
  for (const s of sales) {
    const d = String(s.date).slice(0, 10);
    byDay.set(d, (byDay.get(d) ?? 0) + Number(s.total));
  }
  const bestDay = top(byDay, (v) => v, 1)[0];

  // Previous period of equal length, for comparison
  let comparison = null;
  if (period !== 'all_time') {
    const prev = await fetchRange(ctx, previousRange(range), 'type, total');
    const prevRevenue = sum(prev.filter((r) => r.type === 'sale'), (r) => Number(r.total));
    const prevSpent = sum(prev.filter((r) => r.type === 'expense'), (r) => Number(r.total));
    comparison = {
      previous_sales: prevRevenue,
      previous_expenses: prevSpent,
      previous_net: round2(prevRevenue - prevSpent),
      sales_change_pct: pctChange(revenue, prevRevenue),
      expenses_change_pct: pctChange(spent, prevSpent),
      net_change_pct: pctChange(revenue - spent, prevRevenue - prevSpent),
    };
  }

  // Money owed to / by the business, regardless of period
  const { data: owing, error: owingErr } = await ctx.db
    .from('transactions')
    .select('type, total, amount_paid, contact:contacts(name)')
    .eq('business_id', ctx.business.id)
    .neq('payment_status', 'paid')
    .limit(5000);
  if (owingErr) throw fromDbError(owingErr, 'load outstanding balances');
  const debtors = new Map<string, number>();
  let receivable = 0;
  let payable = 0;
  for (const t of (owing ?? []) as unknown as TxRow[]) {
    const bal = Math.max(Number(t.total) - Number(t.amount_paid ?? 0), 0);
    if (t.type === 'sale') {
      receivable += bal;
      const n = t.contact?.name ?? 'Unknown';
      debtors.set(n, (debtors.get(n) ?? 0) + bal);
    } else payable += bal;
  }

  const { data: low } = await ctx.db
    .from('inventory_items')
    .select('name, quantity')
    .eq('business_id', ctx.business.id)
    .eq('type', 'product')
    .lte('quantity', LOW_STOCK_AT)
    .order('quantity', { ascending: true })
    .limit(10);

  return {
    period: range.label,
    from: dayBounds(range, ctx.tz).fromDay.slice(0, 10),
    to_exclusive: dayBounds(range, ctx.tz).toDay.slice(0, 10),
    currency: ctx.currency,
    sales_total: revenue,
    sales_count: sales.length,
    average_sale: sales.length ? round2(revenue / sales.length) : 0,
    cash_collected_on_these_sales: collected,
    expenses_total: spent,
    expenses_count: expenses.length,
    net_profit: round2(revenue - spent),
    profit_margin_pct: revenue ? round2(((revenue - spent) / revenue) * 100) : null,
    gross_profit_on_items_with_cost_price: grossProfitOnCostedItems,
    comparison,
    best_sales_day: bestDay ? { date: bestDay[0], sales: round2(bestDay[1]) } : null,
    top_products: top(products, (v) => v.revenue).map(([name, v]) => ({
      name,
      quantity: round2(v.quantity),
      revenue: round2(v.revenue),
    })),
    top_customers: top(customers, (v) => v.revenue).map(([name, v]) => ({
      name,
      orders: v.orders,
      revenue: round2(v.revenue),
    })),
    top_expenses: top(expenseByItem, (v) => v).map(([name, v]) => ({ name, amount: round2(v) })),
    sales_by_payment_method: Object.fromEntries([...byMethod.entries()].map(([k, v]) => [k, round2(v)])),
    outstanding_all_time: {
      customers_owe_you: round2(receivable),
      you_owe_suppliers: round2(payable),
      top_debtors: top(debtors, (v) => v).map(([name, v]) => ({ name, balance: round2(v) })),
    },
    low_stock: (low ?? []).map((l: { name: string; quantity: number | null }) => ({ name: l.name, quantity: l.quantity ?? 0 })),
    rows_truncated: rows.length >= MAX_ROWS,
  };
}

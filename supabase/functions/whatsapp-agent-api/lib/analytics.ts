// Business analytics for a period, computed the same way as the web app's
// Analytics page (revenue = sale totals, expenses = expense totals).

import { fromDbError, oneOf, round2, str } from './util.ts';
import type { LinkedCtx } from './context.ts';
import { dayBounds, PERIODS, previousRange, type Range, resolveRange } from './dates.ts';
import type { TxRow } from './transactions.ts';
import { callTaliFunction } from './edge.ts';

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

async function localReport(ctx: LinkedCtx, period: (typeof PERIODS)[number], range: Range) {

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
    rows_truncated: rows.length >= MAX_ROWS,
  };
}

// Ranges Tali's get-analytics-data function supports.
const EDGE_RANGES: Partial<Record<(typeof PERIODS)[number], string>> = {
  last_30_days: '1M',
  last_3_months: '3M',
  last_6_months: '6M',
  this_year: 'YTD',
  all_time: 'ALL',
};

interface EdgeAnalytics {
  metrics: { totalRevenue: number; totalExpenses: number; totalProfit: number; totalOrders: number; averageOrderValue: number; salesGrowth: number; profitMargin: number };
  topProducts: Array<{ name: string; quantity: number; revenue: number }>;
  topCustomers: Array<{ name: string; transactions: number; revenue: number }>;
  topExpenses: Array<{ name: string; amount: number }>;
  topSuppliers: Array<{ name: string; amount: number }>;
  salesByDay: Array<{ day: string; sales: number }>;
}

interface DashboardMetrics {
  metrics: { totalCustomerDebt: number; totalSupplierDebt: number; totalProducts: number };
  lowStockProducts: Array<{ name: string; quantity: number | null }>;
  topDebtors: Array<{ contact_name: string; total_owed: number }>;
}

export async function analytics(ctx: LinkedCtx, params: Record<string, unknown>) {
  const period = oneOf(params.period, 'period', PERIODS, 'this_month');
  const range = resolveRange(period, ctx.tz, new Date(), str(params.from, 'from'), str(params.to, 'to'));
  const edgeRange = EDGE_RANGES[period];

  const [report, dashboard] = await Promise.all([
    edgeRange
      ? callTaliFunction<EdgeAnalytics>(ctx, 'get-analytics-data', { business_id: ctx.business.id, date_range: edgeRange }, 'load the report').then(
        (a) => ({
          period: range.label,
          currency: ctx.currency,
          sales_total: round2(a.metrics.totalRevenue),
          sales_count: a.metrics.totalOrders,
          average_sale: round2(a.metrics.averageOrderValue),
          expenses_total: round2(a.metrics.totalExpenses),
          net_profit: round2(a.metrics.totalProfit),
          profit_margin_pct: round2(a.metrics.profitMargin),
          sales_growth_pct_second_half_vs_first_half: round2(a.metrics.salesGrowth),
          top_products: a.topProducts.map((p) => ({ name: p.name, quantity: p.quantity, revenue: round2(p.revenue) })),
          top_customers: a.topCustomers.map((c) => ({ name: c.name, orders: c.transactions, revenue: round2(c.revenue) })),
          top_expenses: a.topExpenses.map((e) => ({ name: e.name, amount: round2(e.amount) })),
          top_suppliers: a.topSuppliers.map((e) => ({ name: e.name, amount: round2(e.amount) })),
          best_sales_day_of_week: a.salesByDay[0] ?? null,
        }),
      )
      : localReport(ctx, period, range),
    callTaliFunction<DashboardMetrics>(ctx, 'get-dashboard-metrics', { business_id: ctx.business.id, date_range: '1M' }, 'load balances'),
  ]);

  return {
    ...report,
    outstanding_all_time: {
      customers_owe_you: round2(dashboard.metrics.totalCustomerDebt),
      you_owe_suppliers: round2(dashboard.metrics.totalSupplierDebt),
      top_debtors: dashboard.topDebtors.map((d) => ({ name: d.contact_name, balance: round2(d.total_owed) })),
    },
    low_stock: dashboard.lowStockProducts.map((l) => ({ name: l.name, quantity: l.quantity ?? 0 })),
  };
}

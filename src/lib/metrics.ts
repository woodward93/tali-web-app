import { supabase } from './supabase';

export type DateRange = '1M' | '3M' | '6M' | 'YTD' | 'ALL';

export interface DashboardData {
  metrics: {
    totalSales: number;
    totalExpenses: number;
    totalProducts: number;
    totalCustomerDebt: number;
    totalSupplierDebt: number;
    salesGrowth: number;
    profitMargin: number;
    totalOrders: number;
  };
  lowStockProducts: { id: string; name: string; quantity: number; sku: string | null }[];
  topDebtors: { contact_id: string; contact_name: string; total_owed: number }[];
}

export interface AnalyticsData {
  chartData: { date: string; sales: number; expenses: number; profit: number }[];
  topProducts: { name: string; quantity: number; revenue: number }[];
  topCustomers: { name: string; transactions: number; revenue: number }[];
  topExpenses: { name: string; amount: number }[];
  topSuppliers: { name: string; amount: number }[];
  /** Only sales recorded with a time; date-only entries are left out. */
  bestSalesTimes: { time: string; sales: number; count: number }[];
  salesByDay: { day: string; sales: number }[];
  /** Covers all time, regardless of the requested date range. */
  paymentTransactions: { type: 'sale' | 'expense'; total: number; payment_method: string | null }[];
  metrics: {
    averageOrderValue: number;
    repeatCustomerRate: number;
    salesGrowth: number;
    profitMargin: number;
    totalRevenue: number;
    totalExpenses: number;
    totalProfit: number;
    totalOrders: number;
  };
}

// Plain fetch rather than supabase.functions.invoke: the shared client adds an
// x-application-name header that the functions' CORS policy doesn't allow.
async function callFunction<T>(name: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();
  if (error) throw error;
  if (!session) throw new Error('Authentication required');

  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/${name}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    const details = await response.json().catch(() => null);
    throw new Error(details?.error || details?.message || `${name} failed (${response.status})`);
  }
  return response.json();
}

export const getDashboardMetrics = (businessId: string, dateRange: DateRange, signal?: AbortSignal) =>
  callFunction<DashboardData>(
    'get-dashboard-metrics',
    { business_id: businessId, date_range: dateRange },
    signal
  );

export const getAnalyticsData = (businessId: string, dateRange: DateRange, signal?: AbortSignal) =>
  callFunction<AnalyticsData>(
    'get-analytics-data',
    {
      business_id: businessId,
      date_range: dateRange,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    },
    signal
  );

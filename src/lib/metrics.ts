import { callFunction } from './functions';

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

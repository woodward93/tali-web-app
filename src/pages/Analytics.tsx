import React, { useState, useEffect } from 'react';
import {
  Tab,
  TabList,
  TabGroup,
  TabPanel,
  TabPanels,
  DonutChart,
} from '@tremor/react';
import { Coins, ShoppingBag, Users, Wallet } from '../components/ui/icons';
import {
  Card,
  CardHeader,
  EmptyState,
  Money,
  PageHeader,
  PageLoader,
  SegmentedControl,
  StatCard,
} from '../components/ui';
import { format, subMonths, startOfYear, isAfter } from 'date-fns';
import { toast } from 'sonner';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { formatCompact, formatCurrency, formatMoney } from '../lib/format';
import {
  Area,
  AreaChart as RAreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CHART_COLORS, ChartTooltip, chartAxis } from '../components/ui/ChartTooltip';
import { AIInsights } from '../components/AIInsights';
import type { Transaction } from '../types';

type DateRange = '1M' | '3M' | '6M' | 'YTD' | 'ALL';

interface BusinessProfile {
  preferred_currency: string;
}

interface ChartData {
  date: string;
  sales: number;
  expenses: number;
  profit: number;
}

interface ProductPerformance {
  name: string;
  quantity: number;
  revenue: number;
}

interface CustomerPerformance {
  name: string;
  transactions: number;
  revenue: number;
}

interface CategoryPerformance {
  name: string;
  sales: number;
  revenue: number;
}

interface TimeBreakdown {
  time: string;
  sales: number;
  count: number;
}

interface ExpenseBreakdown {
  name: string;
  amount: number;
}

interface DayBreakdown {
  day: string;
  sales: number;
}

export function Analytics() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState<DateRange>('3M');
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [chartData, setChartData] = useState<ChartData[]>([]);
  const [topProducts, setTopProducts] = useState<ProductPerformance[]>([]);
  const [topCustomers, setTopCustomers] = useState<CustomerPerformance[]>([]);
  const [topExpenses, setTopExpenses] = useState<ExpenseBreakdown[]>([]);
  const [topSuppliers, setTopSuppliers] = useState<ExpenseBreakdown[]>([]);
  const [bestSalesTimes, setbestSalesTimes] = useState<TimeBreakdown[]>([]);
  const [salesByDay, setSalesByDay] = useState<DayBreakdown[]>([]);
  const [metrics, setMetrics] = useState({
    averageOrderValue: 0,
    repeatCustomerRate: 0,
    salesGrowth: 0,
    profitMargin: 0,
    totalRevenue: 0,
    totalExpenses: 0,
    totalProfit: 0,
    totalOrders: 0
  });

  useEffect(() => {
    if (user) {
      loadBusinessProfile();
    }
  }, [user]);

  useEffect(() => {
    if (transactions.length > 0) {
      processData();
    }
  }, [transactions, dateRange]);

  const loadBusinessProfile = async () => {
    try {
      const { data, error } = await supabase
        .from('businesses')
        .select('id, preferred_currency')
        .eq('user_id', user?.id)
        .single();

      if (error) throw error;
      setBusinessProfile(data);
      
      if (data) {
        await loadTransactions(data.id);
      }
    } catch (err) {
      console.error('Error loading business profile:', err);
      toast.error('Failed to load business profile');
    }
  };

  const loadTransactions = async (businessId: string) => {
    try {
      const { data, error } = await supabase
        .from('transactions')
        .select(`
          *,
          contact:contacts(name)
        `)
        .eq('business_id', businessId)
        .order('date', { ascending: true });

      if (error) throw error;
      setTransactions(data || []);
    } catch (err) {
      console.error('Error loading transactions:', err);
      toast.error('Failed to load transactions');
    } finally {
      setLoading(false);
    }
  };

  const getDateRangeStart = () => {
    const now = new Date();
    switch (dateRange) {
      case '1M':
        return subMonths(now, 1);
      case '3M':
        return subMonths(now, 3);
      case '6M':
        return subMonths(now, 6);
      case 'YTD':
        return startOfYear(now);
      case 'ALL':
        return new Date(0);
      default:
        return subMonths(now, 3);
    }
  };

  const processData = () => {
    const rangeStart = getDateRangeStart();
    const filteredTransactions = transactions.filter(t => 
      isAfter(new Date(t.date), rangeStart)
    );

    // Process transactions by date
    const dataByDate = new Map<string, ChartData>();
    filteredTransactions.forEach(transaction => {
      const date = format(new Date(transaction.date), 'yyyy-MM-dd');
      const existing = dataByDate.get(date) || { 
        date, 
        sales: 0, 
        expenses: 0,
        profit: 0
      };

      if (transaction.type === 'sale') {
        existing.sales += transaction.total;
      } else {
        existing.expenses += transaction.total;
      }
      existing.profit = existing.sales - existing.expenses;
      dataByDate.set(date, existing);
    });

    setChartData(Array.from(dataByDate.values()).sort((a, b) => a.date.localeCompare(b.date)));

    // Calculate top products
    const productPerformance = new Map<string, ProductPerformance>();
    filteredTransactions
      .filter(t => t.type === 'sale')
      .forEach(transaction => {
        transaction.items.forEach(item => {
          const existing = productPerformance.get(item.name) || {
            name: item.name,
            quantity: 0,
            revenue: 0
          };
          existing.quantity += item.quantity_selected;
          existing.revenue += item.subtotal;
          productPerformance.set(item.name, existing);
        });
      });

    setTopProducts(
      Array.from(productPerformance.values())
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 5)
    );

    // Calculate top customers
    const customerPerformance = new Map<string, CustomerPerformance>();
    filteredTransactions
      .filter(t => t.type === 'sale' && t.contact?.name)
      .forEach(transaction => {
        const customerName = transaction.contact!.name;
        const existing = customerPerformance.get(customerName) || {
          name: customerName,
          transactions: 0,
          revenue: 0
        };
        existing.transactions += 1;
        existing.revenue += transaction.total;
        customerPerformance.set(customerName, existing);
      });

    setTopCustomers(
      Array.from(customerPerformance.values())
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 5)
    );

    // Calculate top expenses by category
    const expensesByCategory = new Map<string, number>();
    filteredTransactions
      .filter(t => t.type === 'expense')
      .forEach(transaction => {
        transaction.items.forEach(item => {
          const currentAmount = expensesByCategory.get(item.name) || 0;
          expensesByCategory.set(item.name, currentAmount + item.subtotal);
        });
      });

    setTopExpenses(
      Array.from(expensesByCategory.entries())
        .map(([name, amount]) => ({ name, amount }))
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 5)
    );

    // Calculate top suppliers
    const supplierExpenses = new Map<string, number>();
    filteredTransactions
      .filter(t => t.type === 'expense' && t.contact?.name)
      .forEach(transaction => {
        const supplierName = transaction.contact!.name;
        const currentAmount = supplierExpenses.get(supplierName) || 0;
        supplierExpenses.set(supplierName, currentAmount + transaction.total);
      });

    setTopSuppliers(
      Array.from(supplierExpenses.entries())
        .map(([name, amount]) => ({ name, amount }))
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 5)
    );

    // Calculate best sales times
    const salesByHour = new Map<string, number>();
    const salesCountByHour = new Map<string, number>();
    filteredTransactions
      .filter(t => t.type === 'sale')
      .forEach(transaction => {
        const hour = new Date(transaction.date).getHours();
        const timeSlot = `${hour.toString().padStart(2, '0')}:00`;
        const currentAmount = salesByHour.get(timeSlot) || 0;
        const currentCount = salesCountByHour.get(timeSlot) || 0;
        salesByHour.set(timeSlot, currentAmount + transaction.total);
        salesCountByHour.set(timeSlot, currentCount + 1);
      });

    setbestSalesTimes(
      Array.from(salesByHour.entries())
        .map(([time, sales]) => ({ 
          time, 
          sales,
          count: salesCountByHour.get(time) || 0
        }))
        .sort((a, b) => b.sales - a.sales)
    );

    // Calculate sales by day of week
    const salesByDay = new Map<string, number>();
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    filteredTransactions
      .filter(t => t.type === 'sale')
      .forEach(transaction => {
        const day = days[new Date(transaction.date).getDay()];
        const currentAmount = salesByDay.get(day) || 0;
        salesByDay.set(day, currentAmount + transaction.total);
      });

    setSalesByDay(
      Array.from(salesByDay.entries())
        .map(([day, sales]) => ({ day, sales }))
        .sort((a, b) => b.sales - a.sales)
    );

    // Calculate metrics
    const sales = filteredTransactions.filter(t => t.type === 'sale');
    const totalSales = sales.reduce((sum, t) => sum + t.total, 0);
    const totalExpenses = filteredTransactions
      .filter(t => t.type === 'expense')
      .reduce((sum, t) => sum + t.total, 0);

    // Average order value
    const averageOrderValue = sales.length > 0 ? totalSales / sales.length : 0;

    // Repeat customer rate
    const uniqueCustomers = new Set(sales.map(t => t.contact_id)).size;
    const repeatCustomers = uniqueCustomers > 0 
      ? uniqueCustomers / sales.length 
      : 0;

    // Sales growth (comparing with previous period)
    const midPoint = new Date((new Date().getTime() + rangeStart.getTime()) / 2);
    const recentSales = sales
      .filter(t => isAfter(new Date(t.date), midPoint))
      .reduce((sum, t) => sum + t.total, 0);
    const previousSales = sales
      .filter(t => !isAfter(new Date(t.date), midPoint))
      .reduce((sum, t) => sum + t.total, 0);
    const salesGrowth = previousSales > 0 
      ? ((recentSales - previousSales) / previousSales) * 100 
      : 0;

    // Profit margin
    const profitMargin = totalSales > 0 
      ? ((totalSales - totalExpenses) / totalSales) * 100 
      : 0;

    setMetrics({
      averageOrderValue,
      repeatCustomerRate: repeatCustomers * 100,
      salesGrowth,
      profitMargin,
      totalRevenue: totalSales,
      totalExpenses,
      totalProfit: totalSales - totalExpenses,
      totalOrders: sales.length
    });
  };

  const cur = businessProfile?.preferred_currency;
  const money = (v: number) => formatMoney(v, cur);

  if (loading) {
    return <PageLoader label="Crunching your numbers…" />;
  }

  const paymentMethodData = transactions
    .filter(t => t.type === 'sale')
    .reduce((acc, t) => {
      const label = (t.payment_method || 'other').replace(/_/g, ' ');
      const method = acc.find(m => m.name === label);
      if (method) {
        method.value += t.total;
      } else {
        acc.push({ name: label, value: t.total });
      }
      return acc;
    }, [] as { name: string; value: number }[]);

  const RevenueChart = ({
    data,
    keys,
  }: {
    data: ChartData[];
    keys: { key: string; name: string; color: string }[];
  }) => (
    <div className="-ml-2 mt-6 h-64 sm:h-80">
      <ResponsiveContainer width="100%" height="100%">
        <RAreaChart data={data}>
          <defs>
            {keys.map(k => (
              <linearGradient key={k.key} id={`grad-${k.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={k.color} stopOpacity={0.18} />
                <stop offset="100%" stopColor={k.color} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} strokeDasharray="4 4" />
          <XAxis dataKey="date" {...chartAxis} dy={8} minTickGap={24} tickFormatter={(d: string) => format(new Date(d), 'MMM d')} />
          <YAxis {...chartAxis} width={48} tickFormatter={formatCompact} />
          <Tooltip content={<ChartTooltip currency={cur} />} cursor={{ stroke: '#E5E7EB' }} />
          {keys.map(k => (
            <Area
              key={k.key}
              type="monotone"
              dataKey={k.key}
              name={k.name}
              stroke={k.color}
              strokeWidth={2}
              fill={`url(#grad-${k.key})`}
              activeDot={{ r: 4, strokeWidth: 0 }}
            />
          ))}
        </RAreaChart>
      </ResponsiveContainer>
    </div>
  );

  const RankedBars = ({
    data,
    valueKey,
    color,
  }: {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    data: any[];
    valueKey: string;
    color: string;
  }) => {
    if (!data.length) return <EmptyState className="py-10" title="No data for this period" />;
    const max = Math.max(...data.map((d: Record<string, unknown>) => Number(d[valueKey]) || 0), 1);
    return (
      <ul className="mt-5 space-y-3.5">
        {data.slice(0, 6).map((d: { name: string } & Record<string, unknown>, i: number) => {
          const v = Number(d[valueKey]) || 0;
          return (
            <li key={d.name + i}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="w-4 shrink-0 text-xs font-medium text-gray-400">{i + 1}</span>
                  <span className="truncate font-medium text-gray-800">{d.name}</span>
                </span>
                <span className="tabular shrink-0 font-semibold text-gray-900">{money(v)}</span>
              </div>
              <div className="ml-6 mt-1.5 h-1.5 overflow-hidden rounded-full bg-gray-100">
                <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.max(4, (v / max) * 100)}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
    );
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        title="Analytics"
        description="Understand trends in your sales, expenses and customers."
        actions={
          <>
            <AIInsights
              metrics={metrics}
              topProducts={topProducts}
              topCustomers={topCustomers}
            />
            <SegmentedControl<DateRange>
              value={dateRange}
              onChange={setDateRange}
              options={[
                { value: '1M', label: '1M' },
                { value: '3M', label: '3M' },
                { value: '6M', label: '6M' },
                { value: 'YTD', label: 'YTD' },
                { value: 'ALL', label: 'All' },
              ]}
            />
          </>
        }
      />

      {/* Key Metrics */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          icon={Coins}
          tone="primary"
          label="Total revenue"
          value={<Money value={formatCurrency(metrics.totalRevenue)} currency={cur} />}
          trend={metrics.salesGrowth}
          trendLabel="vs previous period"
        />
        <StatCard
          icon={Wallet}
          label="Total profit"
          value={<Money value={formatCurrency(metrics.totalProfit)} currency={cur} />}
          hint={`${metrics.profitMargin.toFixed(1)}% margin`}
        />
        <StatCard
          icon={ShoppingBag}
          label="Average order value"
          value={<Money value={formatCurrency(metrics.averageOrderValue)} currency={cur} />}
          hint={`${metrics.totalOrders} total orders`}
        />
        <StatCard
          icon={Users}
          label="Customer retention"
          value={`${metrics.repeatCustomerRate.toFixed(1)}%`}
          hint="Repeat customer rate"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <TabGroup>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <CardHeader title="Revenue overview" description="Sales, expenses and profit over time" />
              <TabList variant="solid" className="self-start">
                <Tab>Revenue</Tab>
                <Tab>Profit</Tab>
              </TabList>
            </div>
            <TabPanels>
              <TabPanel>
                <RevenueChart data={chartData} keys={[
                  { key: 'sales', name: 'Sales', color: CHART_COLORS.primary },
                  { key: 'expenses', name: 'Expenses', color: CHART_COLORS.danger },
                ]} />
              </TabPanel>
              <TabPanel>
                <RevenueChart data={chartData} keys={[
                  { key: 'profit', name: 'Profit', color: CHART_COLORS.success },
                ]} />
              </TabPanel>
            </TabPanels>
          </TabGroup>
        </Card>

        <Card>
          <CardHeader title="Sales by day of week" description="When your customers buy most" />
          <RankedBars data={salesByDay.map(d => ({ name: d.day, sales: d.sales }))} valueKey="sales" color="bg-primary-400" />
        </Card>

        <Card>
          <CardHeader title="Best sales times" description="Your busiest hours" />
          {bestSalesTimes.length === 0 ? (
            <EmptyState className="py-10" title="No sales in this period" />
          ) : (
            <ul className="mt-4 divide-y divide-gray-100">
              {bestSalesTimes.slice(0, 5).map((timeSlot, index) => (
                <li key={timeSlot.time} className="flex items-center gap-3 py-3">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-semibold ${index === 0 ? 'bg-primary-600 text-white' : 'bg-gray-50 text-gray-600'}`}>
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-gray-900">{timeSlot.time}</p>
                    <p className="text-xs text-gray-500">
                      {timeSlot.count} {timeSlot.count === 1 ? 'sale' : 'sales'}
                    </p>
                  </div>
                  <p className="tabular text-sm font-semibold text-gray-900">{money(timeSlot.sales)}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Top products" description="By revenue" />
          <RankedBars data={topProducts} valueKey="revenue" color="bg-primary-600" />
        </Card>

        <Card>
          <CardHeader title="Top expenses" description="Where your money goes" />
          <RankedBars data={topExpenses} valueKey="amount" color="bg-rose-500" />
        </Card>

        <Card>
          <CardHeader title="Top customers" description="By revenue" />
          <RankedBars data={topCustomers} valueKey="revenue" color="bg-emerald-500" />
        </Card>

        <Card>
          <CardHeader title="Top suppliers" description="By amount spent" />
          <RankedBars data={topSuppliers} valueKey="amount" color="bg-amber-500" />
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Sales by payment method" description="How customers pay you" />
          {paymentMethodData.length === 0 ? (
            <EmptyState className="py-10" title="No sales in this period" />
          ) : (
            <div className="mt-6 grid items-center gap-6 sm:grid-cols-2">
              <DonutChart
                className="h-56"
                data={paymentMethodData}
                category="value"
                index="name"
                valueFormatter={money}
                colors={["blue", "emerald", "amber", "rose", "violet", "slate"]}
                showAnimation
              />
              <ul className="space-y-3">
                {paymentMethodData.map((m, i) => {
                  const total = paymentMethodData.reduce((a, b) => a + b.value, 0) || 1;
                  const dot = ['bg-blue-500', 'bg-emerald-500', 'bg-amber-500', 'bg-rose-500', 'bg-violet-500', 'bg-slate-500'][i % 6];
                  return (
                    <li key={m.name} className="flex items-center gap-3 text-sm">
                      <span className={`h-2.5 w-2.5 rounded-sm ${dot}`} />
                      <span className="flex-1 capitalize text-gray-700">{m.name}</span>
                      <span className="text-xs text-gray-500">{((m.value / total) * 100).toFixed(0)}%</span>
                      <span className="tabular w-32 text-right font-semibold text-gray-900">{money(m.value)}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

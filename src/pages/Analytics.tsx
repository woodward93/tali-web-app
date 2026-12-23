import { useState, useEffect } from 'react';
import {
  Tab,
  TabList,
  TabGroup,
  TabPanel,
  TabPanels,
  DonutChart,
} from '@tremor/react';
import { AlertTriangle, Coins, ShoppingBag, Users, Wallet } from '../components/ui/icons';
import {
  Button,
  Card,
  CardHeader,
  EmptyState,
  Money,
  PageHeader,
  PageLoader,
  SegmentedControl,
  StatCard,
} from '../components/ui';
import { format, parseISO } from 'date-fns';
import { toast } from 'sonner';
import { loadBusinessProfile } from '../lib/supabase';
import { getAnalyticsData } from '../lib/metrics';
import type { AnalyticsData, DateRange } from '../lib/metrics';
import { useAuth } from '../hooks/useAuth';
import { useRangeData } from '../hooks/useRangeData';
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

interface BusinessProfile {
  id: string;
  preferred_currency: string;
}

const EMPTY_ANALYTICS: AnalyticsData = {
  chartData: [],
  topProducts: [],
  topCustomers: [],
  topExpenses: [],
  topSuppliers: [],
  bestSalesTimes: [],
  salesByDay: [],
  paymentTransactions: [],
  metrics: {
    averageOrderValue: 0,
    repeatCustomerRate: 0,
    salesGrowth: 0,
    profitMargin: 0,
    totalRevenue: 0,
    totalExpenses: 0,
    totalProfit: 0,
    totalOrders: 0,
  },
};

export function Analytics() {
  const { user } = useAuth();
  const [profileLoading, setProfileLoading] = useState(true);
  const [dateRange, setDateRange] = useState<DateRange>('3M');
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile | null>(null);
  const {
    data,
    loading: refreshing,
    error,
    retry,
  } = useRangeData(getAnalyticsData, businessProfile?.id, dateRange);
  const {
    chartData,
    topProducts,
    topCustomers,
    topExpenses,
    topSuppliers,
    bestSalesTimes,
    salesByDay,
    paymentTransactions,
    metrics,
  } = data ?? EMPTY_ANALYTICS;

  // Keyed on the id: auth events replace the user object without changing the user
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    loadBusinessProfile()
      .then(setBusinessProfile)
      .catch((err) => {
        console.error('Error loading business profile:', err);
        toast.error('Failed to load business profile');
      })
      .finally(() => setProfileLoading(false));
  }, [userId]);

  const cur = businessProfile?.preferred_currency;
  const money = (v: number) => formatMoney(v, cur);

  if (profileLoading || (businessProfile && !data && !error)) {
    return <PageLoader label="Crunching your numbers…" />;
  }

  if (error) {
    return (
      <Card>
        <EmptyState
          icon={AlertTriangle}
          title="Couldn't load your analytics"
          description="Check your connection and try again."
          action={<Button onClick={retry}>Try again</Button>}
        />
      </Card>
    );
  }

  const paymentMethodData = paymentTransactions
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
    data: AnalyticsData['chartData'];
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
          <XAxis dataKey="date" {...chartAxis} dy={8} minTickGap={24} tickFormatter={(d: string) => format(parseISO(d), 'MMM d')} />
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
              metrics={{ ...metrics, totalSales: metrics.totalRevenue }}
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
      <div
        aria-busy={refreshing}
        className={`grid grid-cols-2 gap-3 transition-opacity sm:gap-4 xl:grid-cols-4 ${refreshing ? 'opacity-60' : ''}`}
      >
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
          hint="Bought more than once"
        />
      </div>

      {/* Charts */}
      <div
        className={`grid grid-cols-1 gap-4 transition-opacity sm:gap-6 lg:grid-cols-2 ${refreshing ? 'opacity-60' : ''}`}
      >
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
            <EmptyState
              className="py-10"
              title="No sale times to show"
              description="Only sales recorded with a time of day are counted here."
            />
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

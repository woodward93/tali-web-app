import { useState, useEffect, useMemo } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  format,
  subMonths,
  startOfYear,
  isAfter,
  startOfMonth,
  differenceInCalendarMonths,
  addMonths,
} from 'date-fns';
import { toast } from 'sonner';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { formatCompact, formatCurrency, formatMoney } from '../lib/format';
import type { Transaction } from '../types';
import {
  Avatar,
  Badge,
  ButtonLink,
  Card,
  Money,
  CardHeader,
  EmptyState,
  PageHeader,
  SegmentedControl,
  Skeleton,
  StatCard,
  StatusBadge,
  TableCard,
  buttonClass,
} from '../components/ui';
import {
  AlertTriangle,
  ArrowRight,
  Coins,
  FileText,
  Package,
  Plus,
  Receipt,
  Users,
  Wallet,
  ChartLine,
} from '../components/ui/icons';
import type { IconComponent } from '../components/ui/icons';

type DateRange = '1M' | '3M' | '6M' | 'YTD' | 'ALL';

interface BusinessProfile {
  id: string;
  name?: string | null;
  preferred_currency: string;
}

interface LowStockProduct {
  id: string;
  name: string;
  quantity: number;
  sku: string | null;
}

interface CustomerDebt {
  contact_id: string;
  contact_name: string;
  total_owed: number;
}

type DashboardTransaction = Transaction & { contact?: { name: string } | null };

const RANGE_OPTIONS: { value: DateRange; label: string }[] = [
  { value: '1M', label: '1M' },
  { value: '3M', label: '3M' },
  { value: '6M', label: '6M' },
  { value: 'YTD', label: 'YTD' },
  { value: 'ALL', label: 'All' },
];

const RANGE_LABEL: Record<DateRange, string> = {
  '1M': 'vs previous 2 weeks',
  '3M': 'vs previous 6 weeks',
  '6M': 'vs previous 3 months',
  YTD: 'vs first half of period',
  ALL: 'vs first half of period',
};

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export function Dashboard() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState<DateRange>('3M');
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile | null>(null);
  const [transactions, setTransactions] = useState<DashboardTransaction[]>([]);
  const [lowStockProducts, setLowStockProducts] = useState<LowStockProduct[]>([]);
  const [topDebtors, setTopDebtors] = useState<CustomerDebt[]>([]);
  const [metrics, setMetrics] = useState({
    totalSales: 0,
    totalExpenses: 0,
    totalProducts: 0,
    totalCustomerDebt: 0,
    totalSupplierDebt: 0,
    salesGrowth: 0,
    profitMargin: 0,
    totalOrders: 0,
  });

  useEffect(() => {
    if (user) {
      loadBusinessProfile();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    if (businessProfile) {
      Promise.all([loadTransactions(), loadInventoryMetrics(), loadDebtMetrics()]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [businessProfile, dateRange]);

  const currency = businessProfile?.preferred_currency;
  const money = (v: number) => formatMoney(v, currency);

  const loadBusinessProfile = async () => {
    try {
      const { data: businesses, error: businessError } = await supabase
        .from('businesses')
        .select('id, name, preferred_currency')
        .eq('user_id', user?.id);

      if (businessError) throw businessError;
      if (!businesses || businesses.length === 0) {
        setLoading(false);
        return;
      }

      setBusinessProfile(businesses[0]);
    } catch (err) {
      console.error('Error loading business profile:', err);
      toast.error('Failed to load business profile');
      setLoading(false);
    }
  };

  const loadTransactions = async () => {
    try {
      const { data, error } = await supabase
        .from('transactions')
        .select(
          `
          *,
          contact:contacts(name)
        `
        )
        .eq('business_id', businessProfile!.id)
        .order('date', { ascending: true });

      if (error) throw error;
      setTransactions(data || []);
      processTransactionData(data || []);
    } catch (err) {
      console.error('Error loading transactions:', err);
      toast.error('Failed to load transactions');
    }
  };

  const loadInventoryMetrics = async () => {
    try {
      const { data: products, error: productsError } = await supabase
        .from('inventory_items')
        .select('id, name, quantity, sku', { count: 'exact' })
        .eq('business_id', businessProfile!.id)
        .eq('type', 'product');

      if (productsError) throw productsError;

      const lowStock = (products || []).filter((p) => p.quantity <= 3);
      setLowStockProducts(lowStock);

      setMetrics((prev) => ({
        ...prev,
        totalProducts: products?.length || 0,
      }));
    } catch (err) {
      console.error('Error loading inventory metrics:', err);
      toast.error('Failed to load inventory metrics');
    }
  };

  const loadDebtMetrics = async () => {
    try {
      const { data: customerDebts, error: customerDebtsError } = await supabase
        .from('transactions')
        .select(
          `
          contact_id,
          contact:contacts(name),
          total,
          amount_paid
        `
        )
        .eq('business_id', businessProfile!.id)
        .eq('type', 'sale')
        .neq('payment_status', 'paid');

      if (customerDebtsError) throw customerDebtsError;

      const { data: supplierDebts, error: supplierDebtsError } = await supabase
        .from('transactions')
        .select(
          `
          contact_id,
          contact:contacts(name),
          total,
          amount_paid
        `
        )
        .eq('business_id', businessProfile!.id)
        .eq('type', 'expense')
        .neq('payment_status', 'paid');

      if (supplierDebtsError) throw supplierDebtsError;

      const totalCustomerDebt = (customerDebts || []).reduce(
        (sum, t) => sum + (t.total - (t.amount_paid || 0)),
        0
      );

      const totalSupplierDebt = (supplierDebts || []).reduce(
        (sum, t) => sum + (t.total - (t.amount_paid || 0)),
        0
      );

      const debtorMap = new Map<string, CustomerDebt>();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      customerDebts?.forEach((t: any) => {
        const existing = debtorMap.get(t.contact_id) || {
          contact_id: t.contact_id,
          contact_name: t.contact?.name ?? 'Unknown',
          total_owed: 0,
        };
        existing.total_owed += t.total - (t.amount_paid || 0);
        debtorMap.set(t.contact_id, existing);
      });

      const topDebtors = Array.from(debtorMap.values())
        .sort((a, b) => b.total_owed - a.total_owed)
        .slice(0, 5);

      setTopDebtors(topDebtors);
      setMetrics((prev) => ({
        ...prev,
        totalCustomerDebt,
        totalSupplierDebt,
      }));
    } catch (err) {
      console.error('Error loading debt metrics:', err);
      toast.error('Failed to load debt metrics');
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

  const processTransactionData = (transactions: Transaction[]) => {
    const rangeStart = getDateRangeStart();
    const filteredTransactions = transactions.filter((t) => isAfter(new Date(t.date), rangeStart));

    const sales = filteredTransactions.filter((t) => t.type === 'sale');
    const expenses = filteredTransactions.filter((t) => t.type === 'expense');
    const totalSales = sales.reduce((sum, t) => sum + t.total, 0);
    const totalExpenses = expenses.reduce((sum, t) => sum + t.total, 0);

    const midPoint = new Date((new Date().getTime() + rangeStart.getTime()) / 2);
    const recentSales = sales
      .filter((t) => isAfter(new Date(t.date), midPoint))
      .reduce((sum, t) => sum + t.total, 0);
    const previousSales = sales
      .filter((t) => !isAfter(new Date(t.date), midPoint))
      .reduce((sum, t) => sum + t.total, 0);
    const salesGrowth =
      previousSales > 0 ? ((recentSales - previousSales) / previousSales) * 100 : 0;

    const profitMargin = totalSales > 0 ? ((totalSales - totalExpenses) / totalSales) * 100 : 0;

    setMetrics((prev) => ({
      ...prev,
      totalSales,
      totalExpenses,
      salesGrowth,
      profitMargin,
      totalOrders: sales.length,
    }));

    setLoading(false);
  };

  /* ----------------------------- Derived data ----------------------------- */

  // Monthly sales vs expenses for the selected range (max 12 bars)
  const cashFlow = useMemo(() => {
    const now = new Date();
    let start = startOfMonth(getDateRangeStart());
    if (dateRange === 'ALL') {
      const first = transactions[0] ? startOfMonth(new Date(transactions[0].date)) : startOfMonth(now);
      start = first;
    }
    let months = differenceInCalendarMonths(now, start) + 1;
    if (months > 12) {
      start = startOfMonth(subMonths(now, 11));
      months = 12;
    }
    if (months < 1) months = 1;
    const buckets = Array.from({ length: months }, (_, i) => {
      const d = addMonths(start, i);
      return { key: format(d, 'yyyy-MM'), month: format(d, 'MMM'), sales: 0, expenses: 0 };
    });
    const index = new Map(buckets.map((b, i) => [b.key, i]));
    transactions.forEach((t) => {
      const i = index.get(format(new Date(t.date), 'yyyy-MM'));
      if (i === undefined) return;
      if (t.type === 'sale') buckets[i].sales += t.total;
      else buckets[i].expenses += t.total;
    });
    return buckets;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactions, dateRange]);

  const recentTransactions = useMemo(
    () =>
      [...transactions]
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        .slice(0, 6),
    [transactions]
  );

  const netProfit = metrics.totalSales - metrics.totalExpenses;

  /* -------------------------------- Render -------------------------------- */

  if (loading) {
    return <DashboardSkeleton />;
  }

  const businessName = businessProfile?.name;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${greeting()}${businessName ? `, ${businessName}` : ''}`}
        description="Here's what's happening with your business."
        actions={
          <SegmentedControl<DateRange>
            options={RANGE_OPTIONS}
            value={dateRange}
            onChange={setDateRange}
          />
        }
      />

      {/* Quick actions */}
      <div className="scrollbar-none -mx-4 flex gap-3 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-4 sm:px-0">
        <QuickAction to="/transactions?new=sale" icon={Receipt} label="New sale" tone="primary" />
        <QuickAction to="/transactions?new=expense" icon={Wallet} label="Record expense" />
        <QuickAction to="/documents" icon={FileText} label="Create invoice" />
        <QuickAction to="/inventory?new=1" icon={Package} label="Add product" />
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard
          icon={Coins}
          tone="primary"
          label="Total sales"
          value={<Money value={formatCurrency(metrics.totalSales)} currency={currency} />}
          trend={metrics.salesGrowth}
          trendLabel={RANGE_LABEL[dateRange]}
        />
        <StatCard
          icon={Wallet}
          label="Total expenses"
          value={<Money value={formatCurrency(metrics.totalExpenses)} currency={currency} />}
          hint={`${metrics.profitMargin.toFixed(1)}% profit margin`}
        />
        <StatCard
          icon={Package}
          label="Products in stock"
          value={metrics.totalProducts.toLocaleString()}
          hint={
            lowStockProducts.length > 0 ? (
              <span className="font-medium text-amber-600">
                {lowStockProducts.length} item{lowStockProducts.length === 1 ? '' : 's'} low on stock
              </span>
            ) : (
              'All items well stocked'
            )
          }
        />
        <StatCard
          icon={Users}
          label="Outstanding balance"
          value={<Money value={formatCurrency(metrics.totalCustomerDebt)} currency={currency} />}
          hint={
            metrics.totalSupplierDebt > 0
              ? `You owe suppliers ${money(metrics.totalSupplierDebt)}`
              : 'Owed by customers'
          }
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        {/* Left column */}
        <div className="space-y-6 xl:col-span-2">
          {/* Cash flow */}
          <Card>
            <CardHeader
              title="Cash flow"
              description="Sales vs. expenses for the selected period"
              action={
                <div className="hidden items-center gap-4 text-xs text-gray-500 sm:flex">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-primary-600" /> Sales
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-primary-200" /> Expenses
                  </span>
                </div>
              }
            />
            <div className="mt-5 grid gap-2 rounded-xl border border-gray-100 bg-gray-50/60 p-3 sm:grid-cols-3 sm:gap-3 sm:p-4">
              <MiniStat label="Sales" value={<Money value={formatCurrency(metrics.totalSales)} currency={currency} />} />
              <MiniStat label="Expenses" value={<Money value={formatCurrency(metrics.totalExpenses)} currency={currency} />} />
              <MiniStat
                label="Net profit"
                value={money(netProfit)}
                className={netProfit >= 0 ? 'text-emerald-600' : 'text-red-600'}
              />
            </div>
            {transactions.length === 0 ? (
              <EmptyState
                icon={ChartLine}
                title="No activity yet"
                description="Record your first sale or expense to see your cash flow here."
              />
            ) : (
              <div className="-ml-2 mt-6 h-64 sm:h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={cashFlow} barGap={4} barCategoryGap="28%">
                    <CartesianGrid vertical={false} stroke="#F1F2F4" strokeDasharray="4 4" />
                    <XAxis
                      dataKey="month"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: '#9CA3AF', fontSize: 12 }}
                      dy={8}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      width={48}
                      tick={{ fill: '#9CA3AF', fontSize: 12 }}
                      tickFormatter={formatCompact}
                    />
                    <Tooltip
                      cursor={{ fill: '#F5F6F8', radius: 8 }}
                      content={<ChartTooltip currency={currency} />}
                    />
                    <Bar dataKey="sales" name="Sales" fill="#0052CC" radius={[6, 6, 0, 0]} maxBarSize={28} />
                    <Bar dataKey="expenses" name="Expenses" fill="#99C2FF" radius={[6, 6, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          {/* Recent transactions */}
          <TableCard
            header={
              <CardHeader
                title="Recent transactions"
                description="Your latest sales and expenses"
                action={
                  <ButtonLink to="/transactions" variant="secondary" size="sm">
                    View all
                  </ButtonLink>
                }
              />
            }
          >
            {recentTransactions.length === 0 ? (
              <EmptyState
                icon={Receipt}
                title="No transactions yet"
                description="Your latest sales and expenses will show up here."
                action={
                  <ButtonLink to="/transactions?new=sale" icon={Plus}>
                    Record a sale
                  </ButtonLink>
                }
              />
            ) : (
              <>
                {/* Mobile list */}
                <ul className="divide-y divide-gray-100 sm:hidden">
                  {recentTransactions.map((t) => (
                    <li key={t.id} className="flex items-center gap-3 px-5 py-3.5">
                      <Avatar name={t.contact?.name || 'N/A'} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-gray-900">
                          {t.contact?.name || 'N/A'}
                        </p>
                        <p className="text-xs text-gray-500">
                          {format(new Date(t.date), 'MMM d, yyyy')} ·{' '}
                          {t.type === 'sale' ? 'Sale' : 'Expense'}
                        </p>
                      </div>
                      <div className="text-right">
                        <p
                          className={`tabular text-sm font-semibold ${
                            t.type === 'sale' ? 'text-gray-900' : 'text-red-600'
                          }`}
                        >
                          {t.type === 'expense' ? '−' : ''}
                          {money(t.total)}
                        </p>
                        <StatusBadge status={t.payment_status} />
                      </div>
                    </li>
                  ))}
                </ul>
                {/* Desktop table */}
                <table className="hidden sm:table">
                  <thead>
                    <tr>
                      <th>Contact</th>
                      <th>Type</th>
                      <th className="text-right">Amount</th>
                      <th>Status</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentTransactions.map((t) => (
                      <tr key={t.id} className="hover:bg-gray-50/60">
                        <td>
                          <div className="flex items-center gap-3">
                            <Avatar name={t.contact?.name || 'N/A'} size="sm" />
                            <span className="font-medium text-gray-900">{t.contact?.name || 'N/A'}</span>
                          </div>
                        </td>
                        <td>
                          <StatusBadge status={t.type} label={t.type === 'sale' ? 'Sale' : 'Expense'} />
                        </td>
                        <td className="tabular text-right font-semibold text-gray-900">{money(t.total)}</td>
                        <td>
                          <StatusBadge status={t.payment_status} />
                        </td>
                        <td>{format(new Date(t.date), 'MMM d, yyyy')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </TableCard>
        </div>

        {/* Right column */}
        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Follow-up"
              description={
                topDebtors.length > 0
                  ? `${topDebtors.length} customer${topDebtors.length === 1 ? '' : 's'} with unpaid balances`
                  : 'Customers with unpaid balances'
              }
              action={
                <Link
                  to="/transactions"
                  className="text-sm font-medium text-primary-600 hover:text-primary-700"
                >
                  Manage
                </Link>
              }
            />
            {topDebtors.length === 0 ? (
              <EmptyState
                className="py-8"
                icon={Users}
                title="All caught up"
                description="No customer owes you money right now."
              />
            ) : (
              <ul className="mt-4 space-y-2">
                {topDebtors.map((debtor) => (
                  <li
                    key={debtor.contact_id}
                    className="flex items-center gap-3 rounded-xl border border-gray-100 p-3"
                  >
                    <Avatar name={debtor.contact_name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-gray-900">{debtor.contact_name}</p>
                      <p className="tabular text-sm font-semibold text-gray-900">{money(debtor.total_owed)}</p>
                    </div>
                    <Badge tone="danger">Owing</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Low stock"
              description="Products with 3 or fewer units left"
              action={
                <Link
                  to="/inventory"
                  className="text-sm font-medium text-primary-600 hover:text-primary-700"
                >
                  Inventory
                </Link>
              }
            />
            {lowStockProducts.length === 0 ? (
              <EmptyState
                className="py-8"
                icon={Package}
                title="Stock looks healthy"
                description="We'll flag products here when they run low."
              />
            ) : (
              <ul className="mt-4 divide-y divide-gray-100">
                {lowStockProducts.slice(0, 6).map((product) => (
                  <li key={product.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        product.quantity === 0 ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-600'
                      }`}
                    >
                      <AlertTriangle className="h-[18px] w-[18px]" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-gray-900">{product.name}</p>
                      {product.sku && <p className="truncate text-xs text-gray-500">SKU: {product.sku}</p>}
                    </div>
                    <Badge tone={product.quantity === 0 ? 'danger' : 'warning'}>
                      {product.quantity === 0 ? 'Out of stock' : `${product.quantity} left`}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
            {lowStockProducts.length > 6 && (
              <Link
                to="/inventory"
                className={buttonClass('secondary', 'sm', 'mt-4 w-full')}
              >
                View {lowStockProducts.length - 6} more
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function QuickAction({
  to,
  icon: Icon,
  label,
  tone = 'default',
}: {
  to: string;
  icon: IconComponent;
  label: string;
  tone?: 'default' | 'primary';
}) {
  return (
    <Link
      to={to}
      className={`group flex min-w-[9.5rem] shrink-0 items-center gap-3 rounded-2xl border p-3 pr-4 shadow-card transition-all hover:-translate-y-0.5 hover:shadow-card-hover sm:min-w-0 ${
        tone === 'primary'
          ? 'border-primary-600 bg-primary-600 text-white'
          : 'border-gray-100 bg-white text-gray-900'
      }`}
    >
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
          tone === 'primary' ? 'bg-white/15 text-white' : 'bg-primary-50 text-primary-600'
        }`}
      >
        <Icon className="h-5 w-5" />
      </span>
      <span className="text-sm font-semibold">{label}</span>
      <Plus
        className={`ml-auto hidden h-4 w-4 shrink-0 sm:block ${
          tone === 'primary' ? 'text-white/70' : 'text-gray-300 group-hover:text-gray-500'
        }`}
      />
    </Link>
  );
}

function MiniStat({ label, value, className }: { label: string; value: ReactNode; className?: string }) {
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-3 sm:block">
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`tabular truncate text-sm font-semibold text-gray-900 sm:mt-0.5 sm:text-base ${className ?? ''}`}>
        {value}
      </p>
    </div>
  );
}

function ChartTooltip({
  active,
  payload,
  label,
  currency,
}: {
  active?: boolean;
  payload?: { name: string; value: number; color: string }[];
  label?: string;
  currency?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-gray-100 bg-white px-3 py-2.5 text-xs shadow-popover">
      <p className="mb-1.5 font-semibold text-gray-900">{label}</p>
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2 text-gray-600">
          <span className="h-2 w-2 rounded-sm" style={{ background: p.color }} />
          {p.name}
          <span className="tabular ml-auto pl-4 font-semibold text-gray-900">{formatMoney(p.value, currency)}</span>
        </p>
      ))}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-72" />
        </div>
        <Skeleton className="h-10 w-64" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Card key={i}>
            <Skeleton className="h-10 w-10 rounded-xl" />
            <Skeleton className="mt-4 h-7 w-32" />
            <Skeleton className="mt-2 h-4 w-24" />
          </Card>
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="mt-6 h-64 w-full" />
        </Card>
        <Card>
          <Skeleton className="h-5 w-24" />
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="mt-4 h-14 w-full" />
          ))}
        </Card>
      </div>
    </div>
  );
}

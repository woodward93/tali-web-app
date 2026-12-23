import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { business_id, date_range } = await req.json();
    if (!business_id) {
      return new Response(JSON.stringify({ error: 'Missing business_id' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const adminClient = createClient(supabaseUrl, supabaseServiceKey);

    const { data: business, error: bizError } = await adminClient
      .from('businesses')
      .select('id')
      .eq('id', business_id)
      .eq('user_id', user.id)
      .maybeSingle();

    if (bizError || !business) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), {
        status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Compute date range
    const now = new Date();
    let rangeStart: Date;
    switch (date_range) {
      case '1M': rangeStart = new Date(now); rangeStart.setMonth(now.getMonth() - 1); break;
      case '6M': rangeStart = new Date(now); rangeStart.setMonth(now.getMonth() - 6); break;
      case 'YTD': rangeStart = new Date(now.getFullYear(), 0, 1); break;
      case 'ALL': rangeStart = new Date(0); break;
      default: rangeStart = new Date(now); rangeStart.setMonth(now.getMonth() - 3);
    }
    const rangeStartStr = rangeStart.toISOString().split('T')[0];
    const midPoint = new Date((now.getTime() + rangeStart.getTime()) / 2);
    const midPointStr = midPoint.toISOString().split('T')[0];

    const { data: transactions, error: txError } = await adminClient
      .from('transactions')
      .select('id, type, total, date, items, contact_id, payment_method, contact:contacts(name)')
      .eq('business_id', business_id)
      .gte('date', rangeStartStr)
      .order('date', { ascending: true });

    if (txError) throw txError;

    const allTx = transactions || [];
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

    // Chart data by date
    const dataByDate = new Map<string, { date: string; sales: number; expenses: number; profit: number }>();
    allTx.forEach((t: any) => {
      const date = t.date.substring(0, 10);
      const existing = dataByDate.get(date) || { date, sales: 0, expenses: 0, profit: 0 };
      if (t.type === 'sale') existing.sales += t.total;
      else existing.expenses += t.total;
      existing.profit = existing.sales - existing.expenses;
      dataByDate.set(date, existing);
    });
    const chartData = Array.from(dataByDate.values());

    // Top products
    const productMap = new Map<string, { name: string; quantity: number; revenue: number }>();
    allTx.filter((t: any) => t.type === 'sale').forEach((t: any) => {
      (t.items || []).forEach((item: any) => {
        const existing = productMap.get(item.name) || { name: item.name, quantity: 0, revenue: 0 };
        existing.quantity += item.quantity_selected || 0;
        existing.revenue += item.subtotal || 0;
        productMap.set(item.name, existing);
      });
    });
    const topProducts = Array.from(productMap.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 5);

    // Top customers
    const customerMap = new Map<string, { name: string; transactions: number; revenue: number }>();
    allTx.filter((t: any) => t.type === 'sale' && t.contact?.name).forEach((t: any) => {
      const name = t.contact.name;
      const existing = customerMap.get(name) || { name, transactions: 0, revenue: 0 };
      existing.transactions += 1;
      existing.revenue += t.total;
      customerMap.set(name, existing);
    });
    const topCustomers = Array.from(customerMap.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 5);

    // Top expense categories
    const expenseCatMap = new Map<string, number>();
    allTx.filter((t: any) => t.type === 'expense').forEach((t: any) => {
      (t.items || []).forEach((item: any) => {
        expenseCatMap.set(item.name, (expenseCatMap.get(item.name) || 0) + (item.subtotal || 0));
      });
    });
    const topExpenses = Array.from(expenseCatMap.entries())
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount).slice(0, 5);

    // Top suppliers
    const supplierMap = new Map<string, number>();
    allTx.filter((t: any) => t.type === 'expense' && t.contact?.name).forEach((t: any) => {
      supplierMap.set(t.contact.name, (supplierMap.get(t.contact.name) || 0) + t.total);
    });
    const topSuppliers = Array.from(supplierMap.entries())
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount).slice(0, 5);

    // Sales by hour
    const hourSalesMap = new Map<string, number>();
    const hourCountMap = new Map<string, number>();
    allTx.filter((t: any) => t.type === 'sale').forEach((t: any) => {
      const hour = new Date(t.date).getHours();
      const slot = `${hour.toString().padStart(2, '0')}:00`;
      hourSalesMap.set(slot, (hourSalesMap.get(slot) || 0) + t.total);
      hourCountMap.set(slot, (hourCountMap.get(slot) || 0) + 1);
    });
    const bestSalesTimes = Array.from(hourSalesMap.entries())
      .map(([time, sales]) => ({ time, sales, count: hourCountMap.get(time) || 0 }))
      .sort((a, b) => b.sales - a.sales);

    // Sales by day of week
    const dayMap = new Map<string, number>();
    allTx.filter((t: any) => t.type === 'sale').forEach((t: any) => {
      const day = days[new Date(t.date).getDay()];
      dayMap.set(day, (dayMap.get(day) || 0) + t.total);
    });
    const salesByDay = Array.from(dayMap.entries())
      .map(([day, sales]) => ({ day, sales }))
      .sort((a, b) => b.sales - a.sales);

    // Payment method breakdown (use all transactions for the donut chart)
    const { data: allForPayment, error: pmError } = await adminClient
      .from('transactions')
      .select('type, total, payment_method')
      .eq('business_id', business_id);
    if (pmError) throw pmError;
    const paymentTransactions = (allForPayment || []).map((t: any) => ({
      type: t.type,
      total: t.total,
      payment_method: t.payment_method,
    }));

    // Scalar metrics
    const saleTxs = allTx.filter((t: any) => t.type === 'sale');
    const totalSales = saleTxs.reduce((s: number, t: any) => s + t.total, 0);
    const totalExpensesVal = allTx.filter((t: any) => t.type === 'expense').reduce((s: number, t: any) => s + t.total, 0);
    const averageOrderValue = saleTxs.length > 0 ? totalSales / saleTxs.length : 0;
    const uniqueCustomers = new Set(saleTxs.map((t: any) => t.contact_id)).size;
    const repeatCustomerRate = uniqueCustomers > 0 ? (uniqueCustomers / saleTxs.length) * 100 : 0;

    const recentSales = saleTxs.filter((t: any) => t.date >= midPointStr).reduce((s: number, t: any) => s + t.total, 0);
    const previousSales = saleTxs.filter((t: any) => t.date < midPointStr).reduce((s: number, t: any) => s + t.total, 0);
    const salesGrowth = previousSales > 0 ? ((recentSales - previousSales) / previousSales) * 100 : 0;
    const profitMargin = totalSales > 0 ? ((totalSales - totalExpensesVal) / totalSales) * 100 : 0;

    return new Response(JSON.stringify({
      chartData,
      topProducts,
      topCustomers,
      topExpenses,
      topSuppliers,
      bestSalesTimes,
      salesByDay,
      paymentTransactions,
      metrics: {
        averageOrderValue,
        repeatCustomerRate,
        salesGrowth,
        profitMargin,
        totalRevenue: totalSales,
        totalExpenses: totalExpensesVal,
        totalProfit: totalSales - totalExpensesVal,
        totalOrders: saleTxs.length,
      },
    }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Error in get-analytics-data:', error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Internal server error' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

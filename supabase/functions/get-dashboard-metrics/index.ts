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

    // Verify the user's session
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

    // Verify business belongs to user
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

    // Compute date range start
    const now = new Date();
    let rangeStart: Date;
    switch (date_range) {
      case '1M': rangeStart = new Date(now); rangeStart.setMonth(now.getMonth() - 1); break;
      case '6M': rangeStart = new Date(now); rangeStart.setMonth(now.getMonth() - 6); break;
      case 'YTD': rangeStart = new Date(now.getFullYear(), 0, 1); break;
      case 'ALL': rangeStart = new Date(0); break;
      default: rangeStart = new Date(now); rangeStart.setMonth(now.getMonth() - 3); // 3M default
    }
    const midPoint = new Date((now.getTime() + rangeStart.getTime()) / 2);
    const rangeStartStr = rangeStart.toISOString().split('T')[0];
    const midPointStr = midPoint.toISOString().split('T')[0];

    // Fetch transactions in range
    const { data: transactions, error: txError } = await adminClient
      .from('transactions')
      .select('type, total, amount_paid, payment_status, contact_id, contact:contacts(name)')
      .eq('business_id', business_id)
      .gte('date', rangeStartStr);

    if (txError) throw txError;

    // Fetch ALL transactions for period-comparison (recent vs previous)
    const { data: allTransactions, error: allTxError } = await adminClient
      .from('transactions')
      .select('type, total, date')
      .eq('business_id', business_id)
      .gte('date', rangeStartStr);

    if (allTxError) throw allTxError;

    // Compute sales metrics
    const sales = (transactions || []).filter((t: any) => t.type === 'sale');
    const expenses = (transactions || []).filter((t: any) => t.type === 'expense');
    const totalSales = sales.reduce((sum: number, t: any) => sum + t.total, 0);
    const totalExpenses = expenses.reduce((sum: number, t: any) => sum + t.total, 0);

    const recentSales = (allTransactions || [])
      .filter((t: any) => t.type === 'sale' && t.date >= midPointStr)
      .reduce((sum: number, t: any) => sum + t.total, 0);
    const previousSales = (allTransactions || [])
      .filter((t: any) => t.type === 'sale' && t.date < midPointStr)
      .reduce((sum: number, t: any) => sum + t.total, 0);
    const salesGrowth = previousSales > 0 ? ((recentSales - previousSales) / previousSales) * 100 : 0;
    const profitMargin = totalSales > 0 ? ((totalSales - totalExpenses) / totalSales) * 100 : 0;
    const totalOrders = sales.length;

    // Debt metrics
    const { data: customerDebts, error: cdError } = await adminClient
      .from('transactions')
      .select('contact_id, contact:contacts(name), total, amount_paid')
      .eq('business_id', business_id)
      .eq('type', 'sale')
      .neq('payment_status', 'paid');
    if (cdError) throw cdError;

    const { data: supplierDebts, error: sdError } = await adminClient
      .from('transactions')
      .select('total, amount_paid')
      .eq('business_id', business_id)
      .eq('type', 'expense')
      .neq('payment_status', 'paid');
    if (sdError) throw sdError;

    const totalCustomerDebt = (customerDebts || []).reduce(
      (sum: number, t: any) => sum + (t.total - (t.amount_paid || 0)), 0
    );
    const totalSupplierDebt = (supplierDebts || []).reduce(
      (sum: number, t: any) => sum + (t.total - (t.amount_paid || 0)), 0
    );

    const debtorMap = new Map<string, { contact_id: string; contact_name: string; total_owed: number }>();
    (customerDebts || []).forEach((t: any) => {
      const existing = debtorMap.get(t.contact_id) || {
        contact_id: t.contact_id,
        contact_name: t.contact?.name || 'Unknown',
        total_owed: 0,
      };
      existing.total_owed += t.total - (t.amount_paid || 0);
      debtorMap.set(t.contact_id, existing);
    });
    const topDebtors = Array.from(debtorMap.values())
      .sort((a, b) => b.total_owed - a.total_owed)
      .slice(0, 5);

    // Low stock products
    const { data: lowStockProducts, error: lsError } = await adminClient
      .from('inventory_items')
      .select('id, name, quantity, sku')
      .eq('business_id', business_id)
      .eq('type', 'product')
      .lte('quantity', 3);
    if (lsError) throw lsError;

    // Total product count
    const { count: totalProducts, error: tpError } = await adminClient
      .from('inventory_items')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', business_id)
      .eq('type', 'product');
    if (tpError) throw tpError;

    return new Response(JSON.stringify({
      metrics: {
        totalSales,
        totalExpenses,
        totalProducts: totalProducts || 0,
        totalCustomerDebt,
        totalSupplierDebt,
        salesGrowth,
        profitMargin,
        totalOrders,
      },
      lowStockProducts: lowStockProducts || [],
      topDebtors,
    }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Error in get-dashboard-metrics:', error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Internal server error' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

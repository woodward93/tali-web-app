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

    const { business_id, name, domain, description } = await req.json();
    if (!business_id) {
      return new Response(JSON.stringify({ error: 'Missing business_id' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (!name || !domain) {
      return new Response(JSON.stringify({ error: 'Missing required fields: name, domain' }), {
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

    const { data: existing, error: existingError } = await adminClient
      .from('shops')
      .select('id')
      .eq('business_id', business_id)
      .maybeSingle();

    if (existingError) throw existingError;
    if (existing) {
      return new Response(JSON.stringify({ error: 'A shop already exists for this business' }), {
        status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: shop, error: shopError } = await adminClient
      .from('shops')
      .insert({
        business_id,
        name,
        domain,
        description: description || null,
        active: true,
      })
      .select()
      .single();

    if (shopError) throw shopError;

    const defaultMethods = [
      { type: 'free', name: 'Free Shipping', cost: 0, enabled: true },
      { type: 'pickup', name: 'Store Pickup', cost: 0, enabled: true },
      { type: 'standard', name: 'Standard Shipping', cost: 10, enabled: false },
      { type: 'flat_rate', name: 'Flat Rate Shipping', cost: 15, enabled: false },
    ];

    for (const method of defaultMethods) {
      const { error: methodError } = await adminClient
        .from('shop_shipping_methods')
        .insert({ shop_id: shop.id, ...method });
      if (methodError) throw methodError;
    }

    return new Response(JSON.stringify({ shop }), {
      status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Error in create-shop:', error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Internal server error' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

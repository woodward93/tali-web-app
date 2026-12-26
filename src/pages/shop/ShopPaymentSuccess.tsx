import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useShop } from '../../hooks/useShop';
import { useCart } from '../../hooks/useCart';
import { supabase } from '../../lib/supabase';
import { formatCurrency } from '../../lib/format';
import { CheckCircle, XCircle, Loader2 } from '../../components/ui/icons';
import { toast } from 'sonner';

interface PendingOrderData {
  reference: string;
  checkoutData: {
    email: string;
    fullName: string;
    phoneNumber: string;
    state: string;
    address: string;
  };
  selectedShipping: string;
  cartItems: any[];
  total: number;
  shippingCost: number;
}

interface ShopData {
  id: string;
  name: string;
  domain: string;
  business: {
    preferred_currency: string;
  };
}

export function ShopPaymentSuccess() {
  const { shop: hookShop, loading: shopLoading } = useShop();
  const { clearCart } = useCart();
  const { domain } = useParams<{ domain: string }>();
  const navigate = useNavigate();
  const [verifying, setVerifying] = useState(true);
  const [paymentStatus, setPaymentStatus] = useState<'success' | 'failed' | 'pending'>('pending');
  const [orderNumber, setOrderNumber] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [shop, setShop] = useState<ShopData | null>(null);
  
  // Use refs to prevent multiple operations
  const verificationAttempted = useRef(false);
  const orderCreated = useRef(false);
  const processedReference = useRef<string>('');

  // Load shop data directly if the hook fails
  useEffect(() => {
    if (hookShop) {
      setShop(hookShop);
    } else if (domain && !shopLoading) {
      loadShopDirectly();
    }
  }, [hookShop, domain, shopLoading]);

  const loadShopDirectly = async () => {
    try {
      console.log('Loading shop directly for domain:', domain);
      const { data, error } = await supabase
        .from('shops')
        .select(`
          *,
          business:businesses(
            preferred_currency
          )
        `)
        .eq('domain', domain)
        .eq('active', true)
        .single();

      if (error) {
        console.error('Error loading shop:', error);
        throw error;
      }

      if (data) {
        console.log('Shop loaded successfully:', data);
        setShop(data);
      } else {
        throw new Error('Shop not found');
      }
    } catch (err) {
      console.error('Failed to load shop:', err);
      setError('Shop not found');
      setPaymentStatus('failed');
      setVerifying(false);
    }
  };

  useEffect(() => {
    // Only proceed with payment verification if we have shop data and haven't attempted verification yet
    if (shop && !verificationAttempted.current) {
      const urlParams = new URLSearchParams(window.location.search);
      const reference = urlParams.get('reference');
      
      if (reference) {
        // Check if we've already processed this reference
        if (processedReference.current === reference) {
          console.log('Reference already processed, skipping verification');
          return;
        }
        
        verificationAttempted.current = true;
        processedReference.current = reference;
        verifyPayment(reference);
      } else {
        setError('No payment reference found');
        setVerifying(false);
        setPaymentStatus('failed');
      }
    }
  }, [shop]);

  const generateOrderNumber = () => {
    const timestamp = Date.now().toString();
    const random = Math.random().toString(36).substring(2, 8).toUpperCase();
    return `ORD-${timestamp}-${random}`;
  };

  const getShippingMethodName = async (shippingMethodId: string): Promise<string> => {
    try {
      const { data, error } = await supabase
        .from('shop_shipping_methods')
        .select('name')
        .eq('id', shippingMethodId)
        .single();

      if (error) {
        console.error('Error fetching shipping method:', error);
        return 'Standard Shipping';
      }

      return data?.name || 'Standard Shipping';
    } catch (err) {
      console.error('Error fetching shipping method:', err);
      return 'Standard Shipping';
    }
  };

  const checkExistingOrder = async (paymentReference: string): Promise<string | null> => {
    try {
      console.log('Checking for existing order with reference:', paymentReference);
      
      const { data, error } = await supabase
        .from('shop_orders')
        .select('order_number')
        .eq('payment_reference', paymentReference)
        .eq('shop_id', shop?.id)
        .maybeSingle();

      if (error && error.code !== 'PGRST116') { // PGRST116 is "not found" error
        console.error('Error checking existing order:', error);
        return null;
      }

      if (data) {
        console.log('Found existing order:', data.order_number);
        return data.order_number;
      }

      return null;
    } catch (err) {
      console.error('Error checking existing order:', err);
      return null;
    }
  };

  const verifyPayment = async (reference: string) => {
    try {
      console.log('Verifying payment with reference:', reference);
      
      // First check if an order already exists for this payment reference
      const existingOrderNumber = await checkExistingOrder(reference);
      if (existingOrderNumber) {
        console.log('Order already exists for this payment reference:', existingOrderNumber);
        setOrderNumber(existingOrderNumber);
        setPaymentStatus('success');
        setVerifying(false);
        
        // Clear cart and session data
        clearCart();
        sessionStorage.removeItem('checkoutData');
        sessionStorage.removeItem('pendingOrderData');
        
        // Clear URL parameters to prevent re-processing
        window.history.replaceState({}, document.title, window.location.pathname);
        
        toast.success('Order already processed successfully!');
        return;
      }
      
      // Verify payment with Supabase edge function
      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/paystack-verify`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ reference })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        console.error('Payment verification failed:', errorData);
        throw new Error(errorData.error || 'Failed to verify payment');
      }

      const verificationData = await response.json();
      console.log('Payment verification response:', verificationData);
      
      if (verificationData.status && verificationData.data.status === 'success') {
        // Payment successful, create order (only if not already created)
        if (!orderCreated.current) {
          console.log('Payment verified successfully, creating order...');
          orderCreated.current = true;
          await createOrder(reference, verificationData.data);
          setPaymentStatus('success');
          
          // Clear URL parameters to prevent re-processing
          window.history.replaceState({}, document.title, window.location.pathname);
          
          toast.success('Order placed successfully!');
        }
      } else {
        console.error('Payment verification failed:', verificationData);
        setPaymentStatus('failed');
        setError(verificationData.message || 'Payment verification failed');
        toast.error('Payment verification failed');
      }
    } catch (err) {
      console.error('Error verifying payment:', err);
      setPaymentStatus('failed');
      setError(err instanceof Error ? err.message : 'Payment verification failed');
      toast.error('Payment verification failed');
    } finally {
      setVerifying(false);
    }
  };

  // Not awaited: a failed email must never make a paid order look unsuccessful.
  // keepalive lets the request finish if the shopper closes the page.
  const sendOrderEmails = (orderId: string) => {
    fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-order-emails`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ order_id: orderId }),
      keepalive: true,
    })
      .then((response) => {
        if (!response.ok) console.error('Order emails failed:', response.status);
      })
      .catch((err) => console.error('Order emails failed:', err));
  };

  const createOrder = async (paymentReference: string, paymentData: any) => {
    if (!shop) {
      throw new Error('Shop not found');
    }

    // Triple-check that order doesn't already exist (race condition protection)
    const existingOrderNumber = await checkExistingOrder(paymentReference);
    if (existingOrderNumber) {
      console.log('Order already exists during creation, skipping:', existingOrderNumber);
      setOrderNumber(existingOrderNumber);
      
      // Clear cart and session data
      clearCart();
      sessionStorage.removeItem('checkoutData');
      sessionStorage.removeItem('pendingOrderData');
      
      return;
    }

    // Get pending order data from session storage
    const pendingOrderDataStr = sessionStorage.getItem('pendingOrderData');
    if (!pendingOrderDataStr) {
      throw new Error('Order data not found in session storage');
    }

    console.log('Pending order data found:', pendingOrderDataStr);

    let pendingOrderData: PendingOrderData;
    try {
      pendingOrderData = JSON.parse(pendingOrderDataStr);
    } catch (parseError) {
      console.error('Error parsing pending order data:', parseError);
      throw new Error('Invalid order data format');
    }

    // Validate required data
    if (!pendingOrderData.checkoutData || !pendingOrderData.cartItems || pendingOrderData.cartItems.length === 0) {
      throw new Error('Incomplete order data');
    }

    // Validate that this is the correct payment reference
    if (pendingOrderData.reference !== paymentReference) {
      console.error('Payment reference mismatch:', {
        pending: pendingOrderData.reference,
        current: paymentReference
      });
      throw new Error('Payment reference mismatch');
    }

    const orderNum = generateOrderNumber();

    // Get shipping method name
    const shippingMethodName = await getShippingMethodName(pendingOrderData.selectedShipping);

    console.log('Creating order with data:', {
      shop_id: shop.id,
      order_number: orderNum,
      customer_name: pendingOrderData.checkoutData.fullName,
      customer_email: pendingOrderData.checkoutData.email,
      total: pendingOrderData.total,
      payment_reference: paymentReference,
      shipping_method: shippingMethodName,
      shipping_cost: pendingOrderData.shippingCost,
      items_count: pendingOrderData.cartItems.length
    });

    const orderData = {
      shop_id: shop.id,
      order_number: orderNum,
      customer_name: pendingOrderData.checkoutData.fullName,
      customer_email: pendingOrderData.checkoutData.email,
      total: pendingOrderData.total,
      status: 'completed',
      payment_reference: paymentReference,
      shipping_method: shippingMethodName,
      shipping_cost: pendingOrderData.shippingCost,
      items: pendingOrderData.cartItems.map(item => ({
        product_id: item.id,
        name: item.name,
        quantity: item.quantity,
        price: item.price,
        total: item.price * item.quantity
      })),
      shipping_address: {
        name: pendingOrderData.checkoutData.fullName,
        phone: pendingOrderData.checkoutData.phoneNumber,
        state: pendingOrderData.checkoutData.state,
        address: pendingOrderData.checkoutData.address
      }
    };

    console.log('Inserting order into database...');

    const { data, error } = await supabase
      .from('shop_orders')
      .insert(orderData)
      .select()
      .single();

    if (error) {
      console.error('Database error creating order:', error);
      
      // Check if this is a duplicate key error (order already exists)
      if (error.code === '23505') { // PostgreSQL unique violation error code
        console.log('Duplicate order detected, checking existing order...');
        const existingOrderNumber = await checkExistingOrder(paymentReference);
        if (existingOrderNumber) {
          setOrderNumber(existingOrderNumber);
          
          // Clear cart and session data
          clearCart();
          sessionStorage.removeItem('checkoutData');
          sessionStorage.removeItem('pendingOrderData');
          
          return;
        }
      }
      
      throw new Error(`Failed to create order: ${error.message}`);
    }

    console.log('Order created successfully:', data);
    setOrderNumber(orderNum);
    sendOrderEmails(data.id);
    
    // Clear cart and session data immediately after successful creation
    clearCart();
    sessionStorage.removeItem('checkoutData');
    sessionStorage.removeItem('pendingOrderData');
    
    console.log('Cart and session data cleared');
  };

  const StatusCard = ({
    tone,
    icon: Icon,
    title,
    children,
  }: {
    tone: 'primary' | 'success' | 'danger';
    icon: typeof CheckCircle;
    title: string;
    children?: React.ReactNode;
  }) => {
    const toneCls = {
      primary: 'bg-primary-50 text-primary-600',
      success: 'bg-emerald-50 text-emerald-600',
      danger: 'bg-red-50 text-red-600',
    }[tone];
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-16 text-center sm:py-24">
        <span className={`flex h-20 w-20 items-center justify-center rounded-full ${toneCls}`}>
          <Icon className={`h-10 w-10 ${tone === 'primary' ? 'animate-spin' : ''}`} />
        </span>
        <h1 className="mt-6 text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">{title}</h1>
        {children}
      </div>
    );
  };

  const pillPrimary = 'inline-flex h-12 items-center justify-center rounded-full bg-primary-700 px-7 text-sm font-semibold text-white hover:bg-primary-800';
  const pillSecondary = 'inline-flex h-12 items-center justify-center rounded-full border border-gray-300 bg-white px-7 text-sm font-semibold text-gray-800 hover:bg-gray-50';

  // Show loading while shop is being loaded
  if (shopLoading || (!shop && !error)) {
    return (
      <StatusCard tone="primary" icon={Loader2} title="Loading shop…" />
    );
  }

  // Show error if shop couldn't be loaded
  if (!shop) {
    return (
      <StatusCard tone="danger" icon={XCircle} title="Shop not found">
        <p className="mt-2 text-gray-500">{error || 'The shop you are looking for could not be found.'}</p>
        <Link to="/" className={`${pillPrimary} mt-8`}>Go to homepage</Link>
      </StatusCard>
    );
  }

  if (verifying) {
    return (
      <StatusCard tone="primary" icon={Loader2} title="Confirming your payment">
        <p className="mt-2 text-gray-500">Please wait while we confirm your payment and create your order. Don&apos;t close this page.</p>
      </StatusCard>
    );
  }

  if (paymentStatus === 'success') {
    return (
      <StatusCard tone="success" icon={CheckCircle} title="Payment successful!">
        <p className="mt-2 text-gray-500">Thank you for your order. Your payment has been processed successfully.</p>
        {orderNumber && (
          <div className="mt-6 w-full rounded-2xl border border-gray-200 bg-gray-50 p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Order number</p>
            <p className="mt-1 break-all font-mono text-base font-semibold text-gray-900">{orderNumber}</p>
            <p className="mt-2 text-sm text-gray-500">You will receive an email confirmation shortly.</p>
          </div>
        )}
        <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <Link to={`/shop/${domain}`} className={pillPrimary}>Continue shopping</Link>
          <Link to={`/shop/${domain}/products`} className={pillSecondary}>View products</Link>
        </div>
      </StatusCard>
    );
  }

  return (
    <StatusCard tone="danger" icon={XCircle} title="Payment failed">
      <p className="mt-2 text-gray-500">{error || 'There was an issue processing your payment. Please try again.'}</p>
      <p className="mt-6 w-full rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">
        If you believe this is an error, please contact the shop before paying again.
      </p>
      <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
        <button type="button" onClick={() => navigate(`/shop/${domain}/checkout`)} className={`${pillPrimary} shadow-none`}>
          Try again
        </button>
        <Link to={`/shop/${domain}`} className={pillSecondary}>Back to shop</Link>
      </div>
    </StatusCard>
  );
}

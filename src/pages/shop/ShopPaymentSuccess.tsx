import React, { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useShop } from '../../hooks/useShop';
import { useCart } from '../../hooks/useCart';
import { supabase } from '../../lib/supabase';
import { callPublicFunction } from '../../lib/functions';
import { CheckCircle, XCircle, Loader2 } from '../../components/ui/icons';
import { toast } from 'sonner';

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
        confirmOrder(reference);
      } else {
        setError('No payment reference found');
        setVerifying(false);
        setPaymentStatus('failed');
      }
    }
  }, [shop]);

  const confirmOrder = async (reference: string) => {
    try {
      // Checks the payment with Paystack and saves the order. Repeating it is safe.
      const order = await callPublicFunction<{ order_id: string; order_number: string }>(
        'complete-checkout',
        { reference }
      );
      sendOrderEmails(order.order_id);

      setOrderNumber(order.order_number);
      setPaymentStatus('success');
      clearCart();
      sessionStorage.removeItem('checkoutData');

      // Clear URL parameters to prevent re-processing
      window.history.replaceState({}, document.title, window.location.pathname);
      toast.success('Order placed successfully!');
    } catch (err) {
      console.error('Error confirming order:', err);
      setPaymentStatus('failed');
      setError(err instanceof Error ? err.message : 'Payment verification failed');
      toast.error('Order not confirmed');
    } finally {
      setVerifying(false);
    }
  };

  // Not awaited: a failed email must never make a paid order look unsuccessful.
  // keepalive lets the request finish if the shopper closes the page.
  const sendOrderEmails = (orderId: string) => {
    callPublicFunction('send-order-emails', { order_id: orderId }, { keepalive: true })
      .catch((err) => console.error('Order emails failed:', err));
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
    <StatusCard tone="danger" icon={XCircle} title="We couldn&apos;t confirm your order">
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

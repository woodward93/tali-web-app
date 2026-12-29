import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useShop } from '../../hooks/useShop';
import { useCart } from '../../hooks/useCart';
import { supabase } from '../../lib/supabase';
import { callPublicFunction, FunctionError } from '../../lib/functions';
import { ArrowLeft, Check, Loader2, Lock, Pencil, ShieldCheck, ShoppingCart, Truck } from '../../components/ui/icons';
import { buttonClass } from '../../components/ui';
import {
  CheckoutSteps,
  Panel,
  PriceTag,
  ProductImage,
  ShopContainer,
  useShopPath,
} from '../../components/shop/storefront';
import { toast } from 'sonner';

interface ShippingMethod {
  id: string;
  type: string;
  name: string;
  cost: number;
  location?: string;
  enabled: boolean;
}

interface CheckoutFormData {
  email: string;
  fullName: string;
  phoneNumber: string;
  state: string;
  address: string;
}

export function ShopShipping() {
  const { shop } = useShop();
  const { cartItems, getCartTotal, updatePrices } = useCart();
  const navigate = useNavigate();
  const shopPath = useShopPath();
  const { domain } = useParams<{ domain: string }>();
  const [shippingMethods, setShippingMethods] = useState<ShippingMethod[]>([]);
  const [selectedShipping, setSelectedShipping] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [processingPayment, setProcessingPayment] = useState(false);
  const [checkoutData, setCheckoutData] = useState<CheckoutFormData | null>(null);

  useEffect(() => {
    // Get checkout data from session storage
    const storedData = sessionStorage.getItem('checkoutData');
    if (!storedData) {
      navigate('../checkout');
      return;
    }
    setCheckoutData(JSON.parse(storedData));

    if (shop) {
      loadShippingMethods();
    }
  }, [shop, navigate]);

  const loadShippingMethods = async () => {
    try {
      const { data, error } = await supabase
        .from('shop_shipping_methods')
        .select('*')
        .eq('shop_id', shop.id)
        .eq('enabled', true)
        .order('cost', { ascending: true });

      if (error) throw error;
      setShippingMethods(data || []);
      
      // Auto-select first method if available
      if (data && data.length > 0) {
        setSelectedShipping(data[0].id);
      }
    } catch (err) {
      console.error('Error loading shipping methods:', err);
    } finally {
      setLoading(false);
    }
  };

  const initializePaystackPayment = async () => {
    if (!selectedShipping) {
      toast.error('Please select a shipping method');
      return;
    }

    if (!shop || !checkoutData) {
      toast.error('Checkout data not found');
      return;
    }

    const subtotal = getCartTotal();
    const selectedMethod = shippingMethods.find(m => m.id === selectedShipping);
    const shippingCost = selectedMethod?.cost || 0;
    const total = subtotal + shippingCost;

    setProcessingPayment(true);

    try {
      // The server works out the price. It refuses if that isn't the total shown here.
      const { authorization_url } = await callPublicFunction<{ authorization_url: string }>('start-checkout', {
        shop_id: shop.id,
        items: cartItems.map(item => ({ product_id: item.id, quantity: item.quantity })),
        shipping_method_id: selectedShipping,
        customer: {
          name: checkoutData.fullName,
          email: checkoutData.email,
          phone: checkoutData.phoneNumber,
          state: checkoutData.state,
          address: checkoutData.address,
        },
        expected_total: total,
        callback_url: `${window.location.origin}/shop/${domain}/payment-success`,
      });

      window.location.href = authorization_url;

    } catch (err) {
      console.error('Error initializing payment:', err);
      let message = err instanceof Error ? err.message : 'Failed to initialize payment';
      if (err instanceof FunctionError) {
        const { prices, unavailable } = err.details as { prices?: Record<string, number>; unavailable?: string[] };
        if (prices) {
          updatePrices(prices);
          await loadShippingMethods();
        }
        if (unavailable) {
          const names = cartItems.filter(item => unavailable.includes(item.id)).map(item => item.name);
          message = `No longer available from this shop: ${names.join(', ')}. Remove from your cart to continue.`;
        }
      }
      toast.error(message);
      setProcessingPayment(false);
    }
  };

  if (!shop || !checkoutData) return null;

  const currency = shop.business.preferred_currency;

  if (cartItems.length === 0) {
    return (
      <ShopContainer className="py-16 sm:py-24">
        <div className="mx-auto flex max-w-md flex-col items-center text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-50 text-primary-600">
            <ShoppingCart className="h-8 w-8" />
          </span>
          <h1 className="mt-6 text-2xl font-bold tracking-tight text-gray-900">Your cart is empty</h1>
          <p className="mt-2 text-gray-500">Add some products before checking out.</p>
          <Link to={shopPath('/products')} className={buttonClass('primary', 'lg', 'mt-8 rounded-full bg-primary-700 px-8 hover:bg-primary-800')}>
            Continue shopping
          </Link>
        </div>
      </ShopContainer>
    );
  }

  const subtotal = getCartTotal();
  const selectedMethod = shippingMethods.find(m => m.id === selectedShipping);
  const shippingCost = selectedMethod?.cost || 0;
  const total = subtotal + shippingCost;

  const deliveryRows: [string, string][] = [
    ['Name', checkoutData.fullName],
    ['Email', checkoutData.email],
    ['Phone', checkoutData.phoneNumber],
    ['State', checkoutData.state],
    ['Address', checkoutData.address],
  ];

  return (
    <ShopContainer className="pt-6 sm:pt-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link to={shopPath('/checkout')} className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-900">
            <ArrowLeft className="h-4 w-4" />
            Back to details
          </Link>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">Delivery &amp; payment</h1>
        </div>
        <CheckoutSteps current={2} />
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-12 lg:items-start">
        <div className="space-y-6 lg:col-span-7">
          {/* Review items */}
          <Panel title="Review items">
            <ul className="divide-y divide-gray-100">
              {cartItems.map((item) => (
                <li key={item.id} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
                  <ProductImage src={item.image} alt={item.name} className="h-16 w-16 shrink-0 rounded-xl" />
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm font-semibold text-gray-900">{item.name}</p>
                    <p className="text-xs text-gray-500">Quantity: {item.quantity}</p>
                  </div>
                  <PriceTag value={item.price * item.quantity} currency={currency} size="sm" />
                </li>
              ))}
            </ul>
          </Panel>

          {/* Shipping methods */}
          <Panel title="Delivery method">
            {loading ? (
              <div className="space-y-3">
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="h-16 animate-pulse rounded-xl bg-gray-100" />
                ))}
              </div>
            ) : shippingMethods.length === 0 ? (
              <div className="flex flex-col items-center rounded-xl bg-gray-50 px-4 py-8 text-center">
                <Truck className="h-8 w-8 text-gray-300" />
                <p className="mt-2 text-sm font-medium text-gray-900">No delivery methods available</p>
                <p className="mt-0.5 text-sm text-gray-500">Please contact the shop to arrange delivery.</p>
              </div>
            ) : (
              <div className="space-y-3" role="radiogroup" aria-label="Delivery method">
                {shippingMethods.map((method) => {
                  const active = selectedShipping === method.id;
                  return (
                    <button
                      key={method.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setSelectedShipping(method.id)}
                      className={`flex h-auto w-full items-center justify-start gap-3 rounded-xl border p-4 text-left font-normal shadow-none transition-all ${
                        active
                          ? 'border-primary-600 bg-primary-50/50 ring-4 ring-primary-500/10'
                          : 'border-gray-200 bg-white hover:border-gray-300'
                      }`}
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                          active ? 'border-primary-600 bg-primary-600' : 'border-gray-300'
                        }`}
                      >
                        {active && <Check className="h-3 w-3 text-white" stroke={3} />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-gray-900">{method.name}</span>
                        {method.location && <span className="block text-sm text-gray-500">{method.location}</span>}
                      </span>
                      <span className="shrink-0 text-sm font-semibold text-gray-900">
                        {method.cost === 0 ? 'Free' : <PriceTag value={method.cost} currency={currency} size="sm" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </Panel>

          {/* Delivery information */}
          <Panel
            title="Delivery information"
            action={
              <Link to={shopPath('/checkout')} className={buttonClass('secondary', 'sm', 'rounded-full')}>
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </Link>
            }
          >
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[7rem_1fr]">
              {deliveryRows.map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="font-medium text-gray-900">{label}</dt>
                  <dd className="-mt-2 break-words text-gray-600 sm:mt-0">{value}</dd>
                </div>
              ))}
            </dl>
          </Panel>
        </div>

        {/* Order summary + pay */}
        <aside className="lg:sticky lg:top-28 lg:col-span-5">
          <Panel title="Order summary">
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between text-gray-600">
                <dt>Subtotal</dt>
                <dd><PriceTag value={subtotal} currency={currency} size="sm" /></dd>
              </div>
              <div className="flex justify-between text-gray-600">
                <dt>Delivery{selectedMethod ? ` (${selectedMethod.name})` : ''}</dt>
                <dd>
                  {selectedMethod ? (
                    selectedMethod.cost === 0 ? <span className="font-semibold text-emerald-600">Free</span> : <PriceTag value={shippingCost} currency={currency} size="sm" />
                  ) : (
                    <span className="text-gray-500">Select a method</span>
                  )}
                </dd>
              </div>
              <div className="flex items-baseline justify-between border-t border-gray-100 pt-3">
                <dt className="text-base font-semibold text-gray-900">Total</dt>
                <dd><PriceTag value={total} currency={currency} size="lg" /></dd>
              </div>
            </dl>

            <button
              onClick={initializePaystackPayment}
              disabled={!selectedShipping || processingPayment}
              className="mt-6 h-12 w-full gap-2 rounded-full bg-primary-700 px-6 py-0 text-base font-semibold text-white shadow-none hover:bg-primary-800 disabled:bg-gray-200 disabled:text-gray-500"
            >
              {processingPayment ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Redirecting to Paystack…
                </>
              ) : (
                <>
                  <Lock className="h-[18px] w-[18px]" />
                  Pay securely
                </>
              )}
            </button>
            <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs text-gray-500">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              You&apos;ll be redirected to Paystack to complete payment.
            </p>
          </Panel>
        </aside>
      </div>
    </ShopContainer>
  );
}

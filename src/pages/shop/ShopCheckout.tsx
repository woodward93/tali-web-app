import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useShop } from '../../hooks/useShop';
import { useCart } from '../../hooks/useCart';
import { ArrowLeft, ArrowRight, ShieldCheck, ShoppingCart, Trash2 } from '../../components/ui/icons';
import { buttonClass } from '../../components/ui';
import {
  CheckoutSteps,
  Panel,
  PriceTag,
  ProductImage,
  QuantityStepper,
  ShopContainer,
  useShopPath,
} from '../../components/shop/storefront';

interface CheckoutFormData {
  email: string;
  fullName: string;
  phoneNumber: string;
  state: string;
  address: string;
}

export function ShopCheckout() {
  const { shop } = useShop();
  const { cartItems, updateQuantity, removeFromCart, getCartTotal } = useCart();
  const navigate = useNavigate();
  const shopPath = useShopPath();
  // Prefill with details saved earlier this session (e.g. when coming back to edit them)
  const [formData, setFormData] = useState<CheckoutFormData>(() => {
    const empty = { email: '', fullName: '', phoneNumber: '', state: '', address: '' };
    try {
      const saved = sessionStorage.getItem('checkoutData');
      return saved ? { ...empty, ...JSON.parse(saved) } : empty;
    } catch {
      return empty;
    }
  });
  const [errors, setErrors] = useState<Partial<CheckoutFormData>>({});

  if (!shop) return null;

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

  const validateForm = (): boolean => {
    const newErrors: Partial<CheckoutFormData> = {};

    if (!formData.email.trim()) {
      newErrors.email = 'Email is required';
    } else if (!/\S+@\S+\.\S+/.test(formData.email)) {
      newErrors.email = 'Please enter a valid email address';
    }

    if (!formData.fullName.trim()) {
      newErrors.fullName = 'Full name is required';
    }

    if (!formData.phoneNumber.trim()) {
      newErrors.phoneNumber = 'Phone number is required';
    }

    if (!formData.state.trim()) {
      newErrors.state = 'State is required';
    }

    if (!formData.address.trim()) {
      newErrors.address = 'Address is required';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleInputChange = (field: keyof CheckoutFormData, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    // Clear error when user starts typing
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: undefined }));
    }
  };

  const handleContinue = (e: React.FormEvent) => {
    e.preventDefault();
    if (validateForm()) {
      // Store checkout data and navigate to shipping
      sessionStorage.setItem('checkoutData', JSON.stringify(formData));
      navigate('../shipping');
    }
  };

  const subtotal = getCartTotal();

  const field = (
    id: keyof CheckoutFormData,
    label: string,
    input: React.ReactNode,
    className?: string
  ) => (
    <div className={className}>
      <label htmlFor={id}>
        {label} <span className="text-red-500">*</span>
      </label>
      {input}
      {errors[id] && <p className="form-error">{errors[id]}</p>}
    </div>
  );
  const errorCls = (id: keyof CheckoutFormData) =>
    errors[id] ? 'border-red-300 focus:border-red-500 focus:ring-red-500/10' : '';

  return (
    <ShopContainer className="pt-6 sm:pt-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link to={shopPath('/cart')} className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-gray-900">
            <ArrowLeft className="h-4 w-4" />
            Back to cart
          </Link>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">Checkout</h1>
        </div>
        <CheckoutSteps current={1} />
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-12 lg:items-start">
        {/* Contact and delivery information */}
        <div className="lg:col-span-7">
          <Panel title="Contact & delivery information">
            <form id="checkout-form" onSubmit={handleContinue} noValidate className="grid gap-5 sm:grid-cols-2">
              {field('fullName', 'Full name', (
                <input
                  type="text"
                  id="fullName"
                  autoComplete="name"
                  value={formData.fullName}
                  onChange={(e) => handleInputChange('fullName', e.target.value)}
                  className={errorCls('fullName')}
                  placeholder="Enter your full name"
                />
              ), 'sm:col-span-2')}
              {field('email', 'Email address', (
                <input
                  type="email"
                  id="email"
                  autoComplete="email"
                  value={formData.email}
                  onChange={(e) => handleInputChange('email', e.target.value)}
                  className={errorCls('email')}
                  placeholder="you@example.com"
                />
              ))}
              {field('phoneNumber', 'Phone number', (
                <input
                  type="tel"
                  id="phoneNumber"
                  autoComplete="tel"
                  value={formData.phoneNumber}
                  onChange={(e) => handleInputChange('phoneNumber', e.target.value)}
                  className={errorCls('phoneNumber')}
                  placeholder="Enter your phone number"
                />
              ))}
              {field('state', 'State', (
                <input
                  type="text"
                  id="state"
                  autoComplete="address-level1"
                  value={formData.state}
                  onChange={(e) => handleInputChange('state', e.target.value)}
                  className={errorCls('state')}
                  placeholder="Enter your state"
                />
              ), 'sm:col-span-2')}
              {field('address', 'Delivery address', (
                <textarea
                  id="address"
                  rows={3}
                  autoComplete="street-address"
                  value={formData.address}
                  onChange={(e) => handleInputChange('address', e.target.value)}
                  className={errorCls('address')}
                  placeholder="House number, street, area, city"
                />
              ), 'sm:col-span-2')}
            </form>
          </Panel>
        </div>

        {/* Order summary */}
        <aside className="lg:sticky lg:top-28 lg:col-span-5">
          <Panel title="Order summary" action={<Link to={shopPath('/cart')} className="text-sm font-semibold text-primary-700 hover:text-primary-800">Edit cart</Link>}>
            <ul className="space-y-4">
              {cartItems.map((item) => (
                <li key={item.id} className="flex gap-3">
                  <ProductImage src={item.image} alt={item.name} className="h-16 w-16 shrink-0 rounded-xl" />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-2 text-sm font-medium text-gray-900">{item.name}</p>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.id)}
                        aria-label={`Remove ${item.name}`}
                        className="-mr-1 h-7 w-7 shrink-0 rounded-full p-0 text-gray-400 shadow-none hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-auto flex items-center justify-between gap-2 pt-1.5">
                      <QuantityStepper
                        size="sm"
                        value={item.quantity}
                        max={item.maxQuantity}
                        onChange={(q) => updateQuantity(item.id, q)}
                      />
                      <PriceTag value={item.price * item.quantity} currency={currency} size="sm" />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <dl className="mt-5 space-y-3 border-t border-gray-100 pt-5 text-sm">
              <div className="flex justify-between text-gray-600">
                <dt>Subtotal</dt>
                <dd><PriceTag value={subtotal} currency={currency} size="sm" /></dd>
              </div>
              <div className="flex justify-between text-gray-600">
                <dt>Delivery</dt>
                <dd className="text-gray-500">Calculated at next step</dd>
              </div>
              <div className="flex items-baseline justify-between border-t border-gray-100 pt-3">
                <dt className="text-base font-semibold text-gray-900">Total</dt>
                <dd><PriceTag value={subtotal} currency={currency} size="lg" /></dd>
              </div>
            </dl>
            <button
              type="submit"
              form="checkout-form"
              className="mt-6 h-12 w-full gap-2 rounded-full bg-primary-700 px-6 py-0 text-base font-semibold text-white shadow-none hover:bg-primary-800"
            >
              Continue to delivery
              <ArrowRight className="h-[18px] w-[18px]" />
            </button>
            <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-gray-500">
              <ShieldCheck className="h-4 w-4" />
              Secure checkout with Paystack
            </p>
          </Panel>
        </aside>
      </div>
    </ShopContainer>
  );
}

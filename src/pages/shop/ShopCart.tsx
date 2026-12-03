import { Link } from 'react-router-dom';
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

export function ShopCart() {
  const { shop } = useShop();
  const { cartItems, updateQuantity, removeFromCart, getCartTotal, getCartItemCount } = useCart();
  const shopPath = useShopPath();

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
          <p className="mt-2 text-gray-500">Looks like you haven&apos;t added anything yet.</p>
          <Link to={shopPath('/products')} className={buttonClass('primary', 'lg', 'mt-8 rounded-full bg-primary-700 px-8 hover:bg-primary-800')}>
            Start shopping
            <ArrowRight className="h-[18px] w-[18px]" />
          </Link>
        </div>
      </ShopContainer>
    );
  }

  const itemCount = getCartItemCount();

  return (
    <ShopContainer className="pt-6 sm:pt-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">
          Your cart <span className="text-lg font-medium text-gray-400">({itemCount})</span>
        </h1>
        <CheckoutSteps current={0} />
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-12 lg:items-start">
        {/* Items */}
        <section aria-label="Items in your cart" className="lg:col-span-8">
          <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-200">
            {cartItems.map((item) => (
              <li key={item.id} className="flex gap-4 p-4 sm:gap-5 sm:p-5">
                <Link to={shopPath(`/products/${item.id}`)} className="shrink-0">
                  <ProductImage src={item.image} alt={item.name} className="h-20 w-20 rounded-xl sm:h-28 sm:w-28" />
                </Link>
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        to={shopPath(`/products/${item.id}`)}
                        className="line-clamp-2 text-sm font-semibold text-gray-900 hover:text-primary-700 sm:text-base"
                      >
                        {item.name}
                      </Link>
                      <PriceTag value={item.price} currency={currency} size="sm" className="mt-1 font-medium text-gray-500" />
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.id)}
                      aria-label={`Remove ${item.name}`}
                      className="-mr-1 -mt-1 h-9 w-9 shrink-0 rounded-full p-0 text-gray-400 shadow-none hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-[18px] w-[18px]" />
                    </button>
                  </div>
                  <div className="mt-auto flex items-end justify-between gap-3 pt-3">
                    <QuantityStepper
                      size="sm"
                      value={item.quantity}
                      max={item.maxQuantity}
                      onChange={(q) => updateQuantity(item.id, q)}
                    />
                    <PriceTag value={item.price * item.quantity} currency={currency} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <Link
            to={shopPath('/products')}
            className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-primary-700 hover:text-primary-800"
          >
            <ArrowLeft className="h-4 w-4" />
            Continue shopping
          </Link>
        </section>

        {/* Summary */}
        <aside className="lg:sticky lg:top-28 lg:col-span-4">
          <Panel title="Order summary">
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between text-gray-600">
                <dt>Subtotal ({itemCount} item{itemCount === 1 ? '' : 's'})</dt>
                <dd><PriceTag value={getCartTotal()} currency={currency} size="sm" /></dd>
              </div>
              <div className="flex justify-between text-gray-600">
                <dt>Delivery</dt>
                <dd className="text-gray-500">Calculated at checkout</dd>
              </div>
              <div className="flex items-baseline justify-between border-t border-gray-100 pt-4">
                <dt className="text-base font-semibold text-gray-900">Total</dt>
                <dd><PriceTag value={getCartTotal()} currency={currency} size="lg" /></dd>
              </div>
            </dl>
            <Link
              to={shopPath('/checkout')}
              className={buttonClass('primary', 'lg', 'mt-6 w-full rounded-full bg-primary-700 hover:bg-primary-800')}
            >
              Proceed to checkout
              <ArrowRight className="h-[18px] w-[18px]" />
            </Link>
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

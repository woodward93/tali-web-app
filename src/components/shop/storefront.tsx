/**
 * Storefront UI kit – shared building blocks for the public online shop
 * (/shop/:domain). Presentation only: data loading stays in the pages.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import clsx from 'clsx';
import {
  Balloon,
  Check,
  Confetti,
  Discount,
  Gift,
  Heart,
  Minus,
  Package,
  Plus,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Star,
  Tag,
} from '../ui/icons';
import { formatCurrency } from '../../lib/format';
import type { ShopProduct } from '../../types/shop';

/** Build an absolute storefront path, e.g. shopPath('/cart') -> /shop/acme/cart */
export function useShopPath() {
  const { domain } = useParams<{ domain: string }>();
  return (path = '') => `/shop/${domain}${path}`;
}

/** Shared page container so every storefront page lines up with the header. */
export function ShopContainer({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={clsx('mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8', className)}>{children}</div>;
}

/* -------------------------------------------------------------------------- */
/* Price                                                                      */
/* -------------------------------------------------------------------------- */

/** Price with smaller decimals and currency code, e.g. 12,500.00 NGN */
export function PriceTag({
  value,
  currency,
  size = 'md',
  className,
}: {
  value: number;
  currency?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const [whole, decimals] = formatCurrency(value).split('.');
  const code = (currency || '').split(' - ')[0];
  const sizes = {
    sm: 'text-sm',
    md: 'text-base',
    lg: 'text-xl',
    xl: 'text-3xl sm:text-4xl',
  }[size];
  return (
    <span className={clsx('tabular whitespace-nowrap font-semibold text-gray-900', sizes, className)}>
      {whole}
      <span className="align-top text-[0.6em] leading-none">.{decimals}</span>
      {code && <span className="ml-1 text-[0.6em] font-medium text-gray-500">{code}</span>}
    </span>
  );
}

export function discountPercent(product: Pick<ShopProduct, 'price' | 'compare_at_price'>) {
  if (!product.compare_at_price || product.compare_at_price <= product.price) return 0;
  return Math.round(((product.compare_at_price - product.price) / product.compare_at_price) * 100);
}

/* -------------------------------------------------------------------------- */
/* Product image                                                              */
/* -------------------------------------------------------------------------- */

export function ProductImage({
  src,
  alt,
  className,
  imgClassName,
}: {
  src?: string | null;
  alt: string;
  className?: string;
  imgClassName?: string;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={clsx('relative overflow-hidden bg-gray-50', className)}>
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          onError={() => setFailed(true)}
          className={clsx('h-full w-full object-cover', imgClassName)}
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-gray-300">
          <Package className="h-8 w-8" />
          <span className="text-xs text-gray-400">No image</span>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Product card                                                               */
/* -------------------------------------------------------------------------- */

export function ProductCard({
  product,
  currency,
  onAddToCart,
  className,
}: {
  product: ShopProduct;
  currency?: string | null;
  onAddToCart?: (product: ShopProduct) => void;
  className?: string;
}) {
  const shopPath = useShopPath();
  const [added, setAdded] = useState(false);
  const qty = product.inventory_item?.quantity;
  const outOfStock = qty === 0;
  const lowStock = typeof qty === 'number' && qty > 0 && qty < 10;
  const off = discountPercent(product);
  const href = shopPath(`/products/${product.id}`);

  const handleAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onAddToCart?.(product);
    setAdded(true);
    setTimeout(() => setAdded(false), 1400);
  };

  return (
    <div className={clsx('group flex min-w-0 flex-col', className)}>
      <Link
        to={href}
        className="relative block overflow-hidden rounded-2xl bg-gray-50 ring-1 ring-inset ring-gray-100"
      >
        <ProductImage
          src={product.images?.[0]}
          alt={product.name}
          className="aspect-square"
          imgClassName="transition-transform duration-500 group-hover:scale-[1.04]"
        />
        <div className="absolute left-2.5 top-2.5 flex flex-col items-start gap-1.5 sm:left-3 sm:top-3">
          {off > 0 && (
            <span className="rounded-full bg-red-500 px-2 py-0.5 text-[11px] font-semibold text-white">
              -{off}%
            </span>
          )}
          {product.featured && (
            <span className="rounded-full bg-white/95 px-2 py-0.5 text-[11px] font-semibold text-primary-700 shadow-sm">
              Featured
            </span>
          )}
        </div>
        {outOfStock && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/60 backdrop-blur-[1px]">
            <span className="rounded-full bg-gray-900 px-3 py-1 text-xs font-semibold text-white">Out of stock</span>
          </div>
        )}
      </Link>

      <div className="mt-3 flex flex-1 flex-col">
        <div className="flex items-start justify-between gap-2">
          <Link
            to={href}
            className="line-clamp-2 text-sm font-semibold text-gray-900 hover:text-primary-700 sm:text-[15px]"
          >
            {product.name}
          </Link>
          <PriceTag value={product.price} currency={currency} className="hidden shrink-0 sm:inline" />
        </div>
        <PriceTag value={product.price} currency={currency} className="mt-1 sm:hidden" size="sm" />
        {product.compare_at_price && off > 0 && (
          <span className="tabular mt-0.5 text-xs text-gray-400 line-through sm:text-right">
            {formatCurrency(product.compare_at_price)}
          </span>
        )}
        {product.description && (
          <p className="mt-1 line-clamp-1 text-xs text-gray-500 sm:text-sm">{product.description}</p>
        )}
        {lowStock && <p className="mt-1 text-xs font-medium text-amber-600">Only {qty} left</p>}

        {onAddToCart && (
          <div className="mt-auto pt-3">
            <button
              type="button"
              onClick={handleAdd}
              disabled={outOfStock}
              className={clsx(
                'h-9 w-full gap-1.5 rounded-full border px-4 py-0 text-xs font-semibold shadow-none transition-all sm:w-auto sm:text-sm',
                added
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-gray-900 bg-white text-gray-900 hover:bg-primary-700 hover:border-primary-700 hover:text-white',
                'disabled:border-gray-200 disabled:bg-gray-50 disabled:text-gray-400'
              )}
            >
              {added ? <Check className="h-4 w-4" stroke={2.25} /> : <ShoppingCart className="h-4 w-4" />}
              {outOfStock ? 'Out of stock' : added ? 'Added' : 'Add to cart'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="aspect-square rounded-2xl bg-gray-100" />
      <div className="mt-3 h-4 w-3/4 rounded bg-gray-100" />
      <div className="mt-2 h-3 w-1/2 rounded bg-gray-100" />
      <div className="mt-4 h-9 w-28 rounded-full bg-gray-100" />
    </div>
  );
}

export function ProductGrid({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={clsx('grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4', className)}>
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Product rail – horizontal scroller with progress bar                        */
/* -------------------------------------------------------------------------- */

export function ProductRail({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState({ start: 0, width: 100 });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const width = el.scrollWidth > 0 ? (el.clientWidth / el.scrollWidth) * 100 : 100;
      const max = el.scrollWidth - el.clientWidth;
      const start = max > 0 ? (el.scrollLeft / max) * (100 - width) : 0;
      setProgress({ start, width });
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      el.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [children]);

  return (
    <div>
      <div
        ref={ref}
        className="scrollbar-none -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:gap-5 sm:px-6 lg:mx-0 lg:px-0"
      >
        {React.Children.map(children, (child) => (
          <div className="w-[46%] shrink-0 snap-start sm:w-[31%] lg:w-[calc(25%-15px)]">{child}</div>
        ))}
      </div>
      {progress.width < 100 && (
        <div className="relative mt-6 h-0.5 rounded-full bg-gray-200">
          <div
            className="absolute inset-y-0 rounded-full bg-gray-900 transition-[left] duration-150"
            style={{ left: `${progress.start}%`, width: `${progress.width}%` }}
          />
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Misc                                                                       */
/* -------------------------------------------------------------------------- */

export function SectionTitle({
  title,
  action,
  className,
}: {
  title: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={clsx('mb-5 flex items-end justify-between gap-4 sm:mb-7', className)}>
      <h2 className="text-xl font-bold tracking-tight text-gray-900 sm:text-2xl">{title}</h2>
      {action}
    </div>
  );
}

export function QuantityStepper({
  value,
  onChange,
  min = 1,
  max = 999,
  size = 'md',
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  size?: 'sm' | 'md';
}) {
  const btn = clsx(
    'rounded-full p-0 text-gray-700 shadow-none hover:bg-white hover:text-gray-900 disabled:opacity-40',
    size === 'sm' ? 'h-7 w-7' : 'h-10 w-10'
  );
  return (
    <div
      className={clsx(
        'inline-flex items-center rounded-full bg-gray-100',
        size === 'sm' ? 'gap-1 p-0.5' : 'gap-2 p-1'
      )}
    >
      <button type="button" className={btn} onClick={() => onChange(value - 1)} disabled={value <= min} aria-label="Decrease quantity">
        <Minus className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
      </button>
      <span className={clsx('tabular text-center font-semibold text-gray-900', size === 'sm' ? 'w-6 text-sm' : 'w-8 text-base')}>
        {value}
      </span>
      <button type="button" className={btn} onClick={() => onChange(value + 1)} disabled={value >= max} aria-label="Increase quantity">
        <Plus className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
      </button>
    </div>
  );
}

const STEPS = ['Cart', 'Details', 'Shipping', 'Payment'];

/** Progress indicator shared by cart → checkout → shipping. */
export function CheckoutSteps({ current }: { current: 0 | 1 | 2 | 3 }) {
  return (
    <ol className="flex items-center gap-2 text-xs font-medium sm:gap-3 sm:text-sm">
      {STEPS.map((label, i) => (
        <li key={label} className="flex items-center gap-2 sm:gap-3">
          {i > 0 && <span className={clsx('h-px w-4 sm:w-8', i <= current ? 'bg-primary-600' : 'bg-gray-200')} />}
          <span className={clsx('flex items-center gap-1.5', i <= current ? 'text-gray-900' : 'text-gray-400')}>
            <span
              className={clsx(
                'flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold sm:h-6 sm:w-6 sm:text-[11px]',
                i < current && 'bg-primary-600 text-white',
                i === current && 'bg-primary-50 text-primary-700 ring-1 ring-inset ring-primary-200',
                i > current && 'bg-gray-100 text-gray-500'
              )}
            >
              {i < current ? <Check className="h-3 w-3" stroke={3} /> : i + 1}
            </span>
            <span className={clsx(i !== current && 'hidden sm:inline')}>{label}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** White card used for checkout panels. */
export function Panel({
  title,
  action,
  children,
  className,
}: {
  title?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={clsx('rounded-2xl border border-gray-200 bg-white p-5 sm:p-6', className)}>
      {(title || action) && (
        <div className="mb-5 flex items-center justify-between gap-4">
          {title && <h2 className="text-base font-semibold text-gray-900">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Hero art                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Generic shopper photo used as the storefront hero image for every shop.
 * Source: Pexels (free to use under the Pexels License)
 * https://www.pexels.com/photo/smiling-woman-with-bags-16385783/
 */
export function HeroImage({ className }: { className?: string }) {
  return (
    <div className={clsx('relative', className)}>
      <div className="overflow-hidden rounded-[2rem] bg-white p-2 shadow-xl shadow-primary-900/10 ring-1 ring-primary-100">
        <img
          src="/images/shop-hero.webp"
          alt="Smiling shopper holding shopping bags"
          width={720}
          height={900}
          className="aspect-[4/5] w-full rounded-[1.6rem] object-cover"
        />
      </div>
    </div>
  );
}

/** Soft, floating shopping icons scattered behind the hero content. */
export function HeroDecor() {
  const items = [
    { Icon: ShoppingCart, cls: 'hidden sm:block left-[4%] top-[10%] h-10 w-10 rotate-[-12deg] text-primary-300', delay: '0s' },
    { Icon: ShoppingBag, cls: 'hidden sm:block left-[42%] top-[6%] h-9 w-9 rotate-[10deg] text-primary-200', delay: '1.2s' },
    { Icon: Balloon, cls: 'right-[6%] top-[8%] h-12 w-12 rotate-[8deg] text-rose-300', delay: '0.6s' },
    { Icon: Balloon, cls: 'hidden sm:block right-[2%] top-[30%] h-8 w-8 rotate-[-6deg] text-amber-300', delay: '2s' },
    { Icon: Gift, cls: 'hidden sm:block left-[46%] bottom-[10%] h-9 w-9 rotate-[-8deg] text-emerald-300', delay: '1.6s' },
    { Icon: Tag, cls: 'left-[2%] bottom-[14%] h-9 w-9 rotate-[20deg] text-amber-300', delay: '0.9s' },
    { Icon: Discount, cls: 'hidden sm:block left-[30%] bottom-[4%] h-7 w-7 text-rose-300', delay: '2.4s' },
    { Icon: Sparkles, cls: 'hidden sm:block left-[36%] top-[22%] h-6 w-6 text-amber-400', delay: '0.3s' },
    { Icon: Star, cls: 'hidden sm:block right-[40%] top-[14%] h-5 w-5 text-primary-300', delay: '1.8s' },
    { Icon: Heart, cls: 'hidden sm:block right-[44%] bottom-[18%] h-6 w-6 text-rose-300', delay: '2.8s' },
    { Icon: Confetti, cls: 'right-[8%] bottom-[8%] h-9 w-9 rotate-[12deg] text-primary-300', delay: '1s' },
  ];
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {items.map(({ Icon, cls, delay }, i) => (
        <Icon
          key={i}
          className={clsx('absolute opacity-70 motion-safe:animate-float', cls)}
          style={{ animationDelay: delay }}
          stroke={1.5}
        />
      ))}
    </div>
  );
}

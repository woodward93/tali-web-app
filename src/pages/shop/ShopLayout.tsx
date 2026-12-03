import React from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import { ShoppingCart, Menu, X, Search, ShieldCheck, Store, ArrowRight } from '../../components/ui/icons';
import { Logo, Spinner, buttonClass } from '../../components/ui';
import { ShopContainer } from '../../components/shop/storefront';
import { useShop } from '../../hooks/useShop';
import { useCart } from '../../hooks/useCart';

function ShopBrand({ name, logoUrl, to }: { name: string; logoUrl: string | null; to: string }) {
  return (
    <Link to={to} className="flex min-w-0 items-center gap-2.5" aria-label={`${name} home`}>
      {logoUrl ? (
        <img src={logoUrl} alt="" className="h-9 w-9 shrink-0 rounded-xl object-cover ring-1 ring-gray-200" />
      ) : (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-600 text-base font-bold text-white">
          {name.charAt(0).toUpperCase()}
        </span>
      )}
      <span className="truncate text-lg font-bold tracking-tight text-gray-900 sm:text-xl">{name}</span>
    </Link>
  );
}

export function ShopLayout() {
  const { shop, loading, error } = useShop();
  const { getCartItemCount } = useCart();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const { domain } = useParams<{ domain: string }>();
  const [searchParams] = useSearchParams();
  const [searchQuery, setSearchQuery] = React.useState(searchParams.get('search') || '');
  const navigate = useNavigate();
  const location = useLocation();
  const base = `/shop/${domain}`;
  const cartCount = getCartItemCount();

  React.useEffect(() => {
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  React.useEffect(() => {
    setSearchQuery(searchParams.get('search') || '');
  }, [searchParams]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white">
        <Spinner className="h-7 w-7" />
      </div>
    );
  }

  if (error || !shop) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-white px-6 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gray-50 text-gray-400">
          <Store className="h-7 w-7" />
        </span>
        <h1 className="mt-5 text-xl font-semibold text-gray-900">Shop not found</h1>
        <p className="mt-1 max-w-sm text-sm text-gray-500">
          The shop you&apos;re looking for doesn&apos;t exist or is no longer available.
        </p>
        <a href="https://tali.ng" className="mt-8 text-gray-400 hover:text-gray-600">
          <Logo size="sm" className="!text-gray-400" />
        </a>
      </div>
    );
  }

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `${base}/products?search=${encodeURIComponent(q)}` : `${base}/products`);
  };

  const navItems = [
    { label: 'Home', to: base, end: true },
    { label: 'All products', to: `${base}/products`, end: true },
  ];

  // A render function (not a component) so the input keeps focus while typing
  const renderSearch = (className: string) => (
    <form onSubmit={handleSearch} className={className} role="search">
      <div className="relative">
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search products"
          aria-label="Search products"
          className="h-11 rounded-full border-transparent bg-gray-100 pl-5 pr-12 hover:border-transparent focus:border-primary-500 focus:bg-white"
        />
        <button
          type="submit"
          aria-label="Search"
          className="absolute right-1 top-1 h-9 w-9 rounded-full bg-transparent p-0 text-gray-500 shadow-none hover:bg-white hover:text-gray-900"
        >
          <Search className="h-5 w-5" />
        </button>
      </div>
    </form>
  );

  return (
    <div className="flex min-h-screen flex-col bg-white">
      {/* Announcement bar */}
      <div className="bg-primary-700 text-white">
        <ShopContainer className="flex h-9 items-center justify-center gap-2 text-xs font-medium sm:justify-between">
          <span className="hidden items-center gap-1.5 sm:inline-flex">
            <ShieldCheck className="h-4 w-4 text-primary-200" />
            Secure checkout with Paystack
          </span>
          <Link to={`${base}/products`} className="inline-flex items-center gap-1.5 hover:underline">
            Shop all products from {shop.name}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <span className="hidden sm:inline">Fast, reliable delivery</span>
        </ShopContainer>
      </div>

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-gray-100 bg-white/90 backdrop-blur-md">
        <ShopContainer>
          <div className="flex h-16 items-center gap-3 sm:h-[72px] lg:gap-8">
            <button
              type="button"
              className="-ml-2 h-10 w-10 rounded-xl p-0 text-gray-700 shadow-none hover:bg-gray-100 lg:hidden"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="h-6 w-6" />
            </button>

            <ShopBrand name={shop.name} logoUrl={shop.business.logo_url} to={base} />

            <nav className="hidden items-center gap-1 lg:flex" aria-label="Shop">
              {navItems.map((item) => (
                <NavLink
                  key={item.label}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    clsx(
                      'rounded-full px-4 py-2 text-[15px] font-medium',
                      isActive ? 'bg-primary-50 text-primary-700' : 'text-gray-700 hover:bg-gray-50 hover:text-gray-900'
                    )
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>

            {renderSearch('ml-auto hidden w-full max-w-sm md:block')}

            <Link
              to={`${base}/cart`}
              className="relative ml-auto flex items-center gap-3 rounded-full px-2 py-2 text-[15px] font-medium text-gray-800 hover:bg-gray-50 md:ml-0 md:px-3"
              aria-label={`Cart, ${cartCount} item${cartCount === 1 ? '' : 's'}`}
            >
              <span className="relative">
                <ShoppingCart className="h-6 w-6" />
                {cartCount > 0 && (
                  <span className="absolute -right-2 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary-600 px-1 text-[10px] font-bold text-white ring-2 ring-white">
                    {cartCount > 99 ? '99+' : cartCount}
                  </span>
                )}
              </span>
              <span className="hidden sm:inline">Cart</span>
            </Link>
          </div>
          {renderSearch('pb-3 md:hidden')}
        </ShopContainer>
      </header>

      {/* Mobile menu */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-gray-950/40" onClick={() => setMobileMenuOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[85%] max-w-xs animate-slide-up flex-col bg-white px-5 py-5 shadow-popover sm:animate-none">
            <div className="flex items-center justify-between gap-3">
              <ShopBrand name={shop.name} logoUrl={shop.business.logo_url} to={base} />
              <button
                type="button"
                className="h-10 w-10 rounded-xl p-0 text-gray-700 shadow-none hover:bg-gray-100"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
              >
                <X className="h-6 w-6" />
              </button>
            </div>
            <nav className="mt-8 space-y-1" aria-label="Shop">
              {[...navItems, { label: `Cart${cartCount ? ` (${cartCount})` : ''}`, to: `${base}/cart`, end: true }].map((item) => (
                <NavLink
                  key={item.label}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    clsx(
                      'block rounded-xl px-4 py-3 text-base font-semibold',
                      isActive ? 'bg-primary-50 text-primary-700' : 'text-gray-900 hover:bg-gray-50'
                    )
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
            <div className="mt-auto rounded-2xl bg-gray-50 p-4 text-sm text-gray-600">
              <p className="flex items-center gap-2 font-medium text-gray-900">
                <ShieldCheck className="h-4 w-4 text-primary-600" />
                Secure checkout
              </p>
              <p className="mt-1">Payments are processed safely by Paystack.</p>
            </div>
          </div>
        </div>
      )}

      {/* Main content */}
      <main className="flex-1">
        <Outlet />
      </main>

      {/* Footer */}
      <footer className="mt-16 border-t border-gray-100 bg-gray-50/70">
        <ShopContainer className="flex flex-col gap-8 py-10 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-sm">
            <ShopBrand name={shop.name} logoUrl={shop.business.logo_url} to={base} />
            {shop.description && <p className="mt-3 text-sm leading-relaxed text-gray-500">{shop.description}</p>}
          </div>
          <div className="flex gap-12 text-sm">
            <div>
              <p className="font-semibold text-gray-900">Shop</p>
              <ul className="mt-3 space-y-2 text-gray-500">
                <li><Link to={base} className="hover:text-gray-900">Home</Link></li>
                <li><Link to={`${base}/products`} className="hover:text-gray-900">All products</Link></li>
                <li><Link to={`${base}/cart`} className="hover:text-gray-900">Cart</Link></li>
              </ul>
            </div>
            <div>
              <p className="font-semibold text-gray-900">Help</p>
              <ul className="mt-3 space-y-2 text-gray-500">
                <li><Link to={`${base}/checkout`} className="hover:text-gray-900">Checkout</Link></li>
                <li className="flex items-center gap-1.5"><ShieldCheck className="h-4 w-4" /> Paystack secured</li>
              </ul>
            </div>
          </div>
        </ShopContainer>
        <div className="border-t border-gray-100">
          <ShopContainer className="flex flex-col items-center justify-between gap-3 py-5 text-xs text-gray-500 sm:flex-row">
            <p>&copy; {new Date().getFullYear()} {shop.name}. All rights reserved.</p>
            <a
              href="https://tali.ng"
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClass('ghost', 'sm', 'gap-1.5 text-gray-500')}
            >
              Powered by <Logo size="sm" className="[&_svg]:h-4 [&_svg]:w-4 [&_span]:text-sm" />
            </a>
          </ShopContainer>
        </div>
      </footer>
    </div>
  );
}

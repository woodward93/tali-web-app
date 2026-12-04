import React from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowRight, CreditCard, Package, ShieldCheck, Truck } from '../../components/ui/icons';
import { buttonClass } from '../../components/ui';
import {
  ProductCard,
  HeroDecor,
  HeroIllustration,
  ProductCardSkeleton,
  ProductGrid,
  ProductImage,
  ProductRail,
  SectionTitle,
  ShopContainer,
  useShopPath,
} from '../../components/shop/storefront';
import { useShop } from '../../hooks/useShop';
import { useCart } from '../../hooks/useCart';
import { supabase } from '../../lib/supabase';
import type { ShopProduct } from '../../types/shop';

interface CategoryTile {
  name: string;
  count: number;
  image?: string;
}

export function ShopHome() {
  const { shop } = useShop();
  const { addToCart } = useCart();
  const shopPath = useShopPath();
  const [featuredProducts, setFeaturedProducts] = React.useState<ShopProduct[]>([]);
  const [otherProducts, setOtherProducts] = React.useState<ShopProduct[]>([]);
  const [categories, setCategories] = React.useState<CategoryTile[]>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    if (shop) {
      loadProducts();
      loadCategories();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shop]);

  const loadProducts = async () => {
    try {
      // Load featured products
      const { data: featured, error: featuredError } = await supabase
        .from('shop_products')
        .select('*')
        .eq('shop_id', shop!.id)
        .eq('active', true)
        .eq('featured', true)
        .order('created_at', { ascending: false })
        .limit(8);

      if (featuredError) throw featuredError;

      // Load other products (non-featured)
      const { data: others, error: othersError } = await supabase
        .from('shop_products')
        .select('*')
        .eq('shop_id', shop!.id)
        .eq('active', true)
        .eq('featured', false)
        .order('created_at', { ascending: false })
        .limit(10);

      if (othersError) throw othersError;

      setFeaturedProducts(featured || []);
      setOtherProducts(others || []);
    } catch (err) {
      console.error('Error loading products:', err);
    } finally {
      setLoading(false);
    }
  };

  // Same category lookup the products page uses, plus an image per category
  const loadCategories = async () => {
    try {
      const { data, error } = await supabase
        .from('shop_products')
        .select(`
          images,
          inventory_item:inventory_items(category:categories(name))
        `)
        .eq('shop_id', shop!.id)
        .eq('active', true);

      if (error) throw error;

      const map = new Map<string, CategoryTile>();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (data || []).forEach((product: any) => {
        const name = product.inventory_item?.category?.name;
        if (!name) return;
        const tile: CategoryTile = map.get(name) || { name, count: 0 };
        tile.count += 1;
        if (!tile.image && product.images?.[0]) tile.image = product.images[0];
        map.set(name, tile);
      });
      setCategories(Array.from(map.values()).sort((a, b) => b.count - a.count).slice(0, 6));
    } catch (err) {
      console.error('Error loading categories:', err);
    }
  };

  const handleAddToCart = (product: ShopProduct) => {
    addToCart(
      {
        id: product.id,
        name: product.name,
        price: product.price,
        maxQuantity: product.inventory_item?.quantity || 999,
        images: product.images,
      },
      1
    );
    toast.success(`${product.name} added to cart`);
  };

  if (!shop) return null;

  const currency = shop.business.preferred_currency;
  const hasProducts = featuredProducts.length > 0 || otherProducts.length > 0;
  const gridProducts = featuredProducts.length > 0 ? featuredProducts : otherProducts.slice(0, 8);
  const railProducts = featuredProducts.length > 0 ? otherProducts : otherProducts.slice(8);

  return (
    <div className="pb-4">
      {/* Hero */}
      <ShopContainer className="pt-4 sm:pt-6">
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary-50 via-primary-50 to-primary-100/70">
          <HeroDecor />
          <div className="relative grid items-center gap-8 px-6 py-12 sm:px-10 sm:py-16 md:grid-cols-2 lg:px-16 lg:py-20">
            <div>
              <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight text-primary-900 sm:text-5xl lg:text-6xl">
                {shop.name}
              </h1>
              {shop.description && (
                <p className="mt-4 max-w-lg text-base leading-relaxed text-gray-600 sm:text-lg">{shop.description}</p>
              )}
              <div className="mt-8 flex flex-wrap gap-3">
                <Link to={shopPath('/products')} className={buttonClass('primary', 'lg', 'rounded-full bg-primary-700 px-7 hover:bg-primary-800')}>
                  Shop now
                  <ArrowRight className="h-[18px] w-[18px]" />
                </Link>
                {featuredProducts.length > 0 && (
                  <a href="#featured" className={buttonClass('secondary', 'lg', 'rounded-full px-7')}>
                    See featured
                  </a>
                )}
              </div>
            </div>
            <HeroIllustration className="mx-auto w-full max-w-[220px] drop-shadow-sm sm:max-w-xs md:max-w-md" />
          </div>
        </section>
      </ShopContainer>

      {/* Value props */}
      <ShopContainer className="mt-6">
        <ul className="grid gap-3 sm:grid-cols-3">
          {[
            { icon: ShieldCheck, title: 'Secure payments', text: 'Checkout safely with Paystack' },
            { icon: Truck, title: 'Delivery options', text: 'Choose how you receive your order' },
            { icon: CreditCard, title: 'Easy checkout', text: 'A quick, guided checkout' },
          ].map((v) => (
            <li key={v.title} className="flex items-center gap-3 rounded-2xl border border-gray-100 p-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
                <v.icon className="h-5 w-5" />
              </span>
              <span>
                <span className="block text-sm font-semibold text-gray-900">{v.title}</span>
                <span className="block text-xs text-gray-500">{v.text}</span>
              </span>
            </li>
          ))}
        </ul>
      </ShopContainer>

      {/* Popular categories */}
      {categories.length > 0 && (
        <ShopContainer className="mt-14">
          <SectionTitle title="Popular categories" />
          <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-3">
            {categories.map((c) => (
              <Link
                key={c.name}
                to={shopPath(`/products?category=${encodeURIComponent(c.name)}`)}
                className="group flex items-center gap-4 rounded-2xl bg-gray-50 p-3 pr-5 transition-colors hover:bg-primary-50"
              >
                <ProductImage src={c.image} alt="" className="h-16 w-16 shrink-0 rounded-xl bg-white" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-gray-900">{c.name}</span>
                  <span className="block text-xs text-gray-500">
                    {c.count} item{c.count === 1 ? '' : 's'} available
                  </span>
                </span>
                <ArrowRight className="h-5 w-5 shrink-0 text-gray-300 transition-transform group-hover:translate-x-0.5 group-hover:text-primary-600" />
              </Link>
            ))}
          </div>
        </ShopContainer>
      )}

      {/* Featured / main grid */}
      <ShopContainer className="mt-14">
        <div id="featured" className="scroll-mt-28" />
        <SectionTitle
          title={featuredProducts.length > 0 ? 'Featured for you' : 'Products for you'}
          action={
            hasProducts && (
              <Link to={shopPath('/products')} className="inline-flex items-center gap-1 text-sm font-semibold text-primary-700 hover:text-primary-800">
                View all <ArrowRight className="h-4 w-4" />
              </Link>
            )
          }
        />
        {loading ? (
          <ProductGrid>
            {[...Array(4)].map((_, i) => (
              <ProductCardSkeleton key={i} />
            ))}
          </ProductGrid>
        ) : !hasProducts ? (
          <div className="flex flex-col items-center rounded-3xl bg-gray-50 px-6 py-16 text-center">
            <Package className="h-10 w-10 text-gray-300" />
            <p className="mt-3 font-semibold text-gray-900">No products yet</p>
            <p className="mt-1 text-sm text-gray-500">Check back soon — new items are on the way.</p>
          </div>
        ) : (
          <ProductGrid>
            {gridProducts.map((product) => (
              <ProductCard key={product.id} product={product} currency={currency} onAddToCart={handleAddToCart} />
            ))}
          </ProductGrid>
        )}
      </ShopContainer>

      {/* More products rail */}
      {!loading && railProducts.length > 0 && (
        <ShopContainer className="mt-16">
          <SectionTitle title="More to explore" />
          <ProductRail>
            {railProducts.map((product) => (
              <ProductCard key={product.id} product={product} currency={currency} onAddToCart={handleAddToCart} />
            ))}
          </ProductRail>
        </ShopContainer>
      )}

      {hasProducts && (
        <ShopContainer className="mt-14 text-center">
          <Link to={shopPath('/products')} className={buttonClass('secondary', 'lg', 'rounded-full px-8')}>
            Browse all products
            <ArrowRight className="h-[18px] w-[18px]" />
          </Link>
        </ShopContainer>
      )}
    </div>
  );
}

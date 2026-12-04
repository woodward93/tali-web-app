import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useShop } from '../../hooks/useShop';
import { useCart } from '../../hooks/useCart';
import { supabase } from '../../lib/supabase';
import { Check, ChevronDown, Search } from '../../components/ui/icons';
import { DropdownMenu, buttonClass } from '../../components/ui';
import {
  ProductCard,
  ProductCardSkeleton,
  ProductGrid,
  ShopContainer,
  useShopPath,
} from '../../components/shop/storefront';
import { toast } from 'sonner';
import type { ShopProduct } from '../../types/shop';

interface Category {
  id: string;
  name: string;
  count: number;
}

export function ShopProducts() {
  const { shop } = useShop();
  const { addToCart } = useCart();
  const shopPath = useShopPath();
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = React.useState<ShopProduct[]>([]);
  const [categories, setCategories] = React.useState<Category[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [selectedCategory, setSelectedCategory] = React.useState<string>(searchParams.get('category') || 'all');
  const [sortBy, setSortBy] = React.useState<string>('newest');

  const searchQuery = searchParams.get('search') || '';

  const chooseCategory = (name: string) => {
    setSelectedCategory(name);
    const next = new URLSearchParams(searchParams);
    if (name === 'all') next.delete('category');
    else next.set('category', name);
    setSearchParams(next, { replace: true });
  };

  React.useEffect(() => {
    if (shop) {
      loadProducts();
      loadCategories();
    }
  }, [shop, selectedCategory, sortBy, searchQuery]);

  const loadProducts = async () => {
    try {
      let query = supabase
        .from('shop_products')
        .select(`
          *,
          inventory_item:inventory_items(quantity, category:categories(name))
        `)
        .eq('shop_id', shop.id)
        .eq('active', true);

      // Apply category filter
      if (selectedCategory !== 'all') {
        query = query.eq('inventory_item.category.name', selectedCategory);
      }

      // Apply search filter
      if (searchQuery) {
        query = query.or(`name.ilike.%${searchQuery}%,description.ilike.%${searchQuery}%`);
      }

      // Apply sorting
      switch (sortBy) {
        case 'price-low':
          query = query.order('price', { ascending: true });
          break;
        case 'price-high':
          query = query.order('price', { ascending: false });
          break;
        case 'oldest':
          query = query.order('created_at', { ascending: true });
          break;
        default: // newest
          query = query.order('created_at', { ascending: false });
          break;
      }

      const { data, error } = await query;

      if (error) throw error;
      setProducts(data || []);
    } catch (err) {
      console.error('Error loading products:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadCategories = async () => {
    try {
      const { data, error } = await supabase
        .from('shop_products')
        .select(`
          inventory_item:inventory_items(category:categories(name))
        `)
        .eq('shop_id', shop.id)
        .eq('active', true);

      if (error) throw error;

      // Count products by category
      const categoryCount = new Map<string, number>();
      data?.forEach(product => {
        const categoryName = product.inventory_item?.category?.name;
        if (categoryName) {
          categoryCount.set(categoryName, (categoryCount.get(categoryName) || 0) + 1);
        }
      });

      const categoriesArray = Array.from(categoryCount.entries()).map(([name, count]) => ({
        id: name,
        name,
        count
      }));

      setCategories(categoriesArray);
    } catch (err) {
      console.error('Error loading categories:', err);
    }
  };

  const handleAddToCart = (product: ShopProduct) => {
    const maxQuantity = product.inventory_item?.quantity || 999;
    if (maxQuantity <= 0) {
      toast.error('This product is out of stock');
      return;
    }

    addToCart({
      id: product.id,
      name: product.name,
      price: product.price,
      maxQuantity,
      images: product.images
    }, 1);

    toast.success(`${product.name} added to cart`);
  };

  if (!shop) return null;

  // The category is also applied here so only matching products are shown
  const filteredProducts = selectedCategory === 'all'
    ? products
    : products.filter(p => p.inventory_item?.category?.name === selectedCategory);
  const totalCount = categories.reduce((sum, c) => sum + c.count, 0);
  const sortLabel: Record<string, string> = {
    newest: 'Newest',
    oldest: 'Oldest',
    'price-low': 'Price: low to high',
    'price-high': 'Price: high to low',
  };

  const chip = (active: boolean) =>
    `h-10 shrink-0 rounded-full px-4 py-0 text-sm font-medium shadow-none transition-colors ${
      active ? 'bg-gray-900 text-white hover:bg-gray-800' : 'bg-gray-100 text-gray-800 hover:bg-gray-200'
    }`;

  return (
    <ShopContainer className="pt-6 sm:pt-10">
      {/* Breadcrumb */}
      <nav className="mb-4 flex items-center gap-2 text-sm text-gray-500" aria-label="Breadcrumb">
        <Link to={shopPath()} className="hover:text-gray-900">Home</Link>
        <span>/</span>
        <span className="font-medium text-gray-900">{searchQuery ? 'Search' : 'All products'}</span>
      </nav>

      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">
          {searchQuery ? <>Results for &ldquo;{searchQuery}&rdquo;</> : selectedCategory !== 'all' ? selectedCategory : 'All products'}
        </h1>
        {!loading && (
          <p className="text-sm text-gray-500">
            {filteredProducts.length} product{filteredProducts.length === 1 ? '' : 's'}
          </p>
        )}
      </div>

      {/* Filter chips + sort */}
      <div className="mt-6 flex items-center gap-3 border-b border-gray-100 pb-6">
        <div className="scrollbar-none flex min-w-0 flex-1 gap-2 overflow-x-auto">
          <button type="button" onClick={() => chooseCategory('all')} className={chip(selectedCategory === 'all')}>
            All{totalCount ? ` (${totalCount})` : ''}
          </button>
          {categories.map(category => (
            <button
              key={category.id}
              type="button"
              onClick={() => chooseCategory(category.name)}
              className={chip(selectedCategory === category.name)}
            >
              {category.name} ({category.count})
            </button>
          ))}
        </div>
        <DropdownMenu
          trigger={
            <button
              type="button"
              className="h-10 shrink-0 gap-2 rounded-full border border-gray-300 bg-white px-4 py-0 text-sm font-medium text-gray-800 shadow-none hover:bg-gray-50"
            >
              <span className="hidden sm:inline">Sort:</span> {sortLabel[sortBy]}
              <ChevronDown className="h-4 w-4" />
            </button>
          }
          items={Object.entries(sortLabel).map(([value, label]) => ({
            label,
            icon: sortBy === value ? Check : undefined,
            onClick: () => setSortBy(value),
          }))}
        />
      </div>

      {/* Products */}
      <div className="mt-8">
        {loading ? (
          <ProductGrid>
            {[...Array(8)].map((_, index) => <ProductCardSkeleton key={index} />)}
          </ProductGrid>
        ) : filteredProducts.length === 0 ? (
          <div className="flex flex-col items-center rounded-3xl bg-gray-50 px-6 py-16 text-center">
            <Search className="h-10 w-10 text-gray-300" />
            <p className="mt-3 font-semibold text-gray-900">
              {searchQuery ? 'No products match your search' : 'No products available'}
            </p>
            <p className="mt-1 text-sm text-gray-500">
              {searchQuery || selectedCategory !== 'all' ? 'Try another search term or category.' : 'Check back soon.'}
            </p>
            {(searchQuery || selectedCategory !== 'all') && (
              <Link to={shopPath('/products')} onClick={() => setSelectedCategory('all')} className={buttonClass('secondary', 'md', 'mt-6 rounded-full')}>
                Clear filters
              </Link>
            )}
          </div>
        ) : (
          <ProductGrid>
            {filteredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                currency={shop.business.preferred_currency}
                onAddToCart={handleAddToCart}
              />
            ))}
          </ProductGrid>
        )}
      </div>
    </ShopContainer>
  );
}

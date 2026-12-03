import React from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { flushSync } from 'react-dom';
import { useShop } from '../../hooks/useShop';
import { useCart } from '../../hooks/useCart';
import { formatCurrency } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { ShoppingCart, ArrowLeft, ArrowRight, CheckCircle, Package, ShieldCheck, Truck } from '../../components/ui/icons';
import { Badge, buttonClass } from '../../components/ui';
import {
  PriceTag,
  ProductCard,
  ProductImage,
  ProductRail,
  QuantityStepper,
  SectionTitle,
  ShopContainer,
  discountPercent,
  useShopPath,
} from '../../components/shop/storefront';
import { toast } from 'sonner';
import type { ShopProduct } from '../../types/shop';

export function ShopProduct() {
  const { shop } = useShop();
  const { addToCart } = useCart();
  const navigate = useNavigate();
  const shopPath = useShopPath();
  const { productId } = useParams<{ productId: string }>();
  const [product, setProduct] = React.useState<ShopProduct | null>(null);
  const [relatedProducts, setRelatedProducts] = React.useState<ShopProduct[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [quantity, setQuantity] = React.useState(1);
  const [selectedImage, setSelectedImage] = React.useState(0);

  React.useEffect(() => {
    if (shop && productId) {
      loadProduct();
    }
  }, [shop, productId]);

  React.useEffect(() => {
    if (product) {
      loadRelatedProducts();
    }
  }, [product]);

  const loadProduct = async () => {
    try {
      const { data, error } = await supabase
        .from('shop_products')
        .select(`
          *,
          inventory_item:inventory_items(quantity, category:categories(name))
        `)
        .eq('shop_id', shop.id)
        .eq('id', productId)
        .eq('active', true)
        .single();

      if (error) throw error;
      setProduct(data);
    } catch (err) {
      console.error('Error loading product:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadRelatedProducts = async () => {
    if (!product?.inventory_item?.category?.name) return;

    try {
      const { data, error } = await supabase
        .from('shop_products')
        .select(`
          *,
          inventory_item:inventory_items(category:categories(name))
        `)
        .eq('shop_id', shop.id)
        .eq('active', true)
        .eq('inventory_item.category.name', product.inventory_item.category.name)
        .neq('id', product.id)
        .limit(4);

      if (error) throw error;
      setRelatedProducts(data || []);
    } catch (err) {
      console.error('Error loading related products:', err);
    }
  };

  const handleAddToCart = (): boolean => {
    if (!product) return false;

    const maxQuantity = product.inventory_item?.quantity || 999;
    if (maxQuantity <= 0) {
      toast.error('This product is out of stock');
      return false;
    }

    if (quantity > maxQuantity) {
      toast.error(`Only ${maxQuantity} items available`);
      return false;
    }

    addToCart({
      id: product.id,
      name: product.name,
      price: product.price,
      maxQuantity,
      images: product.images
    }, quantity);

    toast.success(`Added ${quantity} item(s) to cart`);
    return true;
  };

  const handleBuyNow = () => {
    // Commit the cart update (and its save to storage) before leaving this page,
    // otherwise unmounting would drop it.
    let added = false;
    flushSync(() => {
      added = handleAddToCart();
    });
    if (added) navigate(shopPath('/checkout'));
  };

  const handleAddRelated = (related: ShopProduct) => {
    addToCart({
      id: related.id,
      name: related.name,
      price: related.price,
      maxQuantity: related.inventory_item?.quantity || 999,
      images: related.images
    }, 1);
    toast.success(`${related.name} added to cart`);
  };

  const adjustQuantity = (delta: number) => {
    const maxQuantity = product?.inventory_item?.quantity || 999;
    const newQuantity = Math.max(1, Math.min(quantity + delta, maxQuantity));
    setQuantity(newQuantity);
  };

  if (!shop) return null;

  if (loading) {
    return (
      <ShopContainer className="pt-6 sm:pt-10">
        <div className="h-4 w-56 animate-pulse rounded bg-gray-100" />
        <div className="mt-6 grid gap-8 lg:grid-cols-2 lg:gap-14">
          <div className="aspect-square animate-pulse rounded-3xl bg-gray-100" />
          <div className="space-y-4">
            <div className="h-9 w-3/4 animate-pulse rounded bg-gray-100" />
            <div className="h-4 w-full animate-pulse rounded bg-gray-100" />
            <div className="h-4 w-2/3 animate-pulse rounded bg-gray-100" />
            <div className="mt-8 h-10 w-1/3 animate-pulse rounded bg-gray-100" />
            <div className="mt-8 h-14 w-full animate-pulse rounded-full bg-gray-100" />
          </div>
        </div>
      </ShopContainer>
    );
  }

  if (!product) {
    return (
      <ShopContainer className="py-20">
        <div className="flex flex-col items-center text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gray-50 text-gray-400">
            <Package className="h-7 w-7" />
          </span>
          <h1 className="mt-5 text-xl font-semibold text-gray-900">Product not found</h1>
          <p className="mt-1 text-sm text-gray-500">The product you&apos;re looking for doesn&apos;t exist or is no longer available.</p>
          <Link to={shopPath('/products')} className={buttonClass('secondary', 'md', 'mt-6 rounded-full')}>
            <ArrowLeft className="h-4 w-4" />
            Back to products
          </Link>
        </div>
      </ShopContainer>
    );
  }

  const isOutOfStock = product.inventory_item?.quantity === 0;
  const maxQuantity = product.inventory_item?.quantity || 999;
  const stockKnown = typeof product.inventory_item?.quantity === 'number';
  const categoryName = product.inventory_item?.category?.name;
  const currency = shop.business.preferred_currency;
  const off = discountPercent(product);
  const images = product.images?.length ? product.images : [];

  return (
    <div className="pb-28 lg:pb-0">
      <ShopContainer className="pt-6 sm:pt-10">
        {/* Breadcrumb */}
        <nav className="flex flex-wrap items-center gap-2 text-sm text-gray-500" aria-label="Breadcrumb">
          <Link to={shopPath()} className="hover:text-gray-900">Home</Link>
          <span>/</span>
          <Link to={shopPath('/products')} className="hover:text-gray-900">Products</Link>
          {categoryName && (
            <>
              <span>/</span>
              <Link to={shopPath(`/products?category=${encodeURIComponent(categoryName)}`)} className="hover:text-gray-900">
                {categoryName}
              </Link>
            </>
          )}
          <span>/</span>
          <span className="max-w-[12rem] truncate font-medium text-gray-900 sm:max-w-xs">{product.name}</span>
        </nav>

        <div className="mt-6 grid gap-8 lg:grid-cols-2 lg:gap-14">
          {/* Gallery */}
          <div>
            <ProductImage
              src={images[selectedImage] || images[0]}
              alt={product.name}
              className="aspect-square rounded-3xl ring-1 ring-inset ring-gray-100"
            />
            {images.length > 1 && (
              <div className="mt-4 grid grid-cols-4 gap-3">
                {images.slice(0, 8).map((image, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() => setSelectedImage(index)}
                    aria-label={`Show image ${index + 1}`}
                    aria-pressed={index === selectedImage}
                    className={clsx(
                      'aspect-square overflow-hidden rounded-2xl bg-gray-50 p-0 shadow-none ring-inset transition-all',
                      index === selectedImage ? 'ring-2 ring-primary-600' : 'ring-1 ring-gray-100 hover:ring-gray-300'
                    )}
                  >
                    <img src={image} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Product info */}
          <div className="lg:pt-2">
            <div className="flex flex-wrap gap-2">
              {product.featured && <Badge tone="primary">Featured</Badge>}
              {off > 0 && <Badge tone="danger">Save {off}%</Badge>}
            </div>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-gray-900 sm:text-4xl">{product.name}</h1>
            {product.description && (
              <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-gray-600">{product.description}</p>
            )}

            <div className="mt-6 border-t border-gray-100 pt-6">
              <div className="flex flex-wrap items-baseline gap-3">
                <PriceTag value={product.price} currency={currency} size="xl" />
                {product.compare_at_price && off > 0 && (
                  <span className="tabular text-lg text-gray-400 line-through">
                    {formatCurrency(product.compare_at_price)}
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-gray-500">Delivery cost is calculated at checkout.</p>
            </div>

            <div className="mt-6 border-t border-gray-100 pt-6">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <QuantityStepper
                  value={quantity}
                  onChange={(v) => adjustQuantity(v - quantity)}
                  max={maxQuantity}
                />
                {isOutOfStock ? (
                  <p className="text-sm font-semibold text-red-600">Out of stock</p>
                ) : stockKnown && maxQuantity < 10 ? (
                  <p className="text-sm leading-snug text-gray-700">
                    Only <span className="font-semibold text-amber-600">{maxQuantity} item{maxQuantity === 1 ? '' : 's'}</span> left!
                    <br />
                    Don&apos;t miss it
                  </p>
                ) : (
                  <p className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-600">
                    <CheckCircle className="h-4 w-4" /> In stock
                  </p>
                )}
              </div>

              <div className="mt-6 hidden gap-3 sm:grid sm:grid-cols-2">
                <button
                  type="button"
                  onClick={handleBuyNow}
                  disabled={isOutOfStock}
                  className="h-14 rounded-full bg-primary-700 px-6 py-0 text-base font-semibold text-white shadow-none hover:bg-primary-800 disabled:bg-gray-200 disabled:text-gray-500"
                >
                  Buy now
                </button>
                <button
                  type="button"
                  onClick={handleAddToCart}
                  disabled={isOutOfStock}
                  className="h-14 gap-2 rounded-full border-2 border-primary-700 bg-white px-6 py-0 text-base font-semibold text-primary-700 shadow-none hover:bg-primary-50 disabled:border-gray-200 disabled:text-gray-400"
                >
                  <ShoppingCart className="h-5 w-5" />
                  {isOutOfStock ? 'Out of stock' : 'Add to cart'}
                </button>
              </div>
            </div>

            {/* Delivery & payment info */}
            <div className="mt-8 divide-y divide-gray-100 rounded-2xl border border-gray-200">
              <div className="flex gap-3 p-4 sm:p-5">
                <Truck className="mt-0.5 h-5 w-5 shrink-0 text-primary-600" />
                <div>
                  <p className="text-sm font-semibold text-gray-900">Delivery</p>
                  <p className="mt-0.5 text-sm text-gray-500">Choose a delivery option and see its cost at checkout.</p>
                </div>
              </div>
              <div className="flex gap-3 p-4 sm:p-5">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary-600" />
                <div>
                  <p className="text-sm font-semibold text-gray-900">Secure payment</p>
                  <p className="mt-0.5 text-sm text-gray-500">Your payment is processed securely by Paystack.</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* You may also like */}
        {relatedProducts.length > 0 && (
          <section className="mt-20">
            <SectionTitle
              title="You may also like"
              action={
                <Link to={shopPath('/products')} className="inline-flex items-center gap-1 text-sm font-semibold text-primary-700 hover:text-primary-800">
                  View all <ArrowRight className="h-4 w-4" />
                </Link>
              }
            />
            <ProductRail>
              {relatedProducts.map((related) => (
                <ProductCard key={related.id} product={related} currency={currency} onAddToCart={handleAddRelated} />
              ))}
            </ProductRail>
          </section>
        )}
      </ShopContainer>

      {/* Mobile sticky actions */}
      <div className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-gray-100 bg-white/95 px-4 pt-3 backdrop-blur-md sm:hidden">
        <div className="flex items-center gap-3 pb-3">
          <div className="min-w-0">
            <p className="text-[11px] text-gray-500">Price</p>
            <PriceTag value={product.price * quantity} currency={currency} size="md" />
          </div>
          <button
            type="button"
            onClick={handleAddToCart}
            disabled={isOutOfStock}
            aria-label="Add to cart"
            className="ml-auto h-12 w-12 shrink-0 rounded-full border-2 border-primary-700 p-0 text-primary-700 shadow-none disabled:border-gray-200 disabled:text-gray-400"
          >
            <ShoppingCart className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={handleBuyNow}
            disabled={isOutOfStock}
            className="h-12 flex-1 rounded-full bg-primary-700 px-5 py-0 text-sm font-semibold text-white shadow-none disabled:bg-gray-200 disabled:text-gray-500"
          >
            {isOutOfStock ? 'Out of stock' : 'Buy now'}
          </button>
        </div>
      </div>
    </div>
  );
}

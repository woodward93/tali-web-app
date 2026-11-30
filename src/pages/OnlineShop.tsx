import React, { useState, useEffect } from 'react';
import { Plus, Settings, Share2, ExternalLink, Package, ShoppingBag, Search, Edit2, Trash2, Eye, Pencil, X, Check, Coins, Store, CheckCircle, MoreHorizontal } from '../components/ui/icons';
import {
  Avatar,
  Badge,
  Button,
  Card,
  DropdownMenu,
  EmptyState,
  IconButton,
  Money,
  PageHeader,
  SearchInput,
  SegmentedControl,
  StatCard,
  StatusBadge,
} from '../components/ui';
import { toast } from 'sonner';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { formatCurrency, formatMoney } from '../lib/format';
import { ProductForm } from '../components/shop/ProductForm';

interface Shop {
  id: string;
  business_id: string;
  name: string;
  domain: string;
  description: string | null;
  active: boolean;
  created_at: string;
  updated_at: string;
}

interface ShopProduct {
  id: string;
  shop_id: string;
  inventory_item_id: string;
  name: string;
  description: string | null;
  price: number;
  compare_at_price: number | null;
  images: string[];
  active: boolean;
  featured: boolean;
  created_at: string;
  inventory_item: {
    name: string;
    selling_price: number;
    description: string | null;
    type: string;
  };
}

interface ShopOrder {
  id: string;
  shop_id: string;
  order_number: string;
  customer_name: string;
  customer_email: string;
  total: number;
  status: string;
  created_at: string;
  payment_reference?: string;
  shipping_method?: string;
  shipping_cost?: number;
  items?: Array<{
    product_id: string;
    name: string;
    quantity: number;
    price: number;
    total: number;
  }>;
  shipping_address?: {
    name: string;
    phone: string;
    state: string;
    address: string;
  };
}

interface BusinessProfile {
  id: string;
  name: string;
  preferred_currency: string;
}

interface ShippingMethod {
  id: string;
  type: 'free' | 'pickup' | 'standard' | 'flat_rate' | 'custom';
  name: string;
  cost: number;
  location?: string; // For custom shipping methods
  enabled: boolean;
}

interface ShopSettings {
  shipping_methods: ShippingMethod[];
  bank_name: string;
  bank_account_number: string;
  account_holder_name: string;
}

interface OrderDetailsModalProps {
  order: ShopOrder;
  currency: string;
  onClose: () => void;
}

function OrderDetailsModal({ order, currency, onClose }: OrderDetailsModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-gray-950/40 backdrop-blur-[2px] sm:items-center sm:p-4">
      <div className="relative max-h-[92dvh] w-full sm:max-w-4xl animate-slide-up overflow-y-auto rounded-t-3xl bg-white p-5 shadow-popover sm:max-h-[90vh] sm:animate-scale-in sm:rounded-2xl sm:p-6">
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-lg font-semibold text-gray-900">Order Details</h3>
          <button
            onClick={onClose}
            className="h-8 w-8 rounded-lg p-0 text-gray-500 shadow-none hover:bg-gray-100 hover:text-gray-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Order Information */}
          <div className="space-y-6">
            <div>
              <h4 className="text-sm font-medium text-gray-900 mb-3">Order Information</h4>
              <div className="bg-gray-50 rounded-lg p-4 space-y-2">
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600">Order Number:</span>
                  <span className="text-sm font-medium text-gray-900">{order.order_number}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600">Date:</span>
                  <span className="text-sm font-medium text-gray-900">
                    {new Date(order.created_at).toLocaleDateString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600">Status:</span>
                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                    order.status === 'completed'
                      ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15'
                      : order.status === 'pending'
                      ? 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/15'
                      : order.status === 'processing'
                      ? 'bg-primary-50 text-primary-700 ring-1 ring-inset ring-primary-600/15'
                      : 'bg-gray-50 text-gray-600 ring-1 ring-inset ring-gray-500/15'
                  }`}>
                    {order.status}
                  </span>
                </div>
                {order.payment_reference && (
                  <div className="flex justify-between">
                    <span className="text-sm text-gray-600">Payment Reference:</span>
                    <span className="text-sm font-medium text-gray-900">{order.payment_reference}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Customer Information */}
            <div>
              <h4 className="text-sm font-medium text-gray-900 mb-3">Customer Information</h4>
              <div className="bg-gray-50 rounded-lg p-4 space-y-2">
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600">Name:</span>
                  <span className="text-sm font-medium text-gray-900">{order.customer_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600">Email:</span>
                  <span className="text-sm font-medium text-gray-900">{order.customer_email}</span>
                </div>
                {order.shipping_address && (
                  <>
                    {order.shipping_address.phone && (
                      <div className="flex justify-between">
                        <span className="text-sm text-gray-600">Phone:</span>
                        <span className="text-sm font-medium text-gray-900">{order.shipping_address.phone}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-600">State:</span>
                      <span className="text-sm font-medium text-gray-900">{order.shipping_address.state}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-gray-600">Address:</span>
                      <span className="text-sm font-medium text-gray-900 text-right max-w-xs">
                        {order.shipping_address.address}
                      </span>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Shipping Information */}
            {order.shipping_method && (
              <div>
                <h4 className="text-sm font-medium text-gray-900 mb-3">Shipping Information</h4>
                <div className="bg-gray-50 rounded-lg p-4 space-y-2">
                  <div className="flex justify-between">
                    <span className="text-sm text-gray-600">Method:</span>
                    <span className="text-sm font-medium text-gray-900">{order.shipping_method}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-gray-600">Cost:</span>
                    <span className="text-sm font-medium text-gray-900">
                      {order.shipping_cost === 0 ? 'Free' : `${formatCurrency(order.shipping_cost || 0)} ${currency}`}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Order Items and Summary */}
          <div className="space-y-6">
            {/* Order Items */}
            <div>
              <h4 className="text-sm font-medium text-gray-900 mb-3">Order Items</h4>
              <div className="bg-gray-50 rounded-lg p-4">
                {order.items && order.items.length > 0 ? (
                  <div className="space-y-3">
                    {order.items.map((item, index) => (
                      <div key={index} className="flex justify-between items-center py-2 border-b border-gray-200 last:border-0">
                        <div className="flex-1">
                          <p className="text-sm font-medium text-gray-900">{item.name}</p>
                          <p className="text-xs text-gray-500">
                            Qty: {item.quantity} × {formatCurrency(item.price)} {currency}
                          </p>
                        </div>
                        <div className="text-sm font-medium text-gray-900">
                          {formatCurrency(item.total)} {currency}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-gray-500">No item details available</p>
                )}
              </div>
            </div>

            {/* Order Summary */}
            <div>
              <h4 className="text-sm font-medium text-gray-900 mb-3">Order Summary</h4>
              <div className="bg-gray-50 rounded-lg p-4 space-y-2">
                {order.items && order.items.length > 0 && (
                  <div className="flex justify-between">
                    <span className="text-sm text-gray-600">Subtotal:</span>
                    <span className="text-sm font-medium text-gray-900">
                      {formatCurrency(order.items.reduce((sum, item) => sum + item.total, 0))} {currency}
                    </span>
                  </div>
                )}
                {order.shipping_cost !== undefined && (
                  <div className="flex justify-between">
                    <span className="text-sm text-gray-600">Shipping:</span>
                    <span className="text-sm font-medium text-gray-900">
                      {order.shipping_cost === 0 ? 'Free' : `${formatCurrency(order.shipping_cost)} ${currency}`}
                    </span>
                  </div>
                )}
                <div className="flex justify-between border-t border-gray-200 pt-2">
                  <span className="text-base font-medium text-gray-900">Total:</span>
                  <span className="text-base font-medium text-gray-900">
                    {formatCurrency(order.total)} {currency}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            onClick={onClose}
            className="secondary h-10 px-4 py-0"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

export function OnlineShop() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [shop, setShop] = useState<Shop | null>(null);
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile | null>(null);
  const [showSetupForm, setShowSetupForm] = useState(false);
  const [showProductSelector, setShowProductSelector] = useState(false);
  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ShopProduct | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showEditShop, setShowEditShop] = useState(false);
  const [showOrderDetailsModal, setShowOrderDetailsModal] = useState(false);
  const [selectedOrderDetails, setSelectedOrderDetails] = useState<ShopOrder | null>(null);
  const [editShopData, setEditShopData] = useState({
    name: '',
    description: ''
  });
  const [activeTab, setActiveTab] = useState<'products' | 'orders'>('products');
  const [shopProducts, setShopProducts] = useState<ShopProduct[]>([]);
  const [shopOrders, setShopOrders] = useState<ShopOrder[]>([]);
  const [inventoryItems, setInventoryItems] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [shopMetrics, setShopMetrics] = useState({
    totalSales: 0,
    totalOrders: 0,
    totalProducts: 0
  });
  const [shopSettings, setShopSettings] = useState<ShopSettings>({
    shipping_methods: [],
    bank_name: '',
    bank_account_number: '',
    account_holder_name: ''
  });
  const [settingsActiveTab, setSettingsActiveTab] = useState<'shipping' | 'settlement'>('shipping');
  const [formData, setFormData] = useState({
    name: '',
    domain: '',
    description: ''
  });

  useEffect(() => {
    if (user) {
      loadBusinessProfile();
    }
  }, [user]);

  useEffect(() => {
    if (shop && showEditShop) {
      setEditShopData({
        name: shop.name,
        description: shop.description || ''
      });
    }
  }, [shop, showEditShop]);

  const loadBusinessProfile = async () => {
    try {
      const { data, error } = await supabase
        .from('businesses')
        .select('id, name, preferred_currency')
        .eq('user_id', user?.id)
        .single();

      if (error) throw error;
      setBusinessProfile(data);
      setFormData(prev => ({ ...prev, name: data.name, domain: data.name.toLowerCase().replace(/[^a-z0-9]/g, '-') }));
      
      if (data) {
        await loadShop(data.id);
      }
    } catch (err) {
      console.error('Error loading business profile:', err);
      toast.error('Failed to load business profile');
    } finally {
      setLoading(false);
    }
  };

  const loadShop = async (businessId: string) => {
    try {
      const { data, error } = await supabase
        .from('shops')
        .select('*')
        .eq('business_id', businessId)
        .eq('active', true)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          // No shop found - this is valid
          return;
        }
        throw error;
      }

      setShop(data);
      await Promise.all([
        loadShopProducts(data.id),
        loadShopOrders(data.id),
        loadShopMetrics(data.id),
        loadShopSettings(data.id)
      ]);
    } catch (err) {
      console.error('Error loading shop:', err);
      toast.error('Failed to load shop');
    }
  };

  const loadShopProducts = async (shopId: string) => {
    try {
      const { data, error } = await supabase
        .from('shop_products')
        .select(`
          *,
          inventory_item:inventory_items(name, selling_price, description, type)
        `)
        .eq('shop_id', shopId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setShopProducts(data || []);
    } catch (err) {
      console.error('Error loading shop products:', err);
      toast.error('Failed to load shop products');
    }
  };

  const loadShopOrders = async (shopId: string) => {
    try {
      const { data, error } = await supabase
        .from('shop_orders')
        .select('*')
        .eq('shop_id', shopId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setShopOrders(data || []);
    } catch (err) {
      console.error('Error loading shop orders:', err);
      toast.error('Failed to load shop orders');
    }
  };

  const loadShopMetrics = async (shopId: string) => {
    try {
      const { data: orders, error: ordersError } = await supabase
        .from('shop_orders')
        .select('total')
        .eq('shop_id', shopId)
        .eq('status', 'completed');

      if (ordersError) throw ordersError;

      const { count: activeProductsCount, error: productsError } = await supabase
        .from('shop_products')
        .select('id', { count: 'exact', head: true })
        .eq('shop_id', shopId)
        .eq('active', true);

      if (productsError) throw productsError;

      const totalSales = orders?.reduce((sum, order) => sum + order.total, 0) || 0;
      const totalOrders = orders?.length || 0;
      const totalProducts = activeProductsCount || 0;

      setShopMetrics({
        totalSales,
        totalOrders,
        totalProducts
      });
    } catch (err) {
      console.error('Error loading shop metrics:', err);
    }
  };

  const loadInventoryItems = async () => {
    if (!businessProfile) return;

    try {
      const { data, error } = await supabase
        .from('inventory_items')
        .select('*')
        .eq('business_id', businessProfile.id)
        .order('name');

      if (error) throw error;
      setInventoryItems(data || []);
    } catch (err) {
      console.error('Error loading inventory items:', err);
      toast.error('Failed to load inventory items');
    }
  };

  const loadShopSettings = async (shopId: string) => {
    try {
      // Load shipping methods
      const { data: shippingMethods, error: shippingError } = await supabase
        .from('shop_shipping_methods')
        .select('*')
        .eq('shop_id', shopId)
        .order('created_at');

      if (shippingError && shippingError.code !== 'PGRST116') throw shippingError;

      // Load bank details
      const { data: bankDetails, error: bankError } = await supabase
        .from('shop_bank_details')
        .select('*')
        .eq('shop_id', shopId)
        .single();

      // Bank details might not exist yet, so don't throw error if not found
      if (bankError && bankError.code !== 'PGRST116') throw bankError;

      setShopSettings({
        shipping_methods: shippingMethods || [],
        bank_name: bankDetails?.bank_name || '',
        bank_account_number: bankDetails?.account_number || '',
        account_holder_name: bankDetails?.account_holder_name || ''
      });
    } catch (err) {
      console.error('Error loading shop settings:', err);
      toast.error('Failed to load shop settings');
    }
  };

  const handleSetupShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessProfile) return;

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('shops')
        .insert({
          business_id: businessProfile.id,
          name: formData.name,
          domain: formData.domain,
          description: formData.description || null,
          active: true
        })
        .select()
        .single();

      if (error) throw error;

      setShop(data);
      setShowSetupForm(false);
      toast.success('Shop created successfully!');
    } catch (err: any) {
      console.error('Error creating shop:', err);
      toast.error(err.message || 'Failed to create shop');
    } finally {
      setLoading(false);
    }
  };

  const handleEditShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shop) return;

    try {
      setLoading(true);
      const { error } = await supabase
        .from('shops')
        .update({
          name: editShopData.name.trim(),
          description: editShopData.description.trim() || null
        })
        .eq('id', shop.id);

      if (error) throw error;

      // Update local shop state
      setShop(prev => prev ? {
        ...prev,
        name: editShopData.name.trim(),
        description: editShopData.description.trim() || null
      } : null);

      setShowEditShop(false);
      toast.success('Shop updated successfully!');
    } catch (err: any) {
      console.error('Error updating shop:', err);
      toast.error(err.message || 'Failed to update shop');
    } finally {
      setLoading(false);
    }
  };

  const handleShareShop = () => {
    if (!shop) return;
    const url = `${window.location.origin}/shop/${shop.domain}`;
    navigator.clipboard.writeText(url);
    toast.success('Shop URL copied to clipboard!');
  };

  const handleViewShop = () => {
    if (!shop) return;
    const url = `${window.location.origin}/shop/${shop.domain}`;
    window.open(url, '_blank');
  };

  const handleAddExistingProduct = async (item: any) => {
    if (!shop) return;

    try {
      const { error } = await supabase
        .from('shop_products')
        .insert({
          shop_id: shop.id,
          business_id: businessProfile.id,
          inventory_item_id: item.id,
          name: item.name,
          description: item.description,
          price: item.selling_price,
          active: true,
          featured: false,
          images: []
        });

      if (error) throw error;

      await loadShopProducts(shop.id);
      await loadShopMetrics(shop.id);
      setShowProductSelector(false);
      toast.success('Product added to shop!');
    } catch (err: any) {
      console.error('Error adding product to shop:', err);
      toast.error(err.message || 'Failed to add product to shop');
    }
  };

  const handleEditProduct = (product: ShopProduct) => {
    setEditingProduct(product);
    setShowProductForm(true);
  };

  const handleProductFormSuccess = () => {
    setShowProductForm(false);
    setEditingProduct(null);
    if (shop) {
      loadShopProducts(shop.id);
      loadShopMetrics(shop.id);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    if (!confirm('Are you sure you want to remove this product from your shop?')) return;

    try {
      const { error } = await supabase
        .from('shop_products')
        .delete()
        .eq('id', productId);

      if (error) throw error;

      if (shop) {
        await loadShopProducts(shop.id);
        await loadShopMetrics(shop.id);
      }
      toast.success('Product removed from shop');
    } catch (err: any) {
      console.error('Error deleting product:', err);
      toast.error(err.message || 'Failed to remove product');
    }
  };

  const handleViewOrderDetails = async (orderId: string) => {
    try {
      const { data, error } = await supabase
        .from('shop_orders')
        .select('*')
        .eq('id', orderId)
        .single();

      if (error) throw error;

      setSelectedOrderDetails(data);
      setShowOrderDetailsModal(true);
    } catch (err: any) {
      console.error('Error fetching order details:', err);
      toast.error(err.message || 'Failed to load order details');
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    if (!confirm('Are you sure you want to delete this order?')) return;

    try {
      const { error } = await supabase
        .from('shop_orders')
        .delete()
        .eq('id', orderId);

      if (error) throw error;

      if (shop) {
        await loadShopOrders(shop.id);
        await loadShopMetrics(shop.id);
      }
      toast.success('Order deleted');
    } catch (err: any) {
      console.error('Error deleting order:', err);
      toast.error(err.message || 'Failed to delete order');
    }
  };

  const handleSaveSettings = async () => {
    if (!shop) return;

    try {
      // Save shipping methods
      for (const method of shopSettings.shipping_methods) {
        if (method.id.startsWith('temp-')) {
          // New method
          const { error } = await supabase
            .from('shop_shipping_methods')
            .insert({
              shop_id: shop.id,
              type: method.type,
              name: method.name,
              cost: method.cost,
              location: method.location,
              enabled: method.enabled
            });
          if (error) throw error;
        } else {
          // Update existing method
          const { error } = await supabase
            .from('shop_shipping_methods')
            .update({
              type: method.type,
              name: method.name,
              cost: method.cost,
              location: method.location,
              enabled: method.enabled
            })
            .eq('id', method.id);
          if (error) throw error;
        }
      }

      // Save bank details
      const { error: bankError } = await supabase
        .from('shop_bank_details')
        .upsert({
          shop_id: shop.id,
          bank_name: shopSettings.bank_name,
          account_number: shopSettings.bank_account_number,
          account_holder_name: shopSettings.account_holder_name
        }, {
          onConflict: 'shop_id'
        });

      if (bankError) throw bankError;

      await loadShopSettings(shop.id);
      setShowSettings(false);
      toast.success('Settings saved successfully!');
    } catch (err: any) {
      console.error('Error saving settings:', err);
      toast.error(err.message || 'Failed to save settings');
    }
  };

  const addCustomShippingMethod = () => {
    const newMethod: ShippingMethod = {
      id: `temp-${Date.now()}`,
      type: 'custom',
      name: '',
      cost: 0,
      location: '',
      enabled: true
    };
    setShopSettings(prev => ({
      ...prev,
      shipping_methods: [...prev.shipping_methods, newMethod]
    }));
  };

  const updateShippingMethod = (id: string, updates: Partial<ShippingMethod>) => {
    setShopSettings(prev => ({
      ...prev,
      shipping_methods: prev.shipping_methods.map(method =>
        method.id === id ? { ...method, ...updates } : method
      )
    }));
  };

  const removeShippingMethod = (id: string) => {
    setShopSettings(prev => ({
      ...prev,
      shipping_methods: prev.shipping_methods.filter(method => method.id !== id)
    }));
  };

  const getShippingMethodLabel = (method: ShippingMethod) => {
    switch (method.type) {
      case 'free':
        return 'Free Shipping';
      case 'pickup':
        return 'Store Pickup';
      case 'standard':
        return 'Standard Shipping';
      case 'flat_rate':
        return 'Flat Rate Shipping';
      case 'custom':
        return method.location ? `${method.location} Shipping` : 'Custom Shipping';
      default:
        return method.name;
    }
  };

  const filteredProducts = shopProducts.filter(product =>
    product.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredOrders = shopOrders.filter(order =>
    order.customer_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    order.order_number.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredInventoryItems = inventoryItems.filter(item =>
    item.name.toLowerCase().includes(searchTerm.toLowerCase()) &&
    !shopProducts.some(sp => sp.inventory_item_id === item.id)
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  if (!businessProfile) {
    return (
      <div className="text-center py-12">
        <EmptyState title="No business profile" description="Please set up your business profile first." />
      </div>
    );
  }

  // Shop Setup Form
  if (!shop && !showSetupForm) {
    return (
      <div className="mx-auto max-w-2xl py-6 sm:py-12">
        <Card className="overflow-hidden p-0 text-center sm:p-0">
          <div className="bg-gradient-to-b from-primary-50 to-white px-6 pb-2 pt-10">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-600 text-white shadow-lg shadow-primary-600/30">
              <Store className="h-7 w-7" />
            </span>
          </div>
          <div className="px-6 pb-10 pt-4 sm:px-10">
            <h2 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">Create your online shop</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-gray-600 sm:text-base">
              Start selling your products online with a custom shop that&apos;s easy to set up and manage.
            </p>
            <ul className="mx-auto mt-6 grid max-w-md gap-2 text-left text-sm text-gray-700 sm:grid-cols-2">
              {['Your own shop link', 'Paystack payments', 'Shipping options', 'Orders in one place'].map(f => (
                <li key={f} className="flex items-center gap-2"><CheckCircle className="h-4 w-4 text-primary-600" />{f}</li>
              ))}
            </ul>
            <Button size="lg" icon={Plus} className="mt-8" onClick={() => setShowSetupForm(true)}>
              Set up shop
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (showSetupForm) {
    return (
      <div className="mx-auto max-w-2xl">
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-card sm:p-8">
          <h2 className="mb-1 text-xl font-semibold tracking-tight text-gray-900">Set up your online shop</h2>
          <p className="mb-6 text-sm text-gray-500">You can change these details at any time.</p>
          <form onSubmit={handleSetupShop} className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700">Shop Name</label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={e => setFormData(prev => ({ ...prev, name: e.target.value }))}
                className="mt-1"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">Shop Domain</label>
              <div className="mt-1 flex">
                <span className="inline-flex items-center rounded-l-xl border border-r-0 border-gray-200 bg-gray-50 px-3 text-sm text-gray-500">
                  shop/
                </span>
                <input
                  type="text"
                  required
                  value={formData.domain}
                  onChange={e => setFormData(prev => ({ ...prev, domain: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') }))}
                  className="flex-1 rounded-l-none"
                />
              </div>
              <p className="mt-2 text-sm text-gray-500">
                Only lowercase letters, numbers, and hyphens are allowed.
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700">Shop Description</label>
              <textarea
                rows={3}
                value={formData.description}
                onChange={e => setFormData(prev => ({ ...prev, description: e.target.value }))}
                className="mt-1"
                placeholder="Describe your shop and what you sell..."
              />
            </div>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowSetupForm(false)}
                className="secondary h-10 px-4 py-0"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary-600 px-4 py-0 text-sm font-medium text-white shadow-[0_1px_2px_0_rgb(16_24_40/0.08)] hover:bg-primary-700 disabled:opacity-60"
              >
                {loading ? 'Creating...' : 'Create Shop'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // Product Selector Modal
  if (showProductSelector) {
    return (
      <div className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-gray-950/40 backdrop-blur-[2px] sm:items-center sm:p-4">
        <div className="relative max-h-[92dvh] w-full sm:max-w-4xl animate-slide-up overflow-y-auto rounded-t-3xl bg-white p-5 shadow-popover sm:max-h-[90vh] sm:animate-scale-in sm:rounded-2xl sm:p-6">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-lg font-semibold text-gray-900">Add Products to Shop</h3>
            <button
              onClick={() => setShowProductSelector(false)}
              className="h-8 w-8 rounded-lg p-0 text-gray-500 shadow-none hover:bg-gray-100 hover:text-gray-900"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mb-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
              <input
                type="text"
                placeholder="Search inventory items..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto">
            {filteredInventoryItems.length === 0 ? (
              <div className="text-center py-8">
                <Package className="mx-auto h-12 w-12 text-gray-400" />
                <h3 className="mt-2 text-sm font-medium text-gray-900">No items available</h3>
                <p className="mt-1 text-sm text-gray-500">
                  All your inventory items are already in your shop or you haven't created any yet.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredInventoryItems.map(item => (
                  <div key={item.id} className="border border-gray-100 rounded-2xl p-4">
                    <div className="flex justify-between items-start mb-2">
                      <h4 className="font-medium text-gray-900">{item.name}</h4>
                      <span className="text-lg font-bold text-gray-900">
                        {formatCurrency(item.selling_price)} {businessProfile.preferred_currency}
                      </span>
                    </div>
                    {item.description && (
                      <p className="text-sm text-gray-600 mb-3">{item.description}</p>
                    )}
                    <div className="flex justify-between items-center">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-primary-50 text-primary-700 ring-1 ring-inset ring-primary-600/15">
                        {item.type}
                      </span>
                      <button
                        onClick={() => handleAddExistingProduct(item)}
                        className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-primary-600 px-3 py-0 text-xs font-medium text-white hover:bg-primary-700 disabled:opacity-60"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add to Shop
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Settings Modal
  if (showSettings) {
    return (
      <div className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-gray-950/40 backdrop-blur-[2px] sm:items-center sm:p-4">
        <div className="relative max-h-[92dvh] w-full sm:max-w-4xl animate-slide-up overflow-y-auto rounded-t-3xl bg-white p-5 shadow-popover sm:max-h-[90vh] sm:animate-scale-in sm:rounded-2xl sm:p-6">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-lg font-semibold text-gray-900">Shop Settings</h3>
            <button
              onClick={() => setShowSettings(false)}
              className="h-8 w-8 rounded-lg p-0 text-gray-500 shadow-none hover:bg-gray-100 hover:text-gray-900"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="border-b border-gray-200 mb-6">
            <nav className="flex space-x-8">
              <button
                onClick={() => setSettingsActiveTab('shipping')}
                className={`py-2 px-1 border-b-2 font-medium text-sm ${
                  settingsActiveTab === 'shipping'
                    ? 'border-primary-600 text-primary-700'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
              >
                Shipping Methods
              </button>
              <button
                onClick={() => setSettingsActiveTab('settlement')}
                className={`py-2 px-1 border-b-2 font-medium text-sm ${
                  settingsActiveTab === 'settlement'
                    ? 'border-primary-600 text-primary-700'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
              >
                Settlement Details
              </button>
            </nav>
          </div>

          {settingsActiveTab === 'shipping' ? (
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <h4 className="text-sm font-medium text-gray-900">Shipping Methods</h4>
                <button
                  onClick={addCustomShippingMethod}
                  className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-primary-600 px-3 py-0 text-xs font-medium text-white hover:bg-primary-700 disabled:opacity-60"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Custom Method
                </button>
              </div>

              <div className="space-y-3">
                {shopSettings.shipping_methods.map(method => (
                  <div key={method.id} className="border border-gray-100 rounded-2xl p-4">
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">Method</label>
                        <select
                          value={method.type}
                          onChange={e => updateShippingMethod(method.id, { type: e.target.value as any })}
                         
                        >
                          <option value="free">Free Shipping</option>
                          <option value="pickup">Store Pickup</option>
                          <option value="standard">Standard Shipping</option>
                          <option value="flat_rate">Flat Rate</option>
                          <option value="custom">Custom</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">Name</label>
                        <input
                          type="text"
                          value={method.name || getShippingMethodLabel(method)}
                          onChange={e => updateShippingMethod(method.id, { name: e.target.value })}
                         
                        />
                      </div>

                      {method.type === 'custom' && (
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1">Location</label>
                          <input
                            type="text"
                            value={method.location || ''}
                            onChange={e => updateShippingMethod(method.id, { location: e.target.value })}
                           
                            placeholder="e.g., Lagos, Abuja"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">Cost ({businessProfile.preferred_currency})</label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={method.cost}
                          onChange={e => updateShippingMethod(method.id, { cost: parseFloat(e.target.value) || 0 })}
                         
                        />
                      </div>
                    </div>

                    <div className="flex justify-between items-center mt-4">
                      <label className="flex items-center">
                        <input
                          type="checkbox"
                          checked={method.enabled}
                          onChange={e => updateShippingMethod(method.id, { enabled: e.target.checked })}
                         
                        />
                        <span className="ml-2 text-sm text-gray-600">Enabled</span>
                      </label>

                      <button
                        onClick={() => removeShippingMethod(method.id)}
                        className="text-red-600 hover:text-red-700 text-sm"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">Bank Name</label>
                <input
                  type="text"
                  value={shopSettings.bank_name}
                  onChange={e => setShopSettings(prev => ({ ...prev, bank_name: e.target.value }))}
                  className="mt-1"
                  placeholder="Enter bank name"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">Account Number</label>
                <input
                  type="text"
                  value={shopSettings.bank_account_number}
                  onChange={e => setShopSettings(prev => ({ ...prev, bank_account_number: e.target.value }))}
                  className="mt-1"
                  placeholder="Enter account number"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">Account Holder Name</label>
                <input
                  type="text"
                  value={shopSettings.account_holder_name}
                  onChange={e => setShopSettings(prev => ({ ...prev, account_holder_name: e.target.value }))}
                  className="mt-1"
                  placeholder="Enter account holder name"
                />
              </div>
            </div>
          )}

          <div className="mt-6 flex justify-end gap-3">
            <button
              onClick={() => setShowSettings(false)}
              className="secondary h-10 px-4 py-0"
            >
              Cancel
            </button>
            <button
              onClick={handleSaveSettings}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary-600 px-4 py-0 text-sm font-medium text-white shadow-[0_1px_2px_0_rgb(16_24_40/0.08)] hover:bg-primary-700 disabled:opacity-60"
            >
              Save Settings
            </button>
          </div>
        </div>
      </div>
    );
  }

  const cur = businessProfile.preferred_currency;
  const shopMoney = (v: number) => formatMoney(v, cur);
  const openInventoryPicker = () => {
    loadInventoryItems();
    setShowProductSelector(true);
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        title={shop?.name ?? 'Online Shop'}
        description={shop?.description || 'Your online storefront'}
        actions={
          <>
            <Button variant="secondary" icon={Share2} onClick={handleShareShop}>Share</Button>
            <Button variant="secondary" icon={ExternalLink} onClick={handleViewShop}>View shop</Button>
            <DropdownMenu
              trigger={<IconButton icon={MoreHorizontal} label="More shop actions" bordered />}
              items={[
                { label: 'Edit shop', icon: Edit2, onClick: () => setShowEditShop(true) },
                { label: 'Shop settings', icon: Settings, onClick: () => setShowSettings(true) },
              ]}
            />
          </>
        }
      />

      {/* Shop Metrics */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <StatCard
          icon={Coins}
          tone="primary"
          label="Total sales"
          value={<Money value={formatCurrency(shopMetrics.totalSales)} currency={cur} />}
        />
        <StatCard icon={ShoppingBag} label="Total orders" value={shopMetrics.totalOrders} />
        <StatCard icon={Package} label="Active products" value={shopMetrics.totalProducts} className="col-span-2 lg:col-span-1" />
      </div>

      {/* Main Content */}
      <Card padded={false}>
        <div className="flex flex-col gap-3 border-b border-gray-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <SegmentedControl<'products' | 'orders'>
            value={activeTab as 'products' | 'orders'}
            onChange={(v) => setActiveTab(v)}
            options={[
              { value: 'products', label: `Products (${shopProducts.length})` },
              { value: 'orders', label: `Orders (${shopOrders.length})` },
            ]}
          />
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <SearchInput
              value={searchTerm}
              onChange={setSearchTerm}
              placeholder={`Search ${activeTab}…`}
              className="sm:w-64"
            />
            {activeTab === 'products' && (
              <div className="grid grid-cols-2 gap-2 sm:flex">
                <Button variant="secondary" icon={Plus} onClick={openInventoryPicker}>From inventory</Button>
                <Button icon={Plus} onClick={() => setShowProductForm(true)}>New product</Button>
              </div>
            )}
          </div>
        </div>

        <div className="p-5">
          {/* Products Tab */}
          {activeTab === 'products' && (
            filteredProducts.length === 0 ? (
              <EmptyState
                icon={Package}
                title="No products"
                description="Get started by adding products to your shop."
                action={
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Button variant="secondary" icon={Plus} onClick={openInventoryPicker}>Add from inventory</Button>
                    <Button icon={Plus} onClick={() => setShowProductForm(true)}>Create new product</Button>
                  </div>
                }
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {filteredProducts.map(product => (
                  <div key={product.id} className="group flex flex-col rounded-2xl border border-gray-100 p-4 transition-all hover:border-gray-200 hover:shadow-card-hover">
                    <div className="flex items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
                        <Package className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <h4 className="line-clamp-2 text-sm font-semibold text-gray-900">{product.name}</h4>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          <Badge tone={product.active ? 'success' : 'neutral'} dot>{product.active ? 'Active' : 'Inactive'}</Badge>
                          {product.featured && <Badge tone="warning">Featured</Badge>}
                        </div>
                      </div>
                      <div className="flex gap-0.5">
                        <IconButton icon={Pencil} label="Edit product" size="sm" tone="primary" onClick={() => handleEditProduct(product)} />
                        <IconButton icon={Trash2} label="Delete product" size="sm" tone="danger" onClick={() => handleDeleteProduct(product.id)} />
                      </div>
                    </div>

                    {product.description && (
                      <p className="mt-3 line-clamp-2 text-sm text-gray-600">{product.description}</p>
                    )}

                    <div className="mt-auto flex items-baseline justify-between gap-2 border-t border-gray-100 pt-3 [margin-top:max(0.75rem,auto)]">
                      <span className="tabular text-base font-semibold text-gray-900">{shopMoney(product.price)}</span>
                      {product.compare_at_price && product.compare_at_price > product.price && (
                        <span className="tabular text-xs text-gray-400 line-through">{shopMoney(product.compare_at_price)}</span>
                      )}
                      <span className="ml-auto text-xs capitalize text-gray-500">{product.inventory_item?.type || 'product'}</span>
                    </div>
                  </div>
                ))}
              </div>
            )
          )}

          {/* Orders Tab */}
          {activeTab === 'orders' && (
            filteredOrders.length === 0 ? (
              <EmptyState
                icon={ShoppingBag}
                title="No orders yet"
                description="Orders will appear here when customers make purchases from your shop."
              />
            ) : (
              <>
                {/* Mobile list */}
                <ul className="space-y-3 sm:hidden">
                  {filteredOrders.map(order => (
                    <li key={order.id} className="rounded-2xl border border-gray-100 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-gray-900">{order.order_number}</p>
                          <p className="truncate text-xs text-gray-500">{order.customer_name} · {new Date(order.created_at).toLocaleDateString()}</p>
                        </div>
                        <p className="tabular text-sm font-semibold text-gray-900">{shopMoney(order.total)}</p>
                      </div>
                      <div className="mt-3 flex items-center justify-between border-t border-gray-100 pt-3">
                        <StatusBadge status={order.status} />
                        <div className="flex gap-1">
                          <IconButton icon={Eye} label="View details" size="sm" tone="primary" onClick={() => handleViewOrderDetails(order.id)} />
                          <IconButton icon={Trash2} label="Delete order" size="sm" tone="danger" onClick={() => handleDeleteOrder(order.id)} />
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
                {/* Desktop table */}
                <div className="-mx-5 -mb-5 hidden overflow-x-auto sm:block">
                  <table>
                    <thead>
                      <tr>
                        <th>Order</th>
                        <th>Customer</th>
                        <th className="text-right">Total</th>
                        <th>Status</th>
                        <th>Date</th>
                        <th className="text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredOrders.map(order => (
                        <tr key={order.id} className="hover:bg-gray-50/70">
                          <td className="font-medium text-gray-900">{order.order_number}</td>
                          <td>
                            <div className="flex items-center gap-3">
                              <Avatar name={order.customer_name} size="sm" />
                              <div>
                                <div className="font-medium text-gray-900">{order.customer_name}</div>
                                <div className="text-xs text-gray-500">{order.customer_email}</div>
                              </div>
                            </div>
                          </td>
                          <td className="tabular text-right font-semibold text-gray-900">{shopMoney(order.total)}</td>
                          <td><StatusBadge status={order.status} /></td>
                          <td>{new Date(order.created_at).toLocaleDateString()}</td>
                          <td>
                            <div className="flex justify-end gap-1">
                              <IconButton icon={Eye} label="View details" size="sm" tone="primary" onClick={() => handleViewOrderDetails(order.id)} />
                              <IconButton icon={Trash2} label="Delete order" size="sm" tone="danger" onClick={() => handleDeleteOrder(order.id)} />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )
          )}
        </div>
      </Card>

      {/* Edit Shop Modal */}
      {showEditShop && (
        <div className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-gray-950/40 backdrop-blur-[2px] sm:items-center sm:p-4">
          <div className="relative max-h-[92dvh] w-full sm:max-w-md animate-slide-up overflow-y-auto rounded-t-3xl bg-white p-5 shadow-popover sm:max-h-[90vh] sm:animate-scale-in sm:rounded-2xl sm:p-6">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Edit Shop</h3>
              <button
                onClick={() => setShowEditShop(false)}
                className="h-8 w-8 rounded-lg p-0 text-gray-500 shadow-none hover:bg-gray-100 hover:text-gray-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleEditShop} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">Shop Name</label>
                <input
                  type="text"
                  required
                  value={editShopData.name}
                  onChange={e => setEditShopData(prev => ({ ...prev, name: e.target.value }))}
                  className="mt-1"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700">Description</label>
                <textarea
                  rows={3}
                  value={editShopData.description}
                  onChange={e => setEditShopData(prev => ({ ...prev, description: e.target.value }))}
                  className="mt-1"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowEditShop(false)}
                  className="secondary h-10 px-4 py-0"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary-600 px-4 py-0 text-sm font-medium text-white shadow-[0_1px_2px_0_rgb(16_24_40/0.08)] hover:bg-primary-700 disabled:opacity-60"
                >
                  {loading ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Product Form Modal */}
      {showProductForm && (
        <div className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-gray-950/40 backdrop-blur-[2px] sm:items-center sm:p-4">
          <div className="relative max-h-[92dvh] w-full sm:max-w-4xl animate-slide-up overflow-y-auto rounded-t-3xl bg-white p-5 shadow-popover sm:max-h-[90vh] sm:animate-scale-in sm:rounded-2xl sm:p-6">
            <ProductForm
              shopId={shop?.id || ''}
              businessId={businessProfile?.id || ''}
              currency={businessProfile?.preferred_currency || 'USD'}
              editProduct={editingProduct || undefined}
              onClose={() => {
                setShowProductForm(false);
                setEditingProduct(null);
              }}
              onSuccess={handleProductFormSuccess}
            />
          </div>
        </div>
      )}

      {/* Order Details Modal */}
      {showOrderDetailsModal && selectedOrderDetails && (
        <OrderDetailsModal
          order={selectedOrderDetails}
          currency={businessProfile?.preferred_currency || 'USD'}
          onClose={() => {
            setShowOrderDetailsModal(false);
            setSelectedOrderDetails(null);
          }}
        />
      )}
    </div>
  );
}
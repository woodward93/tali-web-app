import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Pencil, Trash2, Filter, Package, Tag } from '../components/ui/icons';
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  EmptyState,
  IconButton,
  Modal,
  PageHeader,
  PageLoader,
  SearchInput,
  Skeleton,
} from '../components/ui';
import { toast } from 'sonner';
import { supabase, requireAuth } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { InventoryForm } from '../components/InventoryForm';
import { formatMoney } from '../lib/format';
import { DataTable } from '../components/DataTable';
import { FilterBar } from '../components/FilterBar';
import { useFilters } from '../lib/hooks/useFilters';
import { MobileDataControls } from '../components/MobileDataControls';

interface InventoryItem {
  id: string;
  type: 'product' | 'service';
  name: string;
  category_id: string;
  sku: string | null;
  description: string | null;
  quantity: number | null;
  selling_price: number;
  cost_price: number | null;
}

interface BusinessProfile {
  id: string;
  preferred_currency: string;
}

interface InventoryFilters {
  type: 'product' | 'service' | '';
  category_id: string;
  stock_status: 'in_stock' | 'low_stock' | 'out_of_stock' | '';
}

const FILTER_OPTIONS = [
  {
    key: 'type',
    label: 'Type',
    type: 'select' as const,
    options: [
      { value: 'product', label: 'Product' },
      { value: 'service', label: 'Service' }
    ]
  },
  {
    key: 'category_id',
    label: 'Category',
    type: 'select' as const,
    options: [] // Will be populated dynamically
  },
  {
    key: 'stock_status',
    label: 'Stock Status',
    type: 'select' as const,
    options: [
      { value: 'in_stock', label: 'In Stock' },
      { value: 'low_stock', label: 'Low Stock' },
      { value: 'out_of_stock', label: 'Out of Stock' }
    ]
  }
];

export function Inventory() {
  const { user, loading: authLoading } = useAuth();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [showForm, setShowForm] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();

  // Deep link from the dashboard: /inventory?new=1
  useEffect(() => {
    if (searchParams.get('new')) {
      setShowForm(true);
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile | null>(null);
  const [categories, setCategories] = useState<{ value: string; label: string }[]>([]);
  const [showFilters, setShowFilters] = useState(false);

  const {
    state: { page, perPage, search, filters, sortBy, sortDirection },
    setPage,
    setPerPage,
    setSearch,
    setFilter,
    removeFilter,
    clearFilters,
    setSort
  } = useFilters<InventoryFilters>();

  useEffect(() => {
    if (!authLoading && user) {
      loadBusinessProfile();
    }
  }, [user, authLoading]);

  useEffect(() => {
    if (businessProfile) {
      loadInventoryItems();
    }
  }, [businessProfile, page, perPage, search, filters, sortBy, sortDirection]);

  const loadBusinessProfile = async () => {
    try {
      await requireAuth();
      const { data: businesses, error: businessError } = await supabase
        .from('businesses')
        .select('id, preferred_currency')
        .eq('user_id', user?.id);

      if (businessError) throw businessError;
      if (!businesses || businesses.length === 0) {
        setLoading(false);
        return;
      }

      setBusinessProfile(businesses[0]);
      await loadCategories(businesses[0].id);
    } catch (err) {
      console.error('Error loading business profile:', err);
      toast.error('Failed to load business profile');
      setLoading(false);
    }
  };

  const loadCategories = async (businessId: string) => {
    try {
      const { data, error } = await supabase
        .from('categories')
        .select('id, name')
        .eq('business_id', businessId)
        .order('name');

      if (error) throw error;
      
      const categoryOptions = (data || []).map(category => ({
        value: category.id,
        label: category.name
      }));

      setCategories(categoryOptions);
      
      FILTER_OPTIONS[1].options = categoryOptions;
    } catch (err) {
      console.error('Error loading categories:', err);
      toast.error('Failed to load categories');
    }
  };

  const loadInventoryItems = async () => {
    if (!businessProfile) return;

    try {
      setLoading(true);

      let query = supabase
        .from('inventory_items')
        .select('*', { count: 'exact' })
        .eq('business_id', businessProfile.id);

      if (filters.type) {
        query = query.eq('type', filters.type);
      }
      if (filters.category_id) {
        query = query.eq('category_id', filters.category_id);
      }
      if (filters.stock_status) {
        switch (filters.stock_status) {
          case 'in_stock':
            query = query.gt('quantity', 5);
            break;
          case 'low_stock':
            query = query.gt('quantity', 0).lte('quantity', 5);
            break;
          case 'out_of_stock':
            query = query.eq('quantity', 0);
            break;
        }
      }

      if (search) {
        query = query.or(`name.ilike.%${search}%,sku.ilike.%${search}%,description.ilike.%${search}%`);
      }

      if (sortBy) {
        query = query.order(sortBy, { ascending: sortDirection === 'asc' });
      } else {
        query = query.order('name');
      }

      const from = (page - 1) * perPage;
      const to = from + perPage - 1;
      query = query.range(from, to);

      const { data, error, count } = await query;

      if (error) throw error;
      setItems(data || []);
      setTotalItems(count || 0);
    } catch (err) {
      console.error('Error loading inventory:', err);
      toast.error('Failed to load inventory items');
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (item: InventoryItem) => {
    setEditingItem(item);
    setShowForm(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this item?')) return;

    try {
      const { error } = await supabase
        .from('inventory_items')
        .delete()
        .eq('id', id);

      if (error) throw error;

      setItems(items.filter(item => item.id !== id));
      toast.success('Item deleted successfully');
    } catch (err) {
      console.error('Error deleting item:', err);
      toast.error('Failed to delete item');
    }
  };

  const money = (v: number) => formatMoney(v, businessProfile?.preferred_currency);
  const activeFilterCount = Object.keys(filters).length;
  const openNew = () => {
    setEditingItem(null);
    setShowForm(true);
  };

  const StockBadge = ({ item }: { item: InventoryItem }) => {
    if (item.type === 'service') return <span className="text-gray-400">—</span>;
    const q = item.quantity ?? 0;
    if (q === 0) return <Badge tone="danger" dot>Out of stock</Badge>;
    if (q <= 5) return <Badge tone="warning" dot>{q} left</Badge>;
    return <Badge tone="success" dot>{q} in stock</Badge>;
  };

  const TypeBadge = ({ type }: { type: string }) => (
    <Badge tone={type === 'product' ? 'primary' : 'neutral'}>{type === 'product' ? 'Product' : 'Service'}</Badge>
  );

  const InventoryListItem = ({ item }: { item: InventoryItem }) => (
    <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-card">
      <div className="flex items-start gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${item.type === 'product' ? 'bg-primary-50 text-primary-600' : 'bg-gray-50 text-gray-500'}`}>
          {item.type === 'product' ? <Package className="h-5 w-5" /> : <Tag className="h-5 w-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-gray-900">{item.name}</p>
          <p className="truncate text-xs text-gray-500">{item.sku ? `SKU: ${item.sku}` : item.type === 'product' ? 'Product' : 'Service'}</p>
        </div>
        <p className="tabular text-sm font-semibold text-gray-900">{money(item.selling_price)}</p>
      </div>
      {item.description && <p className="mt-3 line-clamp-2 text-sm text-gray-600">{item.description}</p>}
      <div className="mt-3 flex items-center justify-between border-t border-gray-100 pt-3">
        <StockBadge item={item} />
        <div className="flex gap-1">
          <IconButton icon={Pencil} label="Edit item" size="sm" tone="primary" onClick={() => handleEdit(item)} />
          <IconButton icon={Trash2} label="Delete item" size="sm" tone="danger" onClick={() => handleDelete(item.id)} />
        </div>
      </div>
    </div>
  );

  if (!businessProfile) {
    if (loading) return <PageLoader />;
    return (
      <Card>
        <EmptyState
          title="No business profile"
          description="Please set up your business profile first."
          action={<ButtonLink to="/settings">Go to settings</ButtonLink>}
        />
      </Card>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        title="Inventory"
        description="Manage your products, services and stock levels."
        actions={
          <Button icon={Plus} onClick={openNew} className="hidden sm:inline-flex">
            Add item
          </Button>
        }
      />

      {/* Mobile toolbar */}
      <div className="space-y-3 sm:hidden">
        <Button icon={Plus} fullWidth onClick={openNew}>Add item</Button>
        <div className="flex gap-2">
          <SearchInput value={search} onChange={setSearch} placeholder="Search inventory…" className="flex-1" />
          <Button variant="secondary" icon={Filter} onClick={() => setShowFilters(true)} className="relative shrink-0 px-3" aria-label="Filters">
            {activeFilterCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-primary-600 px-1 text-[10px] font-semibold text-white">
                {activeFilterCount}
              </span>
            )}
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="hidden sm:block">
        <FilterBar
          filters={filters}
          options={FILTER_OPTIONS}
          onFilterChange={setFilter}
          onFilterRemove={removeFilter}
          onFiltersClear={clearFilters}
        />
      </div>

      {/* Mobile Inventory List */}
      <div className="space-y-3 sm:hidden">
        {loading ? (
          [...Array(3)].map((_, i) => (
            <div key={i} className="rounded-2xl border border-gray-100 bg-white p-4 shadow-card">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="mt-2 h-3 w-1/3" />
              <Skeleton className="mt-4 h-3 w-full" />
            </div>
          ))
        ) : items.length === 0 ? (
          <Card>
            <EmptyState icon={Package} title="No items found" description="Add your first product or service." />
          </Card>
        ) : (
          items.map(item => <InventoryListItem key={item.id} item={item} />)
        )}

        <MobileDataControls
          totalItems={totalItems}
          page={page}
          perPage={perPage}
          onPageChange={setPage}
          onPerPageChange={setPerPage}
        />
      </div>

      {/* Desktop Data Table */}
      <div className="hidden sm:block">
        <DataTable
          data={items}
          columns={[
            {
              key: 'name',
              title: 'Name',
              sortable: true,
              render: (value: string, item: InventoryItem) => (
                <div className="flex items-center gap-3">
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${item.type === 'product' ? 'bg-primary-50 text-primary-600' : 'bg-gray-50 text-gray-500'}`}>
                    {item.type === 'product' ? <Package className="h-4 w-4" /> : <Tag className="h-4 w-4" />}
                  </span>
                  <span className="font-medium text-gray-900">{value}</span>
                </div>
              )
            },
            {
              key: 'type',
              title: 'Type',
              sortable: true,
              render: (value: string) => <TypeBadge type={value} />
            },
            {
              key: 'category_id',
              title: 'Category',
              render: (value: string) => {
                const category = categories.find(c => c.value === value);
                return category?.label || '—';
              }
            },
            {
              key: 'sku',
              title: 'SKU',
              render: (value: string | null) => value ? <span className="font-mono text-xs text-gray-600">{value}</span> : '—'
            },
            {
              key: 'quantity',
              title: 'Stock',
              sortable: true,
              render: (_: number | null, item: InventoryItem) => <StockBadge item={item} />
            },
            {
              key: 'selling_price',
              title: 'Selling price',
              sortable: true,
              align: 'right' as const,
              render: (value: number) => <span className="tabular font-semibold text-gray-900">{money(value)}</span>
            },
            {
              key: 'cost_price',
              title: 'Cost price',
              sortable: true,
              align: 'right' as const,
              render: (value: number | null) => <span className="tabular">{value ? money(value) : '—'}</span>
            },
            {
              key: 'id',
              title: 'Actions',
              render: (_: string, item: InventoryItem) => (
                <div className="flex justify-end gap-1">
                  <IconButton icon={Pencil} label="Edit item" size="sm" tone="primary" onClick={() => handleEdit(item)} />
                  <IconButton icon={Trash2} label="Delete item" size="sm" tone="danger" onClick={() => handleDelete(item.id)} />
                </div>
              )
            }
          ]}
          totalItems={totalItems}
          page={page}
          perPage={perPage}
          search={search}
          sortBy={sortBy}
          sortDirection={sortDirection}
          onPageChange={setPage}
          onPerPageChange={setPerPage}
          onSearchChange={setSearch}
          onSort={setSort}
          searchPlaceholder="Search name, SKU or description…"
          loading={loading}
          emptyTitle="No items found"
          emptyDescription="Add a product or service, or adjust your filters."
        />
      </div>

      {/* Form Modal */}
      <Modal
        open={showForm}
        onClose={() => {
          setShowForm(false);
          setEditingItem(null);
        }}
        size="lg"
      >
        <InventoryForm
          editItem={editingItem || undefined}
          onClose={() => {
            setShowForm(false);
            setEditingItem(null);
          }}
          onSuccess={() => {
            setShowForm(false);
            setEditingItem(null);
            loadInventoryItems();
          }}
        />
      </Modal>

      {/* Mobile Filters Sheet */}
      <Modal
        open={showFilters}
        onClose={() => setShowFilters(false)}
        title="Filters"
        footer={<Button fullWidth onClick={() => setShowFilters(false)}>Show results</Button>}
      >
        <FilterBar
          bare
          filters={filters}
          options={FILTER_OPTIONS}
          onFilterChange={setFilter}
          onFilterRemove={removeFilter}
          onFiltersClear={clearFilters}
        />
      </Modal>
    </div>
  );
}

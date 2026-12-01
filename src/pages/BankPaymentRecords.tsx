import React, { useState, useEffect } from 'react';
import { Trash2, ArrowRight, ArrowDownRight, ArrowUpRight, Filter, Landmark } from '../components/ui/icons';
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
  buttonClass,
} from '../components/ui';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { formatMoney } from '../lib/format';
import { DataTable } from '../components/DataTable';
import { FilterBar } from '../components/FilterBar';
import { useFilters } from '../lib/hooks/useFilters';
import { getDateQueryBounds } from '../lib/dateRanges';
import type { DateRangeFilterValue } from '../lib/dateRanges';
import { MobileDataControls } from '../components/MobileDataControls';
import { BankStatementUpload } from '../components/BankStatementUpload';
import { InventoryForm } from '../components/InventoryForm';
import { TransactionForm } from '../components/TransactionForm';

interface BankPaymentRecord {
  id: string;
  business_id: string;
  date: string;
  type: 'money-in' | 'money-out';
  description: string;
  amount: number;
  beneficiary_name: string | null;
  transaction_id: string | null;
  processed: boolean;
}

interface TransactionFilters {
  type: 'money-in' | 'money-out' | '';
  date_range: DateRangeFilterValue;
}

const FILTER_OPTIONS = [
  {
    key: 'type',
    label: 'Type',
    type: 'select' as const,
    options: [
      { value: 'money-in', label: 'Money In' },
      { value: 'money-out', label: 'Money Out' }
    ]
  },
  {
    key: 'date_range',
    label: 'Date Range',
    type: 'dateRange' as const
  }
];

export function BankPaymentRecords() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [records, setRecords] = useState<BankPaymentRecord[]>([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [businessProfile, setBusinessProfile] = useState<{ id: string; preferred_currency: string } | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [showInventoryForm, setShowInventoryForm] = useState(false);
  const [showTransactionForm, setShowTransactionForm] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<BankPaymentRecord | null>(null);
  const [createdItem, setCreatedItem] = useState<any>(null);

  const {
    state: { page, perPage, search, filters, sortBy, sortDirection },
    setPage,
    setPerPage,
    setSearch,
    setFilter,
    removeFilter,
    clearFilters,
    setSort
  } = useFilters<TransactionFilters>();

  useEffect(() => {
    if (user) {
      loadBusinessProfile();
    }
  }, [user]);

  useEffect(() => {
    if (businessProfile) {
      loadRecords();
    }
  }, [businessProfile, page, perPage, search, filters, sortBy, sortDirection]);

  const loadBusinessProfile = async () => {
    try {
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
    } catch (err) {
      console.error('Error loading business profile:', err);
      toast.error('Failed to load business profile');
      setLoading(false);
    }
  };

  const loadRecords = async () => {
    if (!businessProfile) return;

    try {
      setLoading(true);

      let query = supabase
        .from('bank_payment_records')
        .select('*', { count: 'exact' })
        .eq('business_id', businessProfile.id)
        .eq('processed', false); // Only show unprocessed records

      if (filters.type) {
        query = query.eq('type', filters.type);
      }
      const dateBounds = getDateQueryBounds(filters.date_range);
      if (dateBounds?.from) {
        query = query.gte('date', dateBounds.from);
      }
      if (dateBounds?.to) {
        query = query.lt('date', dateBounds.to);
      }

      if (search) {
        query = query.or(`description.ilike.%${search}%,beneficiary_name.ilike.%${search}%`);
      }

      if (sortBy) {
        query = query.order(sortBy, { ascending: sortDirection === 'asc' });
      } else {
        query = query.order('date', { ascending: false });
      }

      const from = (page - 1) * perPage;
      const to = from + perPage - 1;
      query = query.range(from, to);

      const { data, error, count } = await query;

      if (error) throw error;
      setRecords(data || []);
      setTotalRecords(count || 0);
    } catch (err) {
      console.error('Error loading records:', err);
      toast.error('Failed to load bank payment records');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateTransaction = (record: BankPaymentRecord) => {
    setSelectedRecord(record);
    // Always create an inventory item first, then go directly to transaction form
    setShowInventoryForm(true);
  };

  const handleInventorySuccess = (item: any) => {
    setCreatedItem(item);
    setShowInventoryForm(false);
    // Directly show transaction form with pre-populated data
    setShowTransactionForm(true);
  };

  const handleTransactionSuccess = async () => {
    if (!selectedRecord) return;

    try {
      // Mark the bank payment record as processed
      const { error } = await supabase
        .from('bank_payment_records')
        .update({
          processed: true
        })
        .eq('id', selectedRecord.id);

      if (error) throw error;

      setShowTransactionForm(false);
      setSelectedRecord(null);
      setCreatedItem(null);
      loadRecords();
      toast.success('Transaction created and bank record updated');
    } catch (err) {
      console.error('Error updating bank payment record:', err);
      toast.error('Failed to update bank payment record');
    }
  };

  const handleDelete = async (record: BankPaymentRecord) => {
    if (!confirm('Are you sure you want to delete this record?')) return;

    try {
      const { error } = await supabase
        .from('bank_payment_records')
        .delete()
        .eq('id', record.id);

      if (error) throw error;

      setRecords(records.filter(r => r.id !== record.id));
      setTotalRecords(prev => prev - 1);
      toast.success('Record deleted successfully');
    } catch (err) {
      console.error('Error deleting record:', err);
      toast.error('Failed to delete record');
    }
  };

  const money = (v: number) => formatMoney(v, businessProfile?.preferred_currency);
  const activeFilterCount = Object.keys(filters).length;

  const FlowBadge = ({ type }: { type: string }) => (
    <Badge tone={type === 'money-in' ? 'success' : 'danger'} dot>
      {type === 'money-in' ? 'Money in' : 'Money out'}
    </Badge>
  );

  const RecordListItem = ({ record }: { record: BankPaymentRecord }) => (
    <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-card">
      <div className="flex items-start gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${record.type === 'money-in' ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`}>
          {record.type === 'money-in' ? <ArrowDownRight className="h-5 w-5" /> : <ArrowUpRight className="h-5 w-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-gray-900">{record.beneficiary_name || 'N/A'}</p>
          <p className="text-xs text-gray-500">{format(new Date(record.date), 'MMM d, yyyy')}</p>
        </div>
        <p className={`tabular text-sm font-semibold ${record.type === 'money-in' ? 'text-emerald-600' : 'text-gray-900'}`}>
          {record.type === 'money-in' ? '+' : '−'}{money(record.amount)}
        </p>
      </div>
      {record.description && <p className="mt-3 line-clamp-2 text-sm text-gray-600">{record.description}</p>}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-gray-100 pt-3">
        <Button variant="soft" size="sm" iconRight={ArrowRight} onClick={() => handleCreateTransaction(record)}>
          Create {record.type === 'money-in' ? 'sale' : 'expense'}
        </Button>
        <IconButton icon={Trash2} label="Delete record" size="sm" tone="danger" onClick={() => handleDelete(record)} />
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
        title="Bank Records"
        description="Upload bank statements to track money movement and turn records into sales and expenses."
        actions={
          <div className="hidden sm:block">
            <BankStatementUpload
              businessId={businessProfile.id}
              onSuccess={loadRecords}
              className={buttonClass('primary', 'md', 'mb-0 cursor-pointer')}
            />
          </div>
        }
      />

      {/* Mobile toolbar */}
      <div className="space-y-3 sm:hidden">
        <BankStatementUpload
          businessId={businessProfile.id}
          onSuccess={loadRecords}
          className={buttonClass('primary', 'md', 'mb-0 w-full cursor-pointer')}
          showDownloadButton={false}
        />
        <div className="flex gap-2">
          <SearchInput value={search} onChange={setSearch} placeholder="Search records…" className="flex-1" />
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

      {/* Mobile Record List */}
      <div className="space-y-3 sm:hidden">
        {loading ? (
          [...Array(3)].map((_, i) => (
            <div key={i} className="rounded-2xl border border-gray-100 bg-white p-4 shadow-card">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="mt-2 h-3 w-1/3" />
              <Skeleton className="mt-4 h-3 w-full" />
            </div>
          ))
        ) : records.length === 0 ? (
          <Card>
            <EmptyState icon={Landmark} title="No records yet" description="Upload a bank statement (CSV, Excel or PDF) to get started." />
          </Card>
        ) : (
          records.map(record => <RecordListItem key={record.id} record={record} />)
        )}

        <MobileDataControls
          totalItems={totalRecords}
          page={page}
          perPage={perPage}
          onPageChange={setPage}
          onPerPageChange={setPerPage}
        />
      </div>

      {/* Desktop Data Table */}
      <div className="hidden sm:block">
        <DataTable
          data={records}
          columns={[
            {
              key: 'date',
              title: 'Date',
              sortable: true,
              render: (value: string) => format(new Date(value), 'MMM d, yyyy')
            },
            {
              key: 'type',
              title: 'Type',
              sortable: true,
              render: (value: string) => <FlowBadge type={value} />
            },
            {
              key: 'beneficiary_name',
              title: 'Beneficiary / Recipient',
              render: (value: string | null) => <span className="font-medium text-gray-900">{value || 'N/A'}</span>
            },
            {
              key: 'description',
              title: 'Description',
              render: (value: string) => <div className="max-w-[16rem] truncate">{value || 'N/A'}</div>
            },
            {
              key: 'amount',
              title: 'Amount',
              sortable: true,
              align: 'right' as const,
              render: (value: number, record: BankPaymentRecord) => (
                <span className={`tabular font-semibold ${record.type === 'money-in' ? 'text-emerald-600' : 'text-gray-900'}`}>
                  {record.type === 'money-in' ? '+' : '−'}{money(value)}
                </span>
              )
            },
            {
              key: 'id',
              title: 'Actions',
              render: (_: string, record: BankPaymentRecord) => (
                <div className="flex items-center justify-end gap-1">
                  <Button variant="soft" size="sm" iconRight={ArrowRight} onClick={() => handleCreateTransaction(record)}>
                    Create {record.type === 'money-in' ? 'sale' : 'expense'}
                  </Button>
                  <IconButton icon={Trash2} label="Delete record" size="sm" tone="danger" onClick={() => handleDelete(record)} />
                </div>
              )
            }
          ]}
          totalItems={totalRecords}
          page={page}
          perPage={perPage}
          search={search}
          sortBy={sortBy}
          sortDirection={sortDirection}
          onPageChange={setPage}
          onPerPageChange={setPerPage}
          onSearchChange={setSearch}
          onSort={setSort}
          searchPlaceholder="Search records…"
          loading={loading}
          emptyTitle="No records yet"
          emptyDescription="Upload a bank statement (CSV, Excel or PDF) to get started."
        />
      </div>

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

      {/* Inventory Form Modal */}
      <Modal
        open={showInventoryForm && !!selectedRecord}
        onClose={() => {
          setShowInventoryForm(false);
          setSelectedRecord(null);
        }}
        size="lg"
      >
        {selectedRecord && (
          <InventoryForm
            onClose={() => {
              setShowInventoryForm(false);
              setSelectedRecord(null);
            }}
            onSuccess={handleInventorySuccess}
            initialData={{
              name: selectedRecord.description,
              type: 'service',
              selling_price: selectedRecord.amount
            }}
          />
        )}
      </Modal>

      {/* Transaction Form Modal */}
      <Modal
        open={showTransactionForm && !!selectedRecord}
        onClose={() => {
          setShowTransactionForm(false);
          setSelectedRecord(null);
          setCreatedItem(null);
        }}
        size="xl"
      >
        {selectedRecord && (
          <TransactionForm
            type={selectedRecord.type === 'money-in' ? 'sale' : 'expense'}
            onClose={() => {
              setShowTransactionForm(false);
              setSelectedRecord(null);
              setCreatedItem(null);
            }}
            onSuccess={handleTransactionSuccess}
            initialData={{
              date: format(new Date(selectedRecord.date), 'yyyy-MM-dd'),
              items: createdItem ? [{
                ...createdItem,
                quantity_selected: 1,
                subtotal: createdItem.selling_price
              }] : [],
              contact_name: selectedRecord.beneficiary_name,
              payment_method: 'bank_transfer',
              payment_status: 'paid',
              amount_paid: selectedRecord.amount,
              skipItemSelection: true
            }}
          />
        )}
      </Modal>
    </div>
  );
}

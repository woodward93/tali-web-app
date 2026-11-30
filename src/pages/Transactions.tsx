import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Pencil, Trash2, FileDown, Filter, Receipt, Wallet } from '../components/ui/icons';
import {
  Avatar,
  Button,
  ButtonLink,
  Card,
  DropdownMenu,
  EmptyState,
  IconButton,
  Modal,
  PageHeader,
  PageLoader,
  SearchInput,
  Skeleton,
  StatusBadge,
} from '../components/ui';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { TransactionForm } from '../components/TransactionForm';
import { formatMoney, ilikeContains, quotePostgrestValue } from '../lib/format';
import { DataTable } from '../components/DataTable';
import { FilterBar } from '../components/FilterBar';
import { useFilters } from '../lib/hooks/useFilters';
import { getDateQueryBounds } from '../lib/dateRanges';
import type { DateRangeFilterValue } from '../lib/dateRanges';
import { exportToCSV, exportToExcel } from '../lib/export';
import { MobileDataControls } from '../components/MobileDataControls';
import type { Transaction, TransactionType } from '../types';

interface TransactionFilters {
  type: TransactionType | '';
  payment_status: string;
  payment_method: string;
  date_range: DateRangeFilterValue;
}

const FILTER_OPTIONS = [
  {
    key: 'type',
    label: 'Type',
    type: 'select' as const,
    options: [
      { value: 'sale', label: 'Sale' },
      { value: 'expense', label: 'Expense' }
    ]
  },
  {
    key: 'payment_status',
    label: 'Payment Status',
    type: 'select' as const,
    options: [
      { value: 'paid', label: 'Paid' },
      { value: 'partially_paid', label: 'Partially Paid' },
      { value: 'unpaid', label: 'Unpaid' }
    ]
  },
  {
    key: 'payment_method',
    label: 'Payment Method',
    type: 'select' as const,
    options: [
      { value: 'cash', label: 'Cash' },
      { value: 'card', label: 'Card' },
      { value: 'bank_transfer', label: 'Bank Transfer' },
      { value: 'mobile_money', label: 'Mobile Money' }
    ]
  },
  {
    key: 'date_range',
    label: 'Date Range',
    type: 'dateRange' as const
  }
];

export function Transactions() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [totalTransactions, setTotalTransactions] = useState(0);
  const [showForm, setShowForm] = useState(false);
  const [transactionType, setTransactionType] = useState<TransactionType>('sale');
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [businessProfile, setBusinessProfile] = useState<{ id: string; preferred_currency: string } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [showMobileExportMenu, setShowMobileExportMenu] = useState(false);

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

  const [searchParams, setSearchParams] = useSearchParams();

  useEffect(() => {
    if (user) {
      loadBusinessProfile();
    }
  }, [user]);

  // Deep links from the dashboard: /transactions?new=sale|expense
  useEffect(() => {
    const requested = searchParams.get('new');
    if (requested === 'sale' || requested === 'expense') {
      handleNewTransaction(requested);
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
    if (businessProfile) {
      loadTransactions();
    }
  }, [businessProfile, page, perPage, search, filters, sortBy, sortDirection]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest('.export-menu')) {
        setShowExportMenu(false);
        setShowMobileExportMenu(false);
      }
    };

    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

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

  const loadTransactions = async () => {
    if (!businessProfile) return;

    try {
      setLoading(true);

      const searchTerm = search.trim();
      const pattern = searchTerm ? ilikeContains(searchTerm) : '';

      // Search matches the contact name OR any item name. PostgREST can't OR a
      // joined table's column with the row's own columns, so contacts whose
      // name matches are looked up first and then matched by contact_id.
      let contactIds: string[] = [];
      if (searchTerm) {
        const { data: matchingContacts, error: contactsError } = await supabase
          .from('contacts')
          .select('id')
          .eq('business_id', businessProfile.id)
          .ilike('name', pattern);
        if (contactsError) throw contactsError;
        contactIds = (matchingContacts || []).map((c: { id: string }) => c.id);
      }

      const runQuery = async (searchItems: boolean) => {
        let query = supabase
          .from('transactions')
          .select(`*, contact:contacts(name)`, { count: 'exact' })
          .eq('business_id', businessProfile.id);

        if (searchTerm) {
          const conditions: string[] = [];
          // `item_names` is a generated column (see the transaction_item_search migration)
          if (searchItems) conditions.push(`item_names.ilike.${quotePostgrestValue(pattern)}`);
          if (contactIds.length) conditions.push(`contact_id.in.(${contactIds.join(',')})`);
          if (conditions.length === 0) return { data: [], error: null, count: 0 };
          query = query.or(conditions.join(','));
        }

        if (filters.type) {
          query = query.eq('type', filters.type);
        }
        if (filters.payment_status) {
          query = query.eq('payment_status', filters.payment_status);
        }
        if (filters.payment_method) {
          query = query.eq('payment_method', filters.payment_method);
        }
        const dateBounds = getDateQueryBounds(filters.date_range);
        if (dateBounds?.from) {
          query = query.gte('date', dateBounds.from);
        }
        if (dateBounds?.to) {
          query = query.lt('date', dateBounds.to);
        }

        if (sortBy) {
          query = query.order(sortBy, { ascending: sortDirection === 'asc' });
        } else {
          query = query.order('date', { ascending: false });
        }

        const from = (page - 1) * perPage;
        return query.range(from, from + perPage - 1);
      };

      let { data, error, count } = await runQuery(true);

      // If the item-search column hasn't been added to the database yet
      // (migration not applied), fall back to searching contacts only.
      if (error && searchTerm && /item_names/.test(`${error.message} ${error.details ?? ''}`)) {
        console.warn('item_names column missing; searching by contact only. Apply the transaction_item_search migration.');
        ({ data, error, count } = await runQuery(false));
      }

      if (error) throw error;
      setTransactions(data || []);
      setTotalTransactions(count || 0);
    } catch (err) {
      console.error('Error loading transactions:', err);
      toast.error('Failed to load transactions');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this transaction? This will also delete any associated receipts or invoices.')) return;

    try {
      // First delete associated receipts and invoices
      const { error: receiptError } = await supabase
        .from('receipts_invoices')
        .delete()
        .eq('transaction_id', id);

      if (receiptError) {
        throw new Error('Failed to delete associated receipts and invoices');
      }

      // Then delete the transaction
      const { error: transactionError } = await supabase
        .from('transactions')
        .delete()
        .eq('id', id);

      if (transactionError) throw transactionError;

      setTransactions(transactions.filter(t => t.id !== id));
      toast.success('Transaction and associated records deleted successfully');
    } catch (err) {
      console.error('Error deleting transaction:', err);
      toast.error('Failed to delete transaction and associated records');
    }
  };

  const handleNewTransaction = (type: TransactionType) => {
    setTransactionType(type);
    setEditingTransaction(null);
    setShowForm(true);
  };

  const handleEdit = (transaction: Transaction) => {
    setTransactionType(transaction.type);
    setEditingTransaction(transaction);
    setShowForm(true);
  };

  const handleTransactionSuccess = async () => {
    setShowForm(false);
    setEditingTransaction(null);
    await loadTransactions();
  };

  const handleExport = async (format: 'csv' | 'excel') => {
    if (!businessProfile) return;

    try {
      setExporting(true);
      setShowExportMenu(false);
      setShowMobileExportMenu(false);

      const { data, error } = await supabase
        .from('transactions')
        .select(`
          *,
          contact:contacts(name)
        `)
        .eq('business_id', businessProfile.id)
        .order('date', { ascending: false });

      if (error) throw error;

      if (format === 'csv') {
        exportToCSV(data, businessProfile.preferred_currency);
      } else {
        exportToExcel(data, businessProfile.preferred_currency);
      }

      toast.success(`Transactions exported to ${format.toUpperCase()} successfully`);
    } catch (err) {
      console.error('Error exporting transactions:', err);
      toast.error('Failed to export transactions');
    } finally {
      setExporting(false);
    }
  };

  const money = (v: number) => formatMoney(v, businessProfile?.preferred_currency);
  const activeFilterCount = Object.keys(filters).length;

  const columns = [
    {
      key: 'date',
      title: 'Date',
      sortable: true,
      render: (value: string) => format(new Date(value), 'MMM d, yyyy')
    },
    {
      key: 'contact',
      title: 'Contact',
      render: (value: { name: string }) => (
        <div className="flex items-center gap-3">
          <Avatar name={value?.name || 'N/A'} size="sm" />
          <span className="font-medium text-gray-900">{value?.name || 'N/A'}</span>
        </div>
      )
    },
    {
      key: 'type',
      title: 'Type',
      sortable: true,
      render: (value: TransactionType) => (
        <StatusBadge status={value} label={value === 'sale' ? 'Sale' : 'Expense'} />
      )
    },
    {
      key: 'items',
      title: 'Items',
      render: (items: Transaction['items']) => (
        <div className="max-w-[14rem] truncate">
          {items.map(item => item.name).join(', ')}
        </div>
      )
    },
    {
      key: 'total',
      title: 'Total',
      sortable: true,
      align: 'right' as const,
      render: (value: number) => <span className="tabular font-semibold text-gray-900">{money(value)}</span>
    },
    {
      key: 'amount_paid',
      title: 'Paid',
      sortable: true,
      align: 'right' as const,
      render: (value: number) => <span className="tabular">{money(value)}</span>
    },
    {
      key: 'balance',
      title: 'Balance',
      sortable: true,
      align: 'right' as const,
      render: (value: number) => (
        <span className={`tabular ${value > 0 ? 'font-medium text-red-600' : ''}`}>{money(value)}</span>
      )
    },
    {
      key: 'payment_status',
      title: 'Status',
      sortable: true,
      render: (value: string) => <StatusBadge status={value} />
    },
    {
      key: 'id',
      title: 'Actions',
      render: (_: string, item: Transaction) => (
        <div className="flex justify-end gap-1">
          <IconButton icon={Pencil} label="Edit transaction" size="sm" tone="primary" onClick={() => handleEdit(item)} />
          <IconButton icon={Trash2} label="Delete transaction" size="sm" tone="danger" onClick={() => handleDelete(item.id)} />
        </div>
      )
    }
  ];

  const TransactionListItem = ({ transaction }: { transaction: Transaction }) => {
    const balance = transaction.total - (transaction.amount_paid || 0);
    return (
    <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-card">
      <div className="flex items-start gap-3">
        <Avatar name={transaction.contact?.name || 'N/A'} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-gray-900">{transaction.contact?.name || 'N/A'}</p>
          <p className="text-xs text-gray-500">
            {format(new Date(transaction.date), 'MMM d, yyyy')} · {transaction.type === 'sale' ? 'Sale' : 'Expense'}
          </p>
        </div>
        <div className="text-right">
          <p className={`tabular text-sm font-semibold ${transaction.type === 'expense' ? 'text-red-600' : 'text-gray-900'}`}>
            {transaction.type === 'expense' ? '−' : ''}{money(transaction.total)}
          </p>
          <StatusBadge status={transaction.payment_status} />
        </div>
      </div>
      <p className="mt-3 line-clamp-1 text-sm text-gray-600">
        {transaction.items.map(item => item.name).join(', ')}
      </p>
      <div className="mt-3 flex items-center justify-between border-t border-gray-100 pt-3">
        <span className="text-xs text-gray-500">
          {balance > 0 ? <>Balance <span className="tabular font-medium text-red-600">{money(balance)}</span></> : 'Fully paid'}
        </span>
        <div className="flex gap-1">
          <IconButton icon={Pencil} label="Edit transaction" size="sm" tone="primary" onClick={() => handleEdit(transaction)} />
          <IconButton icon={Trash2} label="Delete transaction" size="sm" tone="danger" onClick={() => handleDelete(transaction.id)} />
        </div>
      </div>
    </div>
    );
  };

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

  const exportMenu = (
    <DropdownMenu
      trigger={
        <Button variant="secondary" icon={FileDown} loading={exporting}>
          Export
        </Button>
      }
      items={[
        { label: 'Export as CSV', icon: FileDown, onClick: () => handleExport('csv') },
        { label: 'Export as Excel', icon: FileDown, onClick: () => handleExport('excel') },
      ]}
    />
  );

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        title="Transactions"
        description="Record and track your sales, expenses and payments."
        actions={
          <>
            <div className="hidden sm:block">{exportMenu}</div>
            <Button variant="secondary" icon={Wallet} onClick={() => handleNewTransaction('expense')} className="hidden sm:inline-flex">
              New expense
            </Button>
            <Button icon={Plus} onClick={() => handleNewTransaction('sale')} className="hidden sm:inline-flex">
              New sale
            </Button>
          </>
        }
      />

      {/* Mobile toolbar */}
      <div className="space-y-3 sm:hidden">
        <div className="grid grid-cols-2 gap-2">
          <Button icon={Plus} onClick={() => handleNewTransaction('sale')}>New sale</Button>
          <Button variant="secondary" icon={Wallet} onClick={() => handleNewTransaction('expense')}>New expense</Button>
        </div>
        <div className="flex gap-2">
          <SearchInput value={search} onChange={setSearch} placeholder="Search by contact or item…" className="flex-1" />
          <Button variant="secondary" icon={Filter} onClick={() => setShowFilters(true)} className="relative shrink-0 px-3">
            {activeFilterCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-primary-600 px-1 text-[10px] font-semibold text-white">
                {activeFilterCount}
              </span>
            )}
          </Button>
          {exportMenu}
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

      {/* Mobile Transaction List */}
      <div className="space-y-3 sm:hidden">
        {loading ? (
          [...Array(3)].map((_, i) => (
            <div key={i} className="rounded-2xl border border-gray-100 bg-white p-4 shadow-card">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="mt-2 h-3 w-1/2" />
              <Skeleton className="mt-4 h-3 w-full" />
            </div>
          ))
        ) : transactions.length === 0 ? (
          <Card>
            <EmptyState
              icon={Receipt}
              title="No transactions found"
              description="Record a sale or expense to get started."
            />
          </Card>
        ) : (
          transactions.map(transaction => (
            <TransactionListItem key={transaction.id} transaction={transaction} />
          ))
        )}

        <MobileDataControls
          totalItems={totalTransactions}
          page={page}
          perPage={perPage}
          onPageChange={setPage}
          onPerPageChange={setPerPage}
        />
      </div>

      {/* Desktop Data Table */}
      <div className="hidden sm:block">
        <DataTable
          data={transactions}
          columns={columns}
          totalItems={totalTransactions}
          page={page}
          perPage={perPage}
          search={search}
          sortBy={sortBy}
          sortDirection={sortDirection}
          onPageChange={setPage}
          onPerPageChange={setPerPage}
          onSearchChange={setSearch}
          onSort={setSort}
          searchPlaceholder="Search by contact or item…"
          loading={loading}
          emptyTitle="No transactions found"
          emptyDescription="Record a sale or expense, or adjust your filters."
        />
      </div>

      {/* Transaction Form Modal */}
      <Modal
        open={showForm}
        onClose={() => {
          setShowForm(false);
          setEditingTransaction(null);
        }}
        size="xl"
      >
        <TransactionForm
          type={transactionType}
          editTransaction={editingTransaction || undefined}
          onClose={() => {
            setShowForm(false);
            setEditingTransaction(null);
          }}
          onSuccess={handleTransactionSuccess}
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

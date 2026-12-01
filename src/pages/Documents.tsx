import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Send, Loader2, Filter, FileText, Receipt } from '../components/ui/icons';
import {
  Avatar,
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
  StatusBadge,
} from '../components/ui';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { formatCurrency, formatMoney, ilikeContains } from '../lib/format';
import { generatePDF } from '../lib/pdf';
import { DataTable } from '../components/DataTable';
import { FilterBar } from '../components/FilterBar';
import { useFilters } from '../lib/hooks/useFilters';
import { getDateQueryBounds } from '../lib/dateRanges';
import type { DateRangeFilterValue } from '../lib/dateRanges';
import { MobileDataControls } from '../components/MobileDataControls';
import type { Transaction } from '../types';

interface BusinessProfile {
  id: string;
  name: string;
  logo_url: string | null;
  address: string | null;
  preferred_currency: string;
}

interface ReceiptInvoice {
  id: string;
  transaction_id: string;
  type: 'receipt' | 'invoice';
  status: 'draft' | 'sent' | 'viewed';
  sent_at: string | null;
  viewed_at: string | null;
  created_at: string;
  pdf_url: string | null;
  transaction: Transaction;
}

interface DocumentFilters {
  type: 'receipt' | 'invoice' | '';
  status: 'draft' | 'sent' | 'viewed' | '';
  date_range: DateRangeFilterValue;
}

interface DocumentPreviewProps {
  transaction: Transaction;
  business: BusinessProfile;
  onClose?: () => void;
  onSave?: () => Promise<void>;
  hideCloseButton?: boolean;
}

const FILTER_OPTIONS = [
  {
    key: 'type',
    label: 'Type',
    type: 'select' as const,
    options: [
      { value: 'receipt', label: 'Receipt' },
      { value: 'invoice', label: 'Invoice' }
    ]
  },
  {
    key: 'status',
    label: 'Status',
    type: 'select' as const,
    options: [
      { value: 'draft', label: 'Draft' },
      { value: 'sent', label: 'Sent' },
      { value: 'viewed', label: 'Viewed' }
    ]
  },
  {
    key: 'date_range',
    label: 'Date Range',
    type: 'dateRange' as const
  }
];

function DocumentPreview({ transaction, business, onClose, onSave, hideCloseButton }: DocumentPreviewProps) {
  const documentType = transaction.payment_status === 'paid' ? 'Receipt' : 'Invoice';
  const [saving, setSaving] = useState(false);
  const cur = business.preferred_currency;
  const balance = transaction.total - (transaction.amount_paid || 0);

  return (
    <div>
      <div className="mx-auto max-w-2xl overflow-hidden rounded-2xl border border-gray-100 bg-white" id="document-preview">
        <div className="h-1.5 bg-primary-600" />
        <div className="p-6 sm:p-10">
          {/* Header */}
          <div className="flex flex-col-reverse gap-6 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-center gap-4">
              {business.logo_url ? (
                <img
                  src={business.logo_url}
                  alt={`${business.name} logo`}
                  className="h-14 w-14 rounded-xl object-contain"
                />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-primary-50">
                  <span className="text-xl font-semibold text-primary-700">{business.name.charAt(0)}</span>
                </div>
              )}
              <div>
                <p className="text-lg font-semibold text-gray-900">{business.name}</p>
                {business.address && <p className="text-sm text-gray-500">{business.address}</p>}
              </div>
            </div>
            <div className="sm:text-right">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary-600">{documentType}</p>
              <p className="mt-1 text-sm text-gray-500">
                {format(new Date(transaction.date), 'MMMM d, yyyy')}
              </p>
            </div>
          </div>

          {/* Parties */}
          <div className="mt-8 grid grid-cols-2 gap-4 rounded-xl bg-gray-50 p-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Billed to</p>
              <p className="mt-1 text-sm font-semibold text-gray-900">{transaction.contact?.name}</p>
              {transaction.contact?.phone && transaction.contact.phone.trim() && (
                <p className="text-sm text-gray-600">{transaction.contact.phone}</p>
              )}
            </div>
            <div className="text-right">
              <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                {transaction.payment_status === 'paid' ? 'Amount paid' : 'Balance due'}
              </p>
              <p className={`mt-1 text-lg font-semibold ${transaction.payment_status === 'paid' ? 'text-gray-900' : 'text-red-600'}`}>
                {formatCurrency(transaction.payment_status === 'paid' ? transaction.total : balance, cur)}
              </p>
            </div>
          </div>

          {/* Items */}
          <table className="mt-8 w-full divide-y-0">
            <thead className="bg-transparent">
              <tr className="border-b border-gray-200">
                <th className="px-0 py-2 text-left text-xs font-medium uppercase tracking-wide text-gray-500">Item</th>
                <th className="px-0 py-2 text-right text-xs font-medium uppercase tracking-wide text-gray-500">Qty</th>
                <th className="px-0 py-2 text-right text-xs font-medium uppercase tracking-wide text-gray-500">Price</th>
                <th className="px-0 py-2 text-right text-xs font-medium uppercase tracking-wide text-gray-500">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {transaction.items.map((item, index) => (
                <tr key={index}>
                  <td className="whitespace-normal px-0 py-3 text-sm font-medium text-gray-900">{item.name}</td>
                  <td className="px-0 py-3 text-right text-sm text-gray-600">{item.quantity_selected}</td>
                  <td className="px-0 py-3 text-right text-sm text-gray-600">
                    {formatCurrency(item.selling_price, cur)}
                  </td>
                  <td className="px-0 py-3 text-right text-sm font-medium text-gray-900">
                    {formatCurrency(item.subtotal, cur)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Summary */}
          <div className="ml-auto mt-4 w-full space-y-2 border-t border-gray-200 pt-4 text-sm sm:w-1/2">
            <div className="flex justify-between text-gray-600">
              <span>Subtotal</span>
              <span>{formatCurrency(transaction.subtotal, cur)}</span>
            </div>
            {transaction.discount > 0 && (
              <div className="flex justify-between text-gray-600">
                <span>Discount</span>
                <span>-{formatCurrency(transaction.discount, cur)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-gray-100 pt-2 text-base font-semibold text-gray-900">
              <span>Total</span>
              <span>{formatCurrency(transaction.total, cur)}</span>
            </div>
            {transaction.payment_status !== 'paid' && (
              <>
                <div className="flex justify-between text-gray-600">
                  <span>Amount paid</span>
                  <span>{formatCurrency(transaction.amount_paid, cur)}</span>
                </div>
                <div className="flex justify-between rounded-lg bg-red-50 px-3 py-2 font-semibold text-red-700">
                  <span>Balance due</span>
                  <span>{formatCurrency(balance, cur)}</span>
                </div>
              </>
            )}
          </div>

          {/* Footer */}
          <div className="mt-10 border-t border-gray-100 pt-6 text-center text-sm text-gray-500">
            <p className="font-medium text-gray-700">Thank you for your business!</p>
          </div>
        </div>
      </div>

      {/* Actions */}
      {!hideCloseButton && (
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>Close</Button>
          {onSave && (
            <Button
              loading={saving}
              onClick={async () => {
                setSaving(true);
                await onSave();
                setSaving(false);
              }}
            >
              {saving ? 'Saving…' : 'Save document'}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export function Documents() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile | null>(null);
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [showTransactionSelector, setShowTransactionSelector] = useState(false);
  const [documents, setDocuments] = useState<ReceiptInvoice[]>([]);
  const [generatingPDF, setGeneratingPDF] = useState<string | null>(null);
  const [totalDocuments, setTotalDocuments] = useState(0);
  const [showPreview, setShowPreview] = useState<ReceiptInvoice | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loadingTransactions, setLoadingTransactions] = useState(false);
  const [transactionSearch, setTransactionSearch] = useState('');

  const {
    state: { page, perPage, search, filters, sortBy, sortDirection },
    setPage,
    setPerPage,
    setSearch,
    setFilter,
    removeFilter,
    clearFilters,
    setSort
  } = useFilters<DocumentFilters>();

  useEffect(() => {
    if (user) {
      loadBusinessProfile();
    }
  }, [user]);

  useEffect(() => {
    if (businessProfile) {
      loadDocuments();
    }
  }, [businessProfile, page, perPage, search, filters, sortBy, sortDirection]);

  useEffect(() => {
    if (showTransactionSelector && businessProfile) {
      loadTransactions();
    }
  }, [showTransactionSelector, businessProfile]);

  const loadBusinessProfile = async () => {
    try {
      const { data, error } = await supabase
        .from('businesses')
        .select('id, name, logo_url, address, preferred_currency')
        .eq('user_id', user?.id)
        .single();

      if (error) throw error;
      setBusinessProfile(data);
    } catch (err) {
      console.error('Error loading business profile:', err);
      toast.error('Failed to load business profile');
    }
  };

  const loadTransactions = async () => {
    if (!businessProfile) return;

    try {
      setLoadingTransactions(true);
      const { data, error } = await supabase
        .from('transactions')
        .select(`
          *,
          contact:contacts(name)
        `)
        .eq('business_id', businessProfile.id)
        .eq('type', 'sale')
        .order('date', { ascending: false });

      if (error) throw error;
      setTransactions(data || []);
    } catch (err) {
      console.error('Error loading transactions:', err);
      toast.error('Failed to load transactions');
    } finally {
      setLoadingTransactions(false);
    }
  };

  const loadDocuments = async () => {
    if (!businessProfile) return;

    try {
      setLoading(true);

      const searchTerm = search.trim();

      // When searching by contact name the joins must be inner joins, otherwise
      // PostgREST keeps non-matching documents (with an empty contact) instead of
      // filtering them out.
      let query = supabase
        .from('receipts_invoices')
        .select(
          searchTerm
            ? `*, transaction:transactions!inner(*, contact:contacts!inner(name, phone))`
            : `*, transaction:transactions(*, contact:contacts(name, phone))`,
          { count: 'exact' }
        )
        .eq('business_id', businessProfile.id);

      if (filters.type) {
        query = query.eq('type', filters.type);
      }
      if (filters.status) {
        query = query.eq('status', filters.status);
      }
      const dateBounds = getDateQueryBounds(filters.date_range);
      if (dateBounds?.from) {
        query = query.gte('created_at', dateBounds.from);
      }
      if (dateBounds?.to) {
        query = query.lt('created_at', dateBounds.to);
      }

      if (searchTerm) {
        query = query.ilike('transaction.contact.name', ilikeContains(searchTerm));
      }

      if (sortBy) {
        query = query.order(sortBy, { ascending: sortDirection === 'asc' });
      } else {
        query = query.order('created_at', { ascending: false });
      }

      const from = (page - 1) * perPage;
      const to = from + perPage - 1;
      query = query.range(from, to);

      const { data, error, count } = await query;

      if (error) throw error;
      setDocuments(data || []);
      setTotalDocuments(count || 0);
    } catch (err) {
      console.error('Error loading documents:', err);
      toast.error('Failed to load documents');
    } finally {
      setLoading(false);
    }
  };

  const handleView = async (docItem: ReceiptInvoice) => {
    if (!businessProfile) return;

    try {
      setGeneratingPDF(docItem.id);
      setShowPreview(docItem);

      await new Promise(resolve => setTimeout(resolve, 100));

      const pdf = await generatePDF(
        'document-preview',
        docItem.transaction,
        businessProfile.name,
        docItem.type
      );

      const url = URL.createObjectURL(pdf);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${businessProfile.name}_${docItem.type}_${format(new Date(docItem.transaction.date), 'yyyy-MM-dd')}.pdf`;
      document.body.appendChild(link);
      link.click();

      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      if (docItem.status === 'draft') {
        const { error } = await supabase
          .from('receipts_invoices')
          .update({ status: 'sent', sent_at: new Date().toISOString() })
          .eq('id', docItem.id);

        if (error) throw error;
        loadDocuments();
      }

      toast.success('PDF downloaded successfully');
    } catch (err) {
      console.error('Error downloading PDF:', err);
      toast.error('Failed to download PDF');
    } finally {
      setGeneratingPDF(null);
      setShowPreview(null);
    }
  };

  const handleDelete = async (documentId: string) => {
    if (!businessProfile || !confirm('Are you sure you want to delete this document?')) return;

    try {
      const { error } = await supabase
        .from('receipts_invoices')
        .delete()
        .eq('id', documentId);

      if (error) throw error;

      toast.success('Document deleted successfully');
      loadDocuments();
    } catch (err) {
      console.error('Error deleting document:', err);
      toast.error('Failed to delete document');
    }
  };

  const handleSelectTransaction = (transaction: Transaction) => {
    setSelectedTransaction(transaction);
    setShowTransactionSelector(false);
  };

  const handleSaveDocument = async () => {
    if (!businessProfile || !selectedTransaction) return;

    try {
      const { error } = await supabase
        .from('receipts_invoices')
        .insert({
          business_id: businessProfile.id,
          transaction_id: selectedTransaction.id,
          type: selectedTransaction.payment_status === 'paid' ? 'receipt' : 'invoice',
          status: 'draft'
        })
        .select()
        .single();

      if (error) throw error;

      toast.success('Document saved successfully');
      setSelectedTransaction(null);
      loadDocuments();
    } catch (err) {
      console.error('Error saving document:', err);
      toast.error('Failed to save document');
    }
  };

  const filteredTransactions = transactions.filter(transaction => {
    if (!transactionSearch) return true;
    return (
      transaction.contact?.name?.toLowerCase().includes(transactionSearch.toLowerCase()) ||
      transaction.items.some(item => 
        item.name.toLowerCase().includes(transactionSearch.toLowerCase())
      )
    );
  });

  const money = (v: number) => formatMoney(v, businessProfile?.preferred_currency);
  const activeFilterCount = Object.keys(filters).length;

  const DocTypeBadge = ({ type }: { type: string }) => (
    <Badge tone={type === 'receipt' ? 'success' : 'primary'}>{type === 'receipt' ? 'Receipt' : 'Invoice'}</Badge>
  );
  const DocStatusBadge = ({ status }: { status: string }) => (
    <Badge tone={status === 'sent' ? 'success' : status === 'viewed' ? 'info' : 'warning'} dot>
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </Badge>
  );

  const DocActions = ({ doc }: { doc: ReceiptInvoice }) => (
    <div className="flex justify-end gap-1">
      <IconButton
        icon={generatingPDF === doc.id ? Loader2 : Send}
        label="Send PDF"
        size="sm"
        tone="primary"
        onClick={() => handleView(doc)}
        disabled={generatingPDF === doc.id}
        className={generatingPDF === doc.id ? '[&>svg]:animate-spin' : ''}
      />
      <IconButton
        icon={Trash2}
        label="Delete document"
        size="sm"
        tone="danger"
        onClick={() => handleDelete(doc.id)}
        disabled={generatingPDF === doc.id}
      />
    </div>
  );

  const DocumentListItem = ({ document }: { document: ReceiptInvoice }) => (
    <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-card">
      <div className="flex items-start gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${document.type === 'receipt' ? 'bg-emerald-50 text-emerald-600' : 'bg-primary-50 text-primary-600'}`}>
          {document.type === 'receipt' ? <Receipt className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-gray-900">{document.transaction.contact?.name || 'N/A'}</p>
          <p className="text-xs text-gray-500">{format(new Date(document.created_at), 'MMM d, yyyy')} · {document.type === 'receipt' ? 'Receipt' : 'Invoice'}</p>
        </div>
        <p className="tabular text-sm font-semibold text-gray-900">{money(document.transaction.total)}</p>
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-gray-100 pt-3">
        <DocStatusBadge status={document.status} />
        <DocActions doc={document} />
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
        title="Receipts & Invoices"
        description="Generate professional documents from your transactions and share them as PDFs."
        actions={
          <Button icon={Plus} onClick={() => setShowTransactionSelector(true)} className="hidden sm:inline-flex">
            New receipt / invoice
          </Button>
        }
      />

      {/* Mobile toolbar */}
      <div className="space-y-3 sm:hidden">
        <Button icon={Plus} fullWidth onClick={() => setShowTransactionSelector(true)}>New receipt / invoice</Button>
        <div className="flex gap-2">
          <SearchInput value={search} onChange={setSearch} placeholder="Search documents…" className="flex-1" />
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

      {/* Mobile Document List */}
      <div className="space-y-3 sm:hidden">
        {loading ? (
          [...Array(3)].map((_, i) => (
            <div key={i} className="rounded-2xl border border-gray-100 bg-white p-4 shadow-card">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="mt-2 h-3 w-1/3" />
              <Skeleton className="mt-4 h-3 w-full" />
            </div>
          ))
        ) : documents.length === 0 ? (
          <Card>
            <EmptyState icon={FileText} title="No documents yet" description="Create a receipt or invoice from any transaction." />
          </Card>
        ) : (
          documents.map(document => <DocumentListItem key={document.id} document={document} />)
        )}

        <MobileDataControls
          totalItems={totalDocuments}
          page={page}
          perPage={perPage}
          onPageChange={setPage}
          onPerPageChange={setPerPage}
        />
      </div>

      {/* Desktop Data Table */}
      <div className="hidden sm:block">
        <DataTable
          data={documents}
          columns={[
            {
              key: 'created_at',
              title: 'Date',
              sortable: true,
              render: (value: string) => format(new Date(value), 'MMM d, yyyy')
            },
            {
              key: 'type',
              title: 'Type',
              sortable: true,
              render: (value: string) => <DocTypeBadge type={value} />
            },
            {
              key: 'transaction',
              title: 'Contact',
              render: (transaction: Transaction) => (
                <div className="flex items-center gap-3">
                  <Avatar name={transaction.contact?.name || 'N/A'} size="sm" />
                  <span className="font-medium text-gray-900">{transaction.contact?.name || 'N/A'}</span>
                </div>
              )
            },
            {
              key: 'transaction',
              title: 'Amount',
              align: 'right' as const,
              render: (transaction: Transaction) => (
                <span className="tabular font-semibold text-gray-900">{money(transaction.total)}</span>
              )
            },
            {
              key: 'status',
              title: 'Status',
              sortable: true,
              render: (value: string) => <DocStatusBadge status={value} />
            },
            {
              key: 'id',
              title: 'Actions',
              render: (_: string, doc: ReceiptInvoice) => <DocActions doc={doc} />
            }
          ]}
          totalItems={totalDocuments}
          page={page}
          perPage={perPage}
          search={search}
          sortBy={sortBy}
          sortDirection={sortDirection}
          onPageChange={setPage}
          onPerPageChange={setPerPage}
          onSearchChange={setSearch}
          onSort={setSort}
          searchPlaceholder="Search documents…"
          loading={loading}
          emptyTitle="No documents yet"
          emptyDescription="Create a receipt or invoice from any transaction."
          emptyAction={<Button icon={Plus} onClick={() => setShowTransactionSelector(true)}>New receipt / invoice</Button>}
        />
      </div>

      {/* Transaction Selector Modal */}
      <Modal
        open={showTransactionSelector}
        onClose={() => setShowTransactionSelector(false)}
        title="Select a transaction"
        description="Paid transactions become receipts; unpaid ones become invoices."
        size="lg"
      >
        <SearchInput
          value={transactionSearch}
          onChange={setTransactionSearch}
          placeholder="Search by contact or item…"
        />
        <div className="mt-4 space-y-2">
          {loadingTransactions ? (
            [...Array(3)].map((_, i) => <Skeleton key={i} className="h-20 w-full rounded-xl" />)
          ) : filteredTransactions.length === 0 ? (
            <EmptyState icon={Receipt} title="No transactions found" description="Try a different search term." />
          ) : (
            filteredTransactions.map(transaction => (
              <button
                key={transaction.id}
                type="button"
                onClick={() => handleSelectTransaction(transaction)}
                className="flex h-auto w-full items-start justify-start gap-3 rounded-xl border border-gray-200 bg-white p-3.5 text-left font-normal shadow-none transition-all hover:border-primary-300 hover:bg-primary-50/30"
              >
                <Avatar name={transaction.contact?.name || 'N/A'} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-gray-900">
                    {transaction.contact?.name || 'N/A'}
                  </span>
                  <span className="block text-xs text-gray-500">
                    {format(new Date(transaction.date), 'MMM d, yyyy')}
                  </span>
                  <span className="mt-1 block truncate text-xs text-gray-600">
                    {transaction.items.map(item => item.name).join(', ')}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span className="tabular text-sm font-semibold text-gray-900">{money(transaction.total)}</span>
                  <StatusBadge status={transaction.payment_status} />
                </span>
              </button>
            ))
          )}
        </div>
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

      {/* Document Preview */}
      <Modal
        open={!!(selectedTransaction && businessProfile)}
        onClose={() => setSelectedTransaction(null)}
        title="Preview"
        size="xl"
        bodyClassName="bg-gray-50/70"
      >
        {selectedTransaction && (
          <DocumentPreview
            transaction={selectedTransaction}
            business={businessProfile}
            onClose={() => setSelectedTransaction(null)}
            onSave={handleSaveDocument}
          />
        )}
      </Modal>

      {/* Hidden Preview for PDF Generation */}
      {showPreview && businessProfile && (
        <div className="fixed left-[-9999px] top-[-9999px] w-[672px]">
          <DocumentPreview
            transaction={showPreview.transaction}
            business={businessProfile}
            hideCloseButton
          />
        </div>
      )}
    </div>
  );
}

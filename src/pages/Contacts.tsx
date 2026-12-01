import React, { useState, useEffect } from 'react';
import { Plus, Pencil, Trash2, Users, Building2, Filter } from '../components/ui/icons';
import {
  Avatar,
  Badge,
  Button,
  ButtonLink,
  Card,
  EmptyState,
  Field,
  IconButton,
  Modal,
  PageHeader,
  PageLoader,
  SearchInput,
  SegmentedControl,
  Skeleton,
} from '../components/ui';
import { toast } from 'sonner';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { formatCurrency, formatMoney } from '../lib/format';
import { DataTable } from '../components/DataTable';
import { FilterBar } from '../components/FilterBar';
import { useFilters } from '../lib/hooks/useFilters';
import { MobileDataControls } from '../components/MobileDataControls';

interface Contact {
  id: string;
  business_id: string;
  type: 'customer' | 'supplier';
  name: string;
  phone: string | null;
  created_at: string;
  updated_at: string;
  transaction_count: number;
  total_amount: number;
  amount_owed: number;
}

interface ContactFilters {
  type: 'customer' | 'supplier' | '';
}

interface ContactFormData {
  name: string;
  phone: string;
  type: 'customer' | 'supplier';
}

interface BusinessProfile {
  id: string;
  preferred_currency: string;
}

const FILTER_OPTIONS = [
  {
    key: 'type',
    label: 'Type',
    type: 'select' as const,
    options: [
      { value: 'customer', label: 'Customer' },
      { value: 'supplier', label: 'Supplier' }
    ]
  }
];

export function Contacts() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [totalContacts, setTotalContacts] = useState(0);
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [formData, setFormData] = useState<ContactFormData>({
    name: '',
    phone: '',
    type: 'customer'
  });

  const {
    state: { page, perPage, search, filters, sortBy, sortDirection },
    setPage,
    setPerPage,
    setSearch,
    setFilter,
    removeFilter,
    clearFilters,
    setSort
  } = useFilters<ContactFilters>();

  useEffect(() => {
    if (user) {
      loadBusinessProfile();
    }
  }, [user]);

  useEffect(() => {
    if (businessProfile) {
      loadContacts();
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

  const loadContacts = async () => {
    if (!businessProfile) return;

    try {
      setLoading(true);

      // First get all contacts
      let query = supabase
        .from('contacts')
        .select('*', { count: 'exact' })
        .eq('business_id', businessProfile.id);

      if (filters.type) {
        query = query.eq('type', filters.type);
      }

      if (search) {
        query = query.or(`name.ilike.%${search}%,phone.ilike.%${search}%`);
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

      // Get transaction data for each contact
      const processedContacts = await Promise.all((data || []).map(async (contact) => {
        const { data: transactions, error: transactionError } = await supabase
          .from('transactions')
          .select('type, total, balance')
          .eq('business_id', businessProfile.id)
          .eq('contact_id', contact.id)
          .eq('type', contact.type === 'customer' ? 'sale' : 'expense');

        if (transactionError) {
          console.error('Error loading transactions for contact:', transactionError);
          return {
            ...contact,
            transaction_count: 0,
            total_amount: 0,
            amount_owed: 0
          };
        }

        const transaction_count = transactions?.length || 0;
        const total_amount = transactions?.reduce((sum, t) => sum + t.total, 0) || 0;
        const amount_owed = transactions?.reduce((sum, t) => sum + t.balance, 0) || 0;

        return {
          ...contact,
          transaction_count,
          total_amount,
          amount_owed
        };
      }));

      setContacts(processedContacts);
      setTotalContacts(count || 0);
    } catch (err) {
      console.error('Error loading contacts:', err);
      toast.error('Failed to load contacts');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessProfile) return;

    if (!formData.name.trim()) {
      toast.error('Contact name is required');
      return;
    }

    try {
      setLoading(true);

      const contactData = {
        business_id: businessProfile.id,
        name: formData.name.trim(),
        phone: formData.phone.trim() || null,
        type: formData.type
      };

      let error;
      if (editingContact) {
        ({ error } = await supabase
          .from('contacts')
          .update(contactData)
          .eq('id', editingContact.id));
      } else {
        ({ error } = await supabase
          .from('contacts')
          .insert(contactData));
      }

      if (error) throw error;

      toast.success(`Contact ${editingContact ? 'updated' : 'added'} successfully`);
      setShowForm(false);
      setEditingContact(null);
      setFormData({ name: '', phone: '', type: 'customer' });
      loadContacts();
    } catch (err) {
      console.error('Error saving contact:', err);
      toast.error('Failed to save contact');
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (contact: Contact) => {
    setEditingContact(contact);
    setFormData({
      name: contact.name,
      phone: contact.phone || '',
      type: contact.type
    });
    setShowForm(true);
  };

  const handleDelete = async (contactId: string) => {
    if (!confirm('Are you sure you want to delete this contact? This action cannot be undone.')) return;

    try {
      // First check if the contact is linked to any transactions
      const { data: linkedTransactions, error: checkError } = await supabase
        .from('transactions')
        .select('id')
        .eq('contact_id', contactId)
        .limit(1);

      if (checkError) throw checkError;

      if (linkedTransactions && linkedTransactions.length > 0) {
        toast.error('Cannot delete this contact because they are linked to existing transactions. Please remove or reassign the transactions first.');
        return;
      }

      const { error } = await supabase
        .from('contacts')
        .delete()
        .eq('id', contactId);

      if (error) throw error;

      toast.success('Contact deleted successfully');
      loadContacts();
    } catch (err) {
      console.error('Error deleting contact:', err);
      if (err instanceof Error && err.message.includes('foreign key')) {
        toast.error('Cannot delete this contact because they are linked to existing transactions. Please remove or reassign the transactions first.');
      } else {
        toast.error('Failed to delete contact');
      }
    }
  };

  const money = (v: number) => formatMoney(v, businessProfile?.preferred_currency);
  const activeFilterCount = Object.keys(filters).length;
  const openNew = () => {
    setEditingContact(null);
    setFormData({ name: '', phone: '', type: 'customer' });
    setShowForm(true);
  };
  const closeForm = () => {
    setShowForm(false);
    setEditingContact(null);
    setFormData({ name: '', phone: '', type: 'customer' });
  };

  const TypeBadge = ({ type }: { type: string }) => (
    <Badge tone={type === 'customer' ? 'primary' : 'neutral'}>{type === 'customer' ? 'Customer' : 'Supplier'}</Badge>
  );

  const ContactListItem = ({ contact }: { contact: Contact }) => (
    <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-card">
      <div className="flex items-start gap-3">
        <Avatar name={contact.name} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-gray-900">{contact.name}</p>
          <p className="truncate text-xs text-gray-500">{contact.phone || 'No phone number'}</p>
        </div>
        <TypeBadge type={contact.type} />
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-3 rounded-xl bg-gray-50/70 p-3 text-xs">
        <div>
          <dt className="text-gray-500">{contact.type === 'customer' ? 'Sales' : 'Expenses'}</dt>
          <dd className="tabular mt-0.5 text-sm font-semibold text-gray-900">{contact.transaction_count}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-gray-500">Total</dt>
          <dd className="tabular mt-0.5 truncate text-sm font-semibold text-gray-900">{formatCurrency(contact.total_amount)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-gray-500">Owed</dt>
          <dd className={`tabular mt-0.5 truncate text-sm font-semibold ${contact.amount_owed > 0 ? 'text-red-600' : 'text-gray-400'}`}>
            {contact.amount_owed > 0 ? formatCurrency(contact.amount_owed) : '—'}
          </dd>
        </div>
      </dl>

      <div className="mt-3 flex justify-end gap-1">
        <IconButton icon={Pencil} label="Edit contact" size="sm" tone="primary" onClick={() => handleEdit(contact)} />
        <IconButton icon={Trash2} label="Delete contact" size="sm" tone="danger" onClick={() => handleDelete(contact.id)} />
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
        title="Customers & Suppliers"
        description="Everyone you buy from and sell to, with balances at a glance."
        actions={
          <Button icon={Plus} onClick={openNew} className="hidden sm:inline-flex">
            Add contact
          </Button>
        }
      />

      {/* Mobile toolbar */}
      <div className="space-y-3 sm:hidden">
        <Button icon={Plus} fullWidth onClick={openNew}>Add contact</Button>
        <div className="flex gap-2">
          <SearchInput value={search} onChange={setSearch} placeholder="Search contacts…" className="flex-1" />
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

      {/* Mobile Contact List */}
      <div className="space-y-3 sm:hidden">
        {loading ? (
          [...Array(3)].map((_, i) => (
            <div key={i} className="rounded-2xl border border-gray-100 bg-white p-4 shadow-card">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="mt-2 h-3 w-1/3" />
              <Skeleton className="mt-4 h-12 w-full" />
            </div>
          ))
        ) : contacts.length === 0 ? (
          <Card>
            <EmptyState
              icon={Users}
              title="No contacts"
              description="Get started by adding a customer or supplier."
              action={<Button icon={Plus} onClick={openNew}>Add contact</Button>}
            />
          </Card>
        ) : (
          contacts.map(contact => <ContactListItem key={contact.id} contact={contact} />)
        )}

        <MobileDataControls
          totalItems={totalContacts}
          page={page}
          perPage={perPage}
          onPageChange={setPage}
          onPerPageChange={setPerPage}
        />
      </div>

      {/* Desktop Data Table */}
      <div className="hidden sm:block">
        <DataTable
          data={contacts}
          columns={[
            {
              key: 'name',
              title: 'Name',
              sortable: true,
              render: (value: string, contact: Contact) => (
                <div className="flex items-center gap-3">
                  <Avatar name={value} size="sm" />
                  <div>
                    <div className="font-medium text-gray-900">{value}</div>
                    {contact.phone && <div className="text-xs text-gray-500">{contact.phone}</div>}
                  </div>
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
              key: 'transaction_count',
              title: 'Transactions',
              sortable: true,
              render: (value: number) => <span className="tabular font-medium text-gray-900">{value}</span>
            },
            {
              key: 'total_amount',
              title: 'Total amount',
              sortable: true,
              align: 'right' as const,
              render: (value: number) => <span className="tabular font-semibold text-gray-900">{money(value)}</span>
            },
            {
              key: 'amount_owed',
              title: 'Amount owed',
              sortable: true,
              align: 'right' as const,
              render: (value: number) => (
                <span className={`tabular font-medium ${value > 0 ? 'text-red-600' : 'text-gray-400'}`}>
                  {value > 0 ? money(value) : '—'}
                </span>
              )
            },
            {
              key: 'id',
              title: 'Actions',
              render: (_: string, contact: Contact) => (
                <div className="flex justify-end gap-1">
                  <IconButton icon={Pencil} label="Edit contact" size="sm" tone="primary" onClick={() => handleEdit(contact)} />
                  <IconButton icon={Trash2} label="Delete contact" size="sm" tone="danger" onClick={() => handleDelete(contact.id)} />
                </div>
              )
            }
          ]}
          totalItems={totalContacts}
          page={page}
          perPage={perPage}
          search={search}
          sortBy={sortBy}
          sortDirection={sortDirection}
          onPageChange={setPage}
          onPerPageChange={setPerPage}
          onSearchChange={setSearch}
          onSort={setSort}
          searchPlaceholder="Search contacts…"
          loading={loading}
          emptyTitle="No contacts"
          emptyDescription="Add a customer or supplier to get started."
        />
      </div>

      {/* Contact Form Modal */}
      <Modal
        open={showForm}
        onClose={closeForm}
        title={editingContact ? 'Edit contact' : 'Add contact'}
        description="Customers buy from you; suppliers sell to you."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={closeForm}>Cancel</Button>
            <Button type="submit" form="contact-form" loading={loading}>
              {loading ? 'Saving…' : editingContact ? 'Update contact' : 'Add contact'}
            </Button>
          </>
        }
      >
        <form id="contact-form" onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label>Type</label>
            <SegmentedControl<'customer' | 'supplier'>
              className="grid w-full grid-cols-2"
              value={formData.type}
              onChange={(type) => setFormData(prev => ({ ...prev, type }))}
              options={[
                { value: 'customer', label: <span className="inline-flex items-center gap-1.5"><Users className="h-4 w-4" />Customer</span> },
                { value: 'supplier', label: <span className="inline-flex items-center gap-1.5"><Building2 className="h-4 w-4" />Supplier</span> },
              ]}
            />
          </div>
          <Field label="Name" required>
            <input
              type="text"
              required
              value={formData.name}
              onChange={e => setFormData(prev => ({ ...prev, name: e.target.value }))}
              placeholder="Enter contact name"
            />
          </Field>
          <Field label="Phone (optional)">
            <input
              type="tel"
              value={formData.phone}
              onChange={e => setFormData(prev => ({ ...prev, phone: e.target.value }))}
              placeholder="Enter phone number"
            />
          </Field>
        </form>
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

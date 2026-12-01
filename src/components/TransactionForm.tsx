import React, { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, ArrowLeft, ArrowRight, Check, Package, Plus, Search, X } from './ui/icons';
import { Button, EmptyState, Field, IconButton, Input, Modal } from './ui';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { currencyCode, formatCurrency, formatMoney } from '../lib/format';
import { InventoryForm } from './InventoryForm';
import type { 
  TransactionType, 
  InventoryItem, 
  TransactionItem,
  PaymentMethod,
  PaymentStatus,
  Contact,
  Transaction 
} from '../types';

interface TransactionFormProps {
  type: TransactionType;
  onClose: () => void;
  onSuccess: () => void;
  editTransaction?: Transaction;
  initialData?: {
    date?: string;
    items?: TransactionItem[];
    contact_name?: string;
    payment_method?: PaymentMethod;
    payment_status?: PaymentStatus;
    amount_paid?: number;
    skipItemSelection?: boolean;
  };
}

interface BusinessProfile {
  id: string;
  preferred_currency: string;
}

interface StockError {
  itemId: string;
  itemName: string;
  available: number;
  requested: number;
}

const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'mobile_money', label: 'Mobile Money' },
];

const PAYMENT_STATUSES: { value: PaymentStatus; label: string }[] = [
  { value: 'paid', label: 'Paid' },
  { value: 'partially_paid', label: 'Partially Paid' },
  { value: 'unpaid', label: 'Unpaid' },
];

export function TransactionForm({ type, onClose, onSuccess, editTransaction, initialData }: TransactionFormProps) {
  const { user } = useAuth();
  const [step, setStep] = useState<'select_items' | 'transaction_details'>(
    initialData?.skipItemSelection ? 'transaction_details' : 'select_items'
  );
  const [loading, setLoading] = useState(false);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [selectedItems, setSelectedItems] = useState<TransactionItem[]>(initialData?.items || []);
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile | null>(null);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [selectedContactId, setSelectedContactId] = useState<string>('');
  const [newContact, setNewContact] = useState({ 
    name: initialData?.contact_name || '', 
    phone: '' 
  });
  const [showNewContactForm, setShowNewContactForm] = useState(false);
  const [showNewItemForm, setShowNewItemForm] = useState(false);
  const [itemQuery, setItemQuery] = useState('');
  const [discount, setDiscount] = useState<string>('0');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(initialData?.payment_method || 'cash');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(initialData?.payment_status || 'paid');
  const [amountPaid, setAmountPaid] = useState<string>(initialData?.amount_paid?.toString() || '0');
  const [stockError, setStockError] = useState<StockError | null>(null);
  const [transactionDate, setTransactionDate] = useState(
    initialData?.date || new Date().toISOString().split('T')[0]
  );

  useEffect(() => {
    if (user) {
      loadBusinessProfile();
    }
  }, [user]);

  useEffect(() => {
    // Set up new contact form if we have initial contact name
    if (initialData?.contact_name && !editTransaction) {
      setShowNewContactForm(true);
    }
    
    if (editTransaction) {
      setSelectedItems(editTransaction.items);
      setDiscount(editTransaction.discount.toString());
      setPaymentMethod(editTransaction.payment_method);
      setPaymentStatus(editTransaction.payment_status);
      setSelectedContactId(editTransaction.contact_id);
      setAmountPaid(editTransaction.amount_paid.toString());
      setTransactionDate(new Date(editTransaction.date).toISOString().split('T')[0]);
    }
  }, [editTransaction, initialData]);

  useEffect(() => {
    if (paymentStatus === 'paid') {
      setAmountPaid(total.toString());
    } else if (paymentStatus === 'unpaid') {
      setAmountPaid('0');
    }
  }, [paymentStatus]);

  const loadBusinessProfile = async () => {
    try {
      const { data, error } = await supabase
        .from('businesses')
        .select('id, preferred_currency')
        .eq('user_id', user?.id)
        .single();

      if (error) throw error;
      setBusinessProfile(data);
      
      if (data) {
        await Promise.all([
          loadInventoryItems(data.id),
          loadContacts(data.id)
        ]);
      }
    } catch (err) {
      console.error('Error loading business profile:', err);
      toast.error('Failed to load business profile');
    }
  };

  const loadContacts = async (businessId: string) => {
    try {
      const { data, error } = await supabase
        .from('contacts')
        .select('*')
        .eq('business_id', businessId)
        .eq('type', type === 'sale' ? 'customer' : 'supplier')
        .order('name');

      if (error) throw error;
      setContacts(data || []);
    } catch (err) {
      console.error('Error loading contacts:', err);
      toast.error('Failed to load contacts');
    }
  };

  const loadInventoryItems = async (businessId: string) => {
    try {
      const { data, error } = await supabase
        .from('inventory_items')
        .select(`
          *,
          category:categories(id, name)
        `)
        .eq('business_id', businessId);

      if (error) throw error;
      setInventoryItems(data || []);
    } catch (err) {
      console.error('Error loading inventory:', err);
      toast.error('Failed to load inventory items');
    }
  };

  const handleCreateContact = async () => {
    if (!businessProfile || !newContact.name.trim()) return;

    try {
      setLoading(true);

      // Check if contact already exists
      const { data: existingContact } = await supabase
        .from('contacts')
        .select('id')
        .eq('business_id', businessProfile.id)
        .eq('type', type === 'sale' ? 'customer' : 'supplier')
        .eq('name', newContact.name.trim())
        .maybeSingle();

      if (existingContact) {
        setSelectedContactId(existingContact.id);
        setShowNewContactForm(false);
        toast.info('Contact already exists. Selected existing contact.');
        return;
      }

      const { data, error } = await supabase
        .from('contacts')
        .insert({
          business_id: businessProfile.id,
          type: type === 'sale' ? 'customer' : 'supplier',
          name: newContact.name.trim(),
          phone: newContact.phone.trim() || null
        })
        .select()
        .single();

      if (error) throw error;

      setContacts([...contacts, data]);
      setSelectedContactId(data.id);
      setNewContact({ name: '', phone: '' });
      setShowNewContactForm(false);
      toast.success('Contact added successfully');
    } catch (err) {
      console.error('Error creating contact:', err);
      toast.error('Failed to create contact');
    } finally {
      setLoading(false);
    }
  };

  const handleItemSelect = (item: InventoryItem) => {
    const existingItem = selectedItems.find(i => i.id === item.id);
    
    if (existingItem) {
      setSelectedItems(selectedItems.filter(i => i.id !== item.id));
    } else {
      setSelectedItems([
        ...selectedItems,
        {
          ...item,
          quantity_selected: 1,
          subtotal: item.selling_price
        }
      ]);
    }
  };

  const handleQuantityChange = (itemId: string, quantityStr: string) => {
    const quantity = parseInt(quantityStr, 10);
    if (isNaN(quantity) || quantity < 1) return;

    const item = inventoryItems.find(i => i.id === itemId);
    if (!item) return;

    // Only check stock for products, not services
    if (type === 'sale' && item.type === 'product' && quantity > item.quantity) {
      setStockError({
        itemId,
        itemName: item.name,
        available: item.quantity,
        requested: quantity
      });
      return;
    }

    setStockError(null);
    setSelectedItems(selectedItems.map(item => {
      if (item.id === itemId) {
        return {
          ...item,
          quantity_selected: quantity,
          subtotal: quantity * item.selling_price
        };
      }
      return item;
    }));
  };

  const handleNewItemSuccess = async () => {
    setShowNewItemForm(false);
    if (businessProfile) {
      await loadInventoryItems(businessProfile.id);
    }
    toast.success('Item added successfully');
  };

  const subtotal = selectedItems.reduce((sum, item) => sum + item.subtotal, 0);
  const total = subtotal - (parseFloat(discount) || 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id || !businessProfile) return;

    if (selectedItems.length === 0) {
      toast.error('Please select at least one item');
      return;
    }

    if (!selectedContactId && !newContact.name) {
      toast.error(`Please select or create a ${type === 'sale' ? 'customer' : 'supplier'}`);
      return;
    }

    // Validate amount paid based on payment status
    const amountPaidValue = parseFloat(amountPaid);
    if (paymentStatus === 'partially_paid') {
      if (isNaN(amountPaidValue) || amountPaidValue <= 0 || amountPaidValue >= total) {
        toast.error('For partially paid transactions, amount paid must be greater than 0 and less than total');
        return;
      }
    }

    // Check stock levels only for products
    if (type === 'sale') {
      for (const item of selectedItems) {
        const inventoryItem = inventoryItems.find(i => i.id === item.id);
        if (inventoryItem?.type === 'product' && item.quantity_selected > inventoryItem.quantity) {
          setStockError({
            itemId: item.id,
            itemName: item.name,
            available: inventoryItem.quantity,
            requested: item.quantity_selected
          });
          return;
        }
      }
    }

    try {
      setLoading(true);

      // Create contact if new contact form is shown
      let contactId = selectedContactId;
      if (showNewContactForm && newContact.name) {
        const { data: existingContact } = await supabase
          .from('contacts')
          .select('id')
          .eq('business_id', businessProfile.id)
          .eq('type', type === 'sale' ? 'customer' : 'supplier')
          .eq('name', newContact.name.trim())
          .maybeSingle();

        if (existingContact) {
          contactId = existingContact.id;
        } else {
          const { data, error } = await supabase
            .from('contacts')
            .insert({
              business_id: businessProfile.id,
              type: type === 'sale' ? 'customer' : 'supplier',
              name: newContact.name.trim(),
              phone: newContact.phone.trim() || null
            })
            .select()
            .single();

          if (error) throw error;
          contactId = data.id;
        }
      }

      const transactionData = {
        business_id: businessProfile.id,
        contact_id: contactId,
        type,
        items: selectedItems,
        subtotal,
        discount: parseFloat(discount) || 0,
        total,
        amount_paid: paymentStatus === 'paid' ? total : paymentStatus === 'unpaid' ? 0 : parseFloat(amountPaid),
        payment_method: paymentMethod,
        payment_status: paymentStatus,
        date: transactionDate,
      };

      let error;
      if (editTransaction) {
        ({ error } = await supabase
          .from('transactions')
          .update(transactionData)
          .eq('id', editTransaction.id));
      } else {
        ({ error } = await supabase
          .from('transactions')
          .insert(transactionData));
      }

      if (error) throw error;

      // Update inventory quantities only for products
      for (const item of selectedItems) {
        const inventoryItem = inventoryItems.find(i => i.id === item.id);
        if (inventoryItem?.type === 'product') {
          const newQuantity = type === 'sale' 
            ? inventoryItem.quantity - item.quantity_selected
            : inventoryItem.quantity + item.quantity_selected;

          const { error: updateError } = await supabase
            .from('inventory_items')
            .update({ quantity: newQuantity })
            .eq('id', item.id);

          if (updateError) throw updateError;
        }
      }

      toast.success(`${type === 'sale' ? 'Sale' : 'Expense'} ${editTransaction ? 'updated' : 'recorded'} successfully`);
      onSuccess();
    } catch (err) {
      console.error('Error saving transaction:', err);
      toast.error(`Failed to ${editTransaction ? 'update' : 'save'} transaction`);
    } finally {
      setLoading(false);
    }
  };

  const currency = businessProfile?.preferred_currency;
  const visibleItems = inventoryItems.filter(item =>
    !itemQuery.trim() || item.name.toLowerCase().includes(itemQuery.trim().toLowerCase())
  );

  const StepHeader = ({ current }: { current: 1 | 2 }) => (
    <div className="mb-5 flex items-center gap-3 text-xs font-medium">
      {[
        { n: 1, label: 'Select items' },
        { n: 2, label: 'Payment & details' },
      ].map((s, i) => (
        <React.Fragment key={s.n}>
          {i > 0 && <span className="h-px w-6 bg-gray-200 sm:w-10" />}
          <span className={`flex items-center gap-2 ${current >= s.n ? 'text-primary-700' : 'text-gray-400'}`}>
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold ${
                current > s.n
                  ? 'bg-primary-600 text-white'
                  : current === s.n
                  ? 'bg-primary-50 text-primary-700 ring-1 ring-inset ring-primary-200'
                  : 'bg-gray-100 text-gray-500'
              }`}
            >
              {current > s.n ? <Check className="h-3.5 w-3.5" stroke={2.5} /> : s.n}
            </span>
            {s.label}
          </span>
        </React.Fragment>
      ))}
    </div>
  );

  if (stockError) {
    return (
      <div className="space-y-6">
        <div className="flex items-start gap-3 rounded-2xl border border-red-100 bg-red-50 p-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-red-600 ring-1 ring-red-100">
            <AlertTriangle className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-red-900">Insufficient stock</h3>
            <p className="mt-1 text-sm text-red-800">
              Cannot {type === 'sale' ? 'sell' : 'add'} {stockError.requested} units of "{stockError.itemName}".
              Only {stockError.available} units available in stock.
            </p>
            <Button variant="secondary" size="sm" className="mt-3" icon={ArrowLeft} onClick={() => setStockError(null)}>
              Go back
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (step === 'select_items') {
    return (
      <div>
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">
              {editTransaction ? 'Edit' : 'New'} {type === 'sale' ? 'sale' : 'expense'}
            </h3>
            <p className="mt-0.5 text-sm text-gray-500">Choose the products or services involved.</p>
          </div>
          <IconButton icon={X} label="Close" size="sm" onClick={onClose} />
        </div>
        <StepHeader current={1} />

        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            icon={Search}
            type="search"
            value={itemQuery}
            onChange={(e) => setItemQuery(e.target.value)}
            placeholder="Search items…"
            className="h-10 py-0"
          />
          <Button variant="secondary" icon={Plus} onClick={() => setShowNewItemForm(true)} className="shrink-0">
            New item
          </Button>
        </div>

        <div className="scrollbar-thin -mx-1 mt-4 max-h-[50vh] overflow-y-auto px-1 pb-1">
          {visibleItems.length === 0 ? (
            <EmptyState
              icon={Package}
              title={inventoryItems.length === 0 ? 'No items yet' : 'No matching items'}
              description={inventoryItems.length === 0 ? 'Add a product or service to get started.' : 'Try a different search term.'}
            />
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {visibleItems.map(item => {
                const selected = selectedItems.some(i => i.id === item.id);
                const out = item.type === 'product' && item.quantity <= 0;
                return (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => handleItemSelect(item)}
                    aria-pressed={selected}
                    className={`flex h-auto w-full items-start justify-start gap-3 rounded-xl border p-3.5 text-left font-normal shadow-none transition-all ${
                      selected
                        ? 'border-primary-500 bg-primary-50/60 ring-4 ring-primary-500/10'
                        : 'border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50/60'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                        selected ? 'border-primary-600 bg-primary-600 text-white' : 'border-gray-300 bg-white'
                      }`}
                    >
                      {selected && <Check className="h-3.5 w-3.5" stroke={2.5} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-gray-900">{item.name}</span>
                      <span className={`block text-xs ${out ? 'text-red-600' : 'text-gray-500'}`}>
                        {item.type === 'product' ? (out ? 'Out of stock' : `${item.quantity} in stock`) : 'Service'}
                      </span>
                    </span>
                    <span className="tabular shrink-0 text-sm font-semibold text-gray-900">
                      {formatMoney(item.selling_price, currency)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-col-reverse gap-2 border-t border-gray-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-center text-sm text-gray-500 sm:text-left">
            {selectedItems.length} item{selectedItems.length === 1 ? '' : 's'} selected
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button
              onClick={() => setStep('transaction_details')}
              disabled={selectedItems.length === 0}
              iconRight={ArrowRight}
            >
              Continue
            </Button>
          </div>
        </div>

        <Modal open={showNewItemForm} onClose={() => setShowNewItemForm(false)} size="lg">
          <InventoryForm
            onClose={() => setShowNewItemForm(false)}
            onSuccess={handleNewItemSuccess}
          />
        </Modal>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit}>
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">
            {editTransaction ? 'Edit' : 'New'} {type === 'sale' ? 'sale' : 'expense'}
          </h3>
          <p className="mt-0.5 text-sm text-gray-500">Confirm quantities and payment details.</p>
        </div>
        <IconButton icon={X} label="Close" size="sm" onClick={onClose} />
      </div>
      <StepHeader current={2} />

      <div className="grid gap-5 lg:grid-cols-5">
        {/* Left: details */}
        <div className="space-y-5 lg:col-span-3">
          <div className="form-grid">
            <Field label="Transaction date">
              <input
                type="date"
                value={transactionDate}
                onChange={(e) => setTransactionDate(e.target.value)}
                max={new Date().toISOString().split('T')[0]}
                required
              />
            </Field>

            <Field label="Payment method">
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              >
                {PAYMENT_METHODS.map(method => (
                  <option key={method.value} value={method.value}>
                    {method.label}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Payment status">
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
              >
                {PAYMENT_STATUSES.map(status => (
                  <option key={status.value} value={status.value}>
                    {status.label}
                  </option>
                ))}
              </select>
            </Field>

            {paymentStatus === 'partially_paid' && (
              <Field label="Amount paid">
                <div className="currency-input-wrapper mt-0">
                  <div className="currency-symbol">{currencyCode(currency)}</div>
                  <input
                    type="number"
                    min="0"
                    max={total}
                    step="0.01"
                    value={amountPaid}
                    onChange={(e) => setAmountPaid(e.target.value)}
                    required
                  />
                </div>
              </Field>
            )}
          </div>

          <div className="rounded-xl border border-gray-100 p-4">
            <div className="mb-3 flex items-center justify-between">
              <h4 className="text-sm font-semibold text-gray-900">
                {type === 'sale' ? 'Customer' : 'Supplier'}
              </h4>
              <button
                type="button"
                onClick={() => setShowNewContactForm(!showNewContactForm)}
                className="h-auto p-0 text-sm font-medium text-primary-600 shadow-none hover:text-primary-700"
              >
                {showNewContactForm ? 'Select existing' : '+ Add new'}
              </button>
            </div>

            {showNewContactForm ? (
              <div className="form-grid">
                <Field label="Name">
                  <input
                    type="text"
                    value={newContact.name}
                    onChange={(e) => setNewContact(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="Enter name"
                    required
                  />
                </Field>
                <Field label="Phone (optional)">
                  <input
                    type="tel"
                    value={newContact.phone}
                    onChange={(e) => setNewContact(prev => ({ ...prev, phone: e.target.value }))}
                    placeholder="Enter phone number"
                  />
                </Field>
              </div>
            ) : (
              <select
                value={selectedContactId}
                onChange={(e) => setSelectedContactId(e.target.value)}
                required
              >
                <option value="">Select a {type === 'sale' ? 'customer' : 'supplier'}</option>
                {contacts.map(contact => (
                  <option key={contact.id} value={contact.id}>
                    {contact.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Right: order summary */}
        <div className="lg:col-span-2">
          <div className="rounded-xl border border-gray-100 bg-gray-50/70 p-4">
            <div className="mb-3 flex items-center justify-between">
              <h4 className="text-sm font-semibold text-gray-900">Summary</h4>
              <button
                type="button"
                onClick={() => setStep('select_items')}
                className="h-auto p-0 text-sm font-medium text-primary-600 shadow-none hover:text-primary-700"
              >
                Edit items
              </button>
            </div>
            <ul className="space-y-3">
              {selectedItems.map(item => (
                <li key={item.id} className="flex items-center gap-3">
                  <span className="min-w-0 flex-1 truncate text-sm text-gray-700">{item.name}</span>
                  <input
                    type="number"
                    min="1"
                    value={item.quantity_selected}
                    onChange={(e) => handleQuantityChange(item.id, e.target.value)}
                    className="h-9 w-16 px-2 py-0 text-center"
                    aria-label={`Quantity of ${item.name}`}
                  />
                  <span className="tabular w-24 text-right text-sm font-medium text-gray-900">
                    {formatCurrency(item.subtotal)}
                  </span>
                </li>
              ))}
            </ul>
            <dl className="mt-4 space-y-2.5 border-t border-gray-200 pt-4 text-sm">
              <div className="flex justify-between text-gray-600">
                <dt>Subtotal</dt>
                <dd className="tabular">{formatMoney(subtotal, currency)}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 text-gray-600">
                <dt>Discount</dt>
                <dd className="w-36">
                  <input
                    type="number"
                    min="0"
                    max={subtotal}
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    className="h-9 py-0 text-right"
                    aria-label="Discount"
                  />
                </dd>
              </div>
              <div className="flex justify-between border-t border-gray-200 pt-3 text-base font-semibold text-gray-900">
                <dt>Total</dt>
                <dd className="tabular">{formatMoney(total, currency)}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-col-reverse gap-2 border-t border-gray-100 pt-4 sm:flex-row sm:justify-end">
        <Button variant="secondary" icon={ArrowLeft} onClick={() => setStep('select_items')}>
          Back
        </Button>
        <Button type="submit" loading={loading} disabled={selectedItems.length === 0}>
          {loading ? 'Saving…' : `Save ${type === 'sale' ? 'sale' : 'expense'}`}
        </Button>
      </div>
    </form>
  );
}

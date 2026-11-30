import React, { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { currencyCode } from '../lib/format';
import { Button, Field, IconButton } from './ui';
import { Package, Plus, Tag, X } from './ui/icons';

interface Category {
  id: string;
  name: string;
}

interface BusinessProfile {
  id: string;
  preferred_currency: string;
}

interface InventoryItem {
  id?: string;
  type: 'product' | 'service';
  name: string;
  category_id: string;
  sku: string;
  description: string;
  quantity: number;
  selling_price: string | number;
  cost_price: string | number;
}

interface InventoryFormProps {
  onClose: () => void;
  onSuccess: (item: any) => void;
  editItem?: InventoryItem;
  initialData?: Partial<InventoryItem>;
  requireDescription?: boolean;
}

export function InventoryForm({ onClose, onSuccess, editItem, initialData, requireDescription = false }: InventoryFormProps) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [newCategory, setNewCategory] = useState('');
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile | null>(null);
  const [formData, setFormData] = useState<InventoryItem>({
    type: initialData?.type || 'product',
    name: initialData?.name || '',
    category_id: '',
    sku: '',
    description: '',
    quantity: 0,
    selling_price: initialData?.selling_price || '',
    cost_price: '',
  });

  useEffect(() => {
    if (user) {
      loadBusinessProfile();
    }
  }, [user]);

  useEffect(() => {
    if (editItem) {
      setFormData({
        ...editItem,
        selling_price: editItem.selling_price.toString(),
        cost_price: editItem.cost_price?.toString() || '',
      });
    }
  }, [editItem]);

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
        loadCategories(data.id);
      }
    } catch (err) {
      console.error('Error loading business profile:', err);
      toast.error('Failed to load business profile');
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
      setCategories(data || []);
    } catch (err) {
      console.error('Error loading categories:', err);
      toast.error('Failed to load categories');
    }
  };

  const handleCreateCategory = async () => {
    if (!newCategory.trim() || !businessProfile) return;

    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('categories')
        .insert({
          business_id: businessProfile.id,
          name: newCategory.trim(),
        })
        .select()
        .single();

      if (error) throw error;

      setCategories([...categories, data]);
      setFormData(prev => ({ ...prev, category_id: data.id }));
      setNewCategory('');
      toast.success('Category created successfully');
    } catch (err) {
      console.error('Error creating category:', err);
      toast.error('Failed to create category');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessProfile) {
      toast.error('Business profile not loaded');
      return;
    }
    
    try {
      setLoading(true);
      const itemData = {
        ...formData,
        business_id: businessProfile.id,
        selling_price: parseFloat(formData.selling_price.toString()),
        cost_price: formData.cost_price ? parseFloat(formData.cost_price.toString()) : null,
        quantity: formData.type === 'service' ? null : parseInt(formData.quantity.toString()),
      };

      let error;
      let data;
      if (editItem?.id) {
        const response = await supabase
          .from('inventory_items')
          .update(itemData)
          .eq('id', editItem.id)
          .select()
          .single();
        error = response.error;
        data = response.data;
      } else {
        const response = await supabase
          .from('inventory_items')
          .insert(itemData)
          .select()
          .single();
        error = response.error;
        data = response.data;
      }

      if (error) throw error;

      toast.success(editItem ? 'Item updated successfully' : 'Item added successfully');
      onSuccess(data);
    } catch (err) {
      console.error('Error saving item:', err);
      toast.error('Failed to save item');
    } finally {
      setLoading(false);
    }
  };

  const code = currencyCode(businessProfile?.preferred_currency);

  return (
    <form onSubmit={handleSubmit}>
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">
            {editItem ? 'Edit item' : 'Add item'}
          </h3>
          <p className="mt-0.5 text-sm text-gray-500">
            {formData.type === 'product' ? 'Physical goods you keep in stock.' : 'Work or services you charge for.'}
          </p>
        </div>
        <IconButton icon={X} label="Close" size="sm" onClick={onClose} />
      </div>

      <div className="space-y-5">
        <div>
          <label>Type</label>
          <div className="grid grid-cols-2 gap-2">
            {([
              { value: 'product', label: 'Product', icon: Package },
              { value: 'service', label: 'Service', icon: Tag },
            ] as const).map(opt => {
              const active = formData.type === opt.value;
              return (
                <button
                  type="button"
                  key={opt.value}
                  onClick={() => setFormData(prev => ({ ...prev, type: opt.value }))}
                  aria-pressed={active}
                  className={`h-12 justify-start gap-3 rounded-xl border px-3.5 py-0 font-medium shadow-none ${
                    active
                      ? 'border-primary-500 bg-primary-50/60 text-primary-700 ring-4 ring-primary-500/10'
                      : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <opt.icon className="h-5 w-5" />
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <Field label="Name" required>
          <input
            type="text"
            required
            value={formData.name}
            onChange={e => setFormData(prev => ({ ...prev, name: e.target.value }))}
            placeholder={formData.type === 'product' ? 'e.g. Rice 50kg' : 'e.g. Delivery'}
          />
        </Field>

        <Field label="Category">
          <div className="flex flex-col gap-2 sm:flex-row">
            <select
              value={formData.category_id}
              onChange={e => setFormData(prev => ({ ...prev, category_id: e.target.value }))}
              className="sm:flex-1"
            >
              <option value="">Select a category</option>
              {categories.map(category => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
            <div className="flex gap-2 sm:flex-1">
              <input
                type="text"
                placeholder="Or create new…"
                value={newCategory}
                onChange={e => setNewCategory(e.target.value)}
              />
              <Button
                variant="secondary"
                icon={Plus}
                onClick={handleCreateCategory}
                disabled={!newCategory.trim() || loading}
                className="shrink-0"
              >
                Add
              </Button>
            </div>
          </div>
        </Field>

        {formData.type === 'product' && (
          <div className="form-grid">
            <Field label="SKU" hint="Optional stock-keeping code">
              <input
                type="text"
                value={formData.sku}
                onChange={e => setFormData(prev => ({ ...prev, sku: e.target.value }))}
              />
            </Field>
            <Field label="Quantity in stock">
              <input
                type="number"
                min="0"
                value={formData.quantity}
                onChange={e => setFormData(prev => ({ ...prev, quantity: parseInt(e.target.value) }))}
              />
            </Field>
          </div>
        )}

        <div className="form-grid">
          <Field label="Selling price" required>
            <div className="currency-input-wrapper mt-0">
              <div className="currency-symbol">{code}</div>
              <input
                type="number"
                required
                min="0"
                step="0.01"
                value={formData.selling_price}
                onChange={e => setFormData(prev => ({ ...prev, selling_price: e.target.value }))}
              />
            </div>
          </Field>

          {formData.type === 'product' && (
            <Field label="Cost price" required>
              <div className="currency-input-wrapper mt-0">
                <div className="currency-symbol">{code}</div>
                <input
                  type="number"
                  required
                  min="0"
                  step="0.01"
                  value={formData.cost_price}
                  onChange={e => setFormData(prev => ({ ...prev, cost_price: e.target.value }))}
                />
              </div>
            </Field>
          )}
        </div>

        <Field label={requireDescription ? 'Description' : 'Description (optional)'} required={requireDescription}>
          <textarea
            required={requireDescription}
            value={formData.description}
            onChange={e => setFormData(prev => ({ ...prev, description: e.target.value }))}
            rows={3}
          />
        </Field>
      </div>

      <div className="mt-6 flex flex-col-reverse gap-2 border-t border-gray-100 pt-4 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" loading={loading}>
          {loading ? 'Saving…' : editItem ? 'Update item' : 'Save item'}
        </Button>
      </div>
    </form>
  );
}

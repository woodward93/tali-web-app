import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Upload, Trash2, Search, User, Building2, ArrowRight, AlertCircle, CheckCircle } from '../components/ui/icons';
import {
  Avatar,
  Button,
  Card,
  CardHeader,
  Field,
  IconButton,
  Input,
  PageHeader,
  PageLoader,
  SegmentedControl,
  buttonClass,
} from '../components/ui';
import { supabase, requireAuth } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { toast } from 'sonner';
import { COUNTRIES, CURRENCIES } from '../lib/countries';
import type { UserProfile } from '../types';

interface BusinessProfile {
  name: string;
  country: string;
  preferred_currency: string;
  logo_url: string;
  address: string;
}

type SettingsModule = 'profile' | 'business';

export function Settings() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [activeModule, setActiveModule] = useState<SettingsModule>('profile');
  const [loading, setLoading] = useState(true);
  const [logoLoading, setLogoLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [countrySearch, setCountrySearch] = useState('');
  const [currencySearch, setCurrencySearch] = useState('');
  const [showCountryDropdown, setShowCountryDropdown] = useState(false);
  const [showCurrencyDropdown, setShowCurrencyDropdown] = useState(false);
  const [isFirstTimeUser, setIsFirstTimeUser] = useState(false);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [businessFormData, setBusinessFormData] = useState<BusinessProfile>({
    name: '',
    country: '',
    preferred_currency: '',
    logo_url: '',
    address: '',
  });
  const [userFormData, setUserFormData] = useState<Partial<UserProfile>>({
    first_name: '',
    last_name: '',
    phone: '',
    email: user?.email || '',
    address: '',
  });

  useEffect(() => {
    if (!authLoading && user) {
      loadProfiles();
    }
  }, [user, authLoading]);

  const loadProfiles = async () => {
    try {
      setLoading(true);
      await requireAuth();

      const { data: profile, error: profileError } = await supabase
        .from('user_profiles')
        .select('*')
        .eq('user_id', user?.id)
        .single();

      if (profileError && profileError.code !== 'PGRST116') throw profileError;
      
      if (!profile) {
        setIsFirstTimeUser(true);
        setUserFormData(prev => ({ ...prev, email: user?.email }));
      } else {
        setUserFormData(profile);
        
        const { data: businesses } = await supabase
          .from('businesses')
          .select('*')
          .eq('user_id', user?.id);
        
        if (businesses && businesses.length > 0) {
          const data = businesses[0];
          setBusinessFormData(data);
          if (data.country) {
            const country = COUNTRIES.find(c => c.code === data.country);
            if (country) {
              setCountrySearch(country.name);
              if (data.preferred_currency === country.currency) {
                const currency = CURRENCIES[country.currency as keyof typeof CURRENCIES];
                if (currency) {
                  setCurrencySearch(`${country.currency} - ${currency[1]}`);
                }
              }
            }
          }
          if (data.preferred_currency) {
            const currency = CURRENCIES[data.preferred_currency as keyof typeof CURRENCIES];
            if (currency) {
              setCurrencySearch(`${data.preferred_currency} - ${currency[1]}`);
            }
          }
        } else {
          setActiveModule('business');
        }
      }
    } catch (err) {
      console.error('Error loading profiles:', err);
      toast.error('Failed to load profiles');
    } finally {
      setLoading(false);
      setProfileLoaded(true);
    }
  };

  const handleUserProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess(false);

    if (!userFormData.phone || userFormData.phone.trim() === '') {
      setError('Phone number is required');
      setLoading(false);
      toast.error('Please enter a phone number');
      return;
    }

    try {
      const { error: profileError } = await supabase
        .from('user_profiles')
        .upsert({
          user_id: user?.id,
          ...userFormData,
          email: user?.email,
        })
        .select()
        .single();

      if (profileError) throw profileError;
      
      setSuccess(true);
      toast.success('User profile updated successfully');

      if (isFirstTimeUser) {
        setIsFirstTimeUser(false);
        setActiveModule('business');
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'An error occurred';
      setError(errorMessage);
      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleBusinessProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess(false);

    if (!businessFormData.country || !businessFormData.preferred_currency) {
      setError('Country and Currency are required fields');
      setLoading(false);
      toast.error('Please select both Country and Currency');
      return;
    }

    try {
      const { error: businessError } = await supabase
        .from('businesses')
        .upsert({
          user_id: user?.id,
          ...businessFormData,
        })
        .select()
        .single();

      if (businessError) throw businessError;
      
      setSuccess(true);
      toast.success('Business profile updated successfully');
      navigate('/');
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'An error occurred';
      setError(errorMessage);
      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Please upload an image file');
      return;
    }

    if (file.size > 3 * 1024 * 1024) {
      toast.error('File size must be less than 3MB');
      return;
    }

    try {
      setLogoLoading(true);
      const fileExt = file.name.split('.').pop();
      const fileName = `${Math.random()}.${fileExt}`;
      const filePath = `${user?.id}/${fileName}`;

      if (businessFormData.logo_url) {
        const existingPath = businessFormData.logo_url.split('/').pop();
        if (existingPath) {
          await supabase.storage
            .from('logos')
            .remove([`${user?.id}/${existingPath}`]);
        }
      }

      const { error: uploadError } = await supabase.storage
        .from('logos')
        .upload(filePath, file, {
          cacheControl: '3600',
          upsert: true
        });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('logos')
        .getPublicUrl(filePath);

      setBusinessFormData(prev => ({ ...prev, logo_url: publicUrl }));
      toast.success('Logo uploaded successfully');
    } catch (err) {
      console.error('Error uploading logo:', err);
      toast.error('Failed to upload logo');
    } finally {
      setLogoLoading(false);
    }
  };

  const handleDeleteLogo = async () => {
    if (!businessFormData.logo_url) return;

    try {
      setLogoLoading(true);
      const fileName = businessFormData.logo_url.split('/').pop();
      
      if (fileName) {
        const { error: deleteError } = await supabase.storage
          .from('logos')
          .remove([`${user?.id}/${fileName}`]);

        if (deleteError) throw deleteError;

        const { error: updateError } = await supabase
          .from('businesses')
          .update({ logo_url: null })
          .eq('user_id', user?.id);

        if (updateError) throw updateError;

        setBusinessFormData(prev => ({ ...prev, logo_url: '' }));
        toast.success('Logo deleted successfully');
      }
    } catch (err) {
      console.error('Error deleting logo:', err);
      toast.error('Failed to delete logo');
    } finally {
      setLogoLoading(false);
    }
  };

  const filteredCountries = COUNTRIES.filter(country =>
    country.name.toLowerCase().includes(countrySearch.toLowerCase()) ||
    country.code.toLowerCase().includes(countrySearch.toLowerCase())
  );

  const filteredCurrencies = Object.entries(CURRENCIES).filter(([code, [_, name]]) =>
    name.toLowerCase().includes(currencySearch.toLowerCase()) ||
    code.toLowerCase().includes(currencySearch.toLowerCase())
  );

  const selectedCountry = COUNTRIES.find(c => c.code === businessFormData.country);
  const selectedCurrency = businessFormData.preferred_currency ? 
    CURRENCIES[businessFormData.preferred_currency as keyof typeof CURRENCIES] : null;

  if (!profileLoaded || (loading && !isFirstTimeUser)) {
    return <PageLoader />;
  }

  // Rendered via a function (not a component) so inputs keep focus between renders
  const profileFields = () => (
    <>
      <div className="form-grid">
        <Field label="First name">
          <input
            type="text"
            value={userFormData.first_name || ''}
            onChange={e => setUserFormData(prev => ({ ...prev, first_name: e.target.value }))}
            placeholder="Enter your first name"
          />
        </Field>
        <Field label="Last name">
          <input
            type="text"
            value={userFormData.last_name || ''}
            onChange={e => setUserFormData(prev => ({ ...prev, last_name: e.target.value }))}
            placeholder="Enter your last name"
          />
        </Field>
      </div>

      <div className="form-grid">
        <Field label="Phone number" required>
          <input
            type="tel"
            required
            value={userFormData.phone || ''}
            onChange={e => setUserFormData(prev => ({ ...prev, phone: e.target.value }))}
            placeholder="Enter your phone number"
          />
        </Field>
        <Field label="Email address" hint="Your sign-up email can't be changed.">
          <input type="email" value={user?.email || ''} disabled />
        </Field>
      </div>

      <Field label="Address">
        <textarea
          value={userFormData.address || ''}
          onChange={e => setUserFormData(prev => ({ ...prev, address: e.target.value }))}
          rows={3}
          placeholder="Enter your address"
        />
      </Field>
    </>
  );

  // For first-time users, show only the profile form
  if (isFirstTimeUser) {
    return (
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-50 text-primary-600">
            <User className="h-6 w-6" />
          </span>
          <h1 className="mt-4 text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">
            Welcome to tali! Let&apos;s set up your profile
          </h1>
          <p className="mt-1 text-sm text-gray-500">This takes less than a minute.</p>
        </div>
        <Card>
          <form onSubmit={handleUserProfileSubmit} className="space-y-5">
            {profileFields()}
            <div className="flex justify-end border-t border-gray-100 pt-5">
              <Button type="submit" loading={loading} iconRight={ArrowRight} className="w-full sm:w-auto">
                {loading ? 'Saving…' : 'Continue'}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    );
  }

  const modules = [
    { id: 'profile' as const, label: 'User profile', description: 'Your personal details', icon: User },
    { id: 'business' as const, label: 'Business profile', description: 'Name, currency, logo', icon: Building2 },
  ];

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader title="Settings" description="Manage your personal details and business profile." />

      {/* Mobile Tabs */}
      <SegmentedControl
        className="grid w-full grid-cols-2 sm:hidden"
        value={activeModule}
        onChange={(v) => setActiveModule(v)}
        options={modules.map(m => ({ value: m.id, label: m.label }))}
      />

      <div className="flex gap-6">
        {/* Desktop Sidebar Navigation */}
        <div className="hidden w-64 shrink-0 sm:block">
          <nav className="sticky top-24 space-y-1 rounded-2xl border border-gray-100 bg-white p-2 shadow-card">
            {modules.map(m => {
              const active = activeModule === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setActiveModule(m.id)}
                  className={`flex h-auto w-full items-center justify-start gap-3 rounded-xl px-3 py-2.5 text-left shadow-none ${
                    active ? 'bg-primary-50 text-primary-700' : 'text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <m.icon className={`h-5 w-5 ${active ? 'text-primary-600' : 'text-gray-400'}`} />
                  <span>
                    <span className="block text-sm font-medium">{m.label}</span>
                    <span className="block text-xs font-normal text-gray-500">{m.description}</span>
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Main Content */}
        <div className="min-w-0 flex-1 space-y-4">
          {error && (
            <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          {success && (
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
              <CheckCircle className="mt-0.5 h-4 w-4 shrink-0" />
              Settings updated successfully!
            </div>
          )}

          <Card padded={false}>
            <div className="border-b border-gray-100 px-5 py-4 sm:px-6">
              <CardHeader
                title={activeModule === 'profile' ? 'User profile' : 'Business profile'}
                description={
                  activeModule === 'profile'
                    ? 'How we contact you about your account.'
                    : 'Shown on your receipts, invoices and online shop.'
                }
              />
            </div>

            <div className="p-5 sm:p-6">
              {activeModule === 'profile' ? (
                <form onSubmit={handleUserProfileSubmit} className="space-y-5">
                  {profileFields()}
                  <div className="flex justify-end border-t border-gray-100 pt-5">
                    <Button type="submit" loading={loading} className="w-full sm:w-auto">
                      {loading ? 'Saving…' : 'Save changes'}
                    </Button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleBusinessProfileSubmit} className="space-y-5">
                  {/* Logo */}
                  <div className="flex flex-col gap-4 rounded-xl border border-gray-100 bg-gray-50/60 p-4 sm:flex-row sm:items-center">
                    <div className="relative">
                      {businessFormData.logo_url ? (
                        <img
                          src={businessFormData.logo_url}
                          alt="Business logo"
                          className="h-16 w-16 rounded-2xl bg-white object-cover ring-1 ring-gray-200"
                        />
                      ) : (
                        <Avatar name={businessFormData.name || 'Business'} size="lg" className="h-16 w-16 rounded-2xl text-lg" />
                      )}
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-900">Business logo</p>
                      <p className="text-xs text-gray-500">PNG, JPG or GIF, up to 3MB.</p>
                    </div>
                    <div className="flex gap-2">
                      <label className={buttonClass('secondary', 'md', 'mb-0 cursor-pointer')}>
                        <Upload className="h-[18px] w-[18px]" />
                        {logoLoading ? 'Uploading…' : businessFormData.logo_url ? 'Replace' : 'Upload'}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleFileUpload}
                          className="hidden"
                          disabled={logoLoading}
                        />
                      </label>
                      {businessFormData.logo_url && (
                        <IconButton
                          icon={Trash2}
                          label="Remove logo"
                          tone="danger"
                          bordered
                          onClick={handleDeleteLogo}
                          disabled={logoLoading}
                        />
                      )}
                    </div>
                  </div>

                  <Field label="Business name" required>
                    <input
                      type="text"
                      required
                      value={businessFormData.name}
                      onChange={e => setBusinessFormData(prev => ({ ...prev, name: e.target.value }))}
                      placeholder="Enter your business name"
                    />
                  </Field>

                  <div className="form-grid">
                    <div className="relative">
                      <Field label="Country" required hint={selectedCountry ? `Selected: ${selectedCountry.name}` : undefined}>
                        <Input
                          icon={Search}
                          type="text"
                          value={countrySearch}
                          onChange={e => {
                            setCountrySearch(e.target.value);
                            setShowCountryDropdown(true);
                          }}
                          onFocus={() => setShowCountryDropdown(true)}
                          onBlur={() => setTimeout(() => setShowCountryDropdown(false), 200)}
                          placeholder="Search countries…"
                        />
                      </Field>
                      {showCountryDropdown && (
                        <div className="search-dropdown top-[4.5rem]">
                          {filteredCountries.map(country => (
                            <button
                              key={country.code}
                              type="button"
                              onClick={() => {
                                setBusinessFormData(prev => ({
                                  ...prev,
                                  country: country.code,
                                  preferred_currency: country.currency
                                }));
                                setCountrySearch(country.name);
                                setShowCountryDropdown(false);

                                const currency = CURRENCIES[country.currency as keyof typeof CURRENCIES];
                                if (currency) {
                                  setCurrencySearch(`${country.currency} - ${currency[1]}`);
                                }
                              }}
                              className="search-dropdown-item"
                            >
                              {country.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="relative">
                      <Field
                        label="Preferred currency"
                        required
                        hint={selectedCurrency ? `Selected: ${businessFormData.preferred_currency} - ${selectedCurrency[1]}` : undefined}
                      >
                        <Input
                          icon={Search}
                          type="text"
                          value={currencySearch}
                          onChange={e => {
                            setCurrencySearch(e.target.value);
                            setShowCurrencyDropdown(true);
                          }}
                          onFocus={() => setShowCurrencyDropdown(true)}
                          onBlur={() => setTimeout(() => setShowCurrencyDropdown(false), 200)}
                          placeholder="Search currencies…"
                        />
                      </Field>
                      {showCurrencyDropdown && (
                        <div className="search-dropdown top-[4.5rem]">
                          {filteredCurrencies.map(([code, [_, name]]) => (
                            <button
                              key={code}
                              type="button"
                              onClick={() => {
                                setBusinessFormData(prev => ({ ...prev, preferred_currency: code }));
                                setCurrencySearch(`${code} - ${name}`);
                                setShowCurrencyDropdown(false);
                              }}
                              className="search-dropdown-item"
                            >
                              <span className="font-medium text-gray-900">{code}</span>
                              <span className="ml-2 text-gray-500">{name}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <Field label="Business address">
                    <textarea
                      value={businessFormData.address}
                      onChange={e => setBusinessFormData(prev => ({ ...prev, address: e.target.value }))}
                      rows={3}
                      placeholder="Enter your business address"
                    />
                  </Field>

                  <div className="flex justify-end border-t border-gray-100 pt-5">
                    <Button type="submit" loading={loading} className="w-full sm:w-auto">
                      {loading ? 'Saving…' : 'Save changes'}
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

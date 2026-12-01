import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Outlet, Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Menu as HMenu, Transition } from '@headlessui/react';
import clsx from 'clsx';
import {
  LayoutDashboard,
  Receipt,
  Package,
  FileText,
  BarChart2,
  Settings,
  LogOut,
  Menu,
  AlertCircle,
  X,
  Landmark,
  Users,
  Store,
  HelpCircle,
  MessageCircle,
  Send,
  Search,
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  ArrowRight,
} from './ui/icons';
import type { IconComponent } from './ui/icons';
import { Avatar, Button, Field, IconButton, Logo, Modal } from './ui';
import { useAuth } from '../hooks/useAuth';
import { loadBusinessProfile } from '../lib/supabase';
import { toast } from 'sonner';

interface BusinessProfile {
  name: string;
  logo_url: string | null;
  country: string;
  address: string | null;
}

interface NavItem {
  name: string;
  href: string;
  icon: IconComponent;
  /** Short label used in the mobile tab bar */
  short?: string;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

const faqData = [
  {
    question: 'How do I add a new product to my inventory?',
    answer:
      "Go to the Inventory page and click 'Add Item'. Fill in the product details including name, category, quantity, and pricing information.",
  },
  {
    question: 'How can I track customer payments?',
    answer:
      "In the Transactions page, you can record sales and track payment status. Use 'Partially Paid' status for customers who haven't paid in full.",
  },
  {
    question: 'How do I generate receipts and invoices?',
    answer:
      "Go to the 'Receipts & Invoices' page, click 'New Receipt/Invoice', select a transaction, and the system will generate a professional receipt/invoice.",
  },
  {
    question: 'Can I export my transaction data?',
    answer:
      "Yes! On the Transactions page, click the 'Export' button to download your data in CSV or Excel format.",
  },
  {
    question: 'How do I set up my online shop?',
    answer:
      'Visit the Online Shop page to create your shop, add products, and configure shipping methods. Your shop will be accessible via a custom domain.',
  },
  {
    question: 'Is there a fee on the Onine Shop?',
    answer: 'Yes. We charge a fee of 2.5% of the order value per transaction on shop.',
  },
  {
    question: 'What payment methods are supported?',
    answer:
      'You can record payments via card, bank transfer, and bank. For online shops, we support Paystack integration.',
  },
  {
    question: 'How do I upload bank statements?',
    answer:
      'Go to Bank Records page and upload your bank statement (CSV, Excel). The system will automatically extract transaction data.',
  },
  {
    question: 'Can I track inventory levels?',
    answer:
      "Yes! The system automatically updates inventory when you record sales. You'll get alerts when items are running low.",
  },
];

function buildSections(isNigeria: boolean): NavSection[] {
  return [
    {
      title: 'Overview',
      items: [
        { name: 'Dashboard', short: 'Home', href: '/', icon: LayoutDashboard },
        { name: 'Analytics', href: '/analytics', icon: BarChart2 },
      ],
    },
    {
      title: 'Bookkeeping',
      items: [
        { name: 'Transactions', short: 'Sales', href: '/transactions', icon: Receipt },
        { name: 'Bank Records', href: '/bank-records', icon: Landmark },
        { name: 'Receipts & Invoices', short: 'Invoices', href: '/documents', icon: FileText },
      ],
    },
    {
      title: 'Business',
      items: [
        { name: 'Inventory', short: 'Stock', href: '/inventory', icon: Package },
        ...(isNigeria ? [{ name: 'Online Shop', href: '/online-shop', icon: Store }] : []),
        { name: 'Customers & Suppliers', href: '/contacts', icon: Users },
      ],
    },
    {
      title: 'System',
      items: [{ name: 'Settings', href: '/settings', icon: Settings }],
    },
  ];
}

const COLLAPSE_KEY = 'tali.nav.collapsed';

export function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [business, setBusiness] = useState<BusinessProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showContactModal, setShowContactModal] = useState(false);
  const [showFAQModal, setShowFAQModal] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem(COLLAPSE_KEY) || '{}');
    } catch {
      return {};
    }
  });
  const [contactForm, setContactForm] = useState({
    name: '',
    email: '',
    subject: '',
    message: '',
  });
  const [submittingContact, setSubmittingContact] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, loading: authLoading, signOut } = useAuth();

  useEffect(() => {
    if (!authLoading && user) {
      loadBusinessData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, authLoading]);

  // Close the mobile drawer on navigation
  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  // ⌘K / Ctrl+K opens quick search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowSearch((v) => !v);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const toggleSection = (title: string) => {
    setCollapsed((prev) => {
      const next = { ...prev, [title]: !prev[title] };
      try {
        localStorage.setItem(COLLAPSE_KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable – ignore */
      }
      return next;
    });
  };

  const loadBusinessData = async () => {
    try {
      setLoading(true);
      setError(null);

      const businessProfile = await loadBusinessProfile();

      if (!businessProfile) {
        if (location.pathname !== '/settings') {
          navigate('/settings');
          toast.info('Please set up your business profile');
        }
      } else {
        setBusiness(businessProfile);
      }
    } catch (err) {
      console.error('Error loading business profile:', err);
      setError('Failed to load business profile');
      toast.error('Failed to load business profile');
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut();
    } catch (err) {
      console.error('Error signing out:', err);
      toast.error('Failed to sign out');
    }
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!contactForm.name.trim() || !contactForm.email.trim() || !contactForm.message.trim()) {
      toast.error('Please fill in all required fields');
      return;
    }

    setSubmittingContact(true);

    try {
      // Send contact form via Supabase edge function
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-contact-email`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(contactForm),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to send message');
      }

      toast.success(data.message || "Message sent successfully! We'll get back to you soon.");
      setShowContactModal(false);
      setContactForm({ name: '', email: '', subject: '', message: '' });
    } catch (err) {
      console.error('Error sending contact form:', err);
      toast.error(err instanceof Error ? err.message : 'Failed to send message. Please try again.');
    } finally {
      setSubmittingContact(false);
    }
  };

  // Only show Online Shop for Nigerian businesses
  const isNigeria = business?.country === 'NG';
  const sections = useMemo(() => buildSections(isNigeria), [isNigeria]);
  const allItems = useMemo(() => sections.flatMap((s) => s.items), [sections]);
  const currentItem =
    allItems.find((i) => i.href === location.pathname) ||
    allItems.find((i) => i.href !== '/' && location.pathname.startsWith(i.href));

  const mobileTabs: NavItem[] = [
    allItems.find((i) => i.href === '/')!,
    allItems.find((i) => i.href === '/transactions')!,
    allItems.find((i) => i.href === '/inventory')!,
    allItems.find((i) => i.href === '/documents')!,
  ];

  const isActive = (href: string) =>
    href === '/' ? location.pathname === '/' : location.pathname.startsWith(href);

  /* ----------------------------- Sidebar parts ---------------------------- */

  const BusinessCard = () => {
    if (loading) {
      return (
        <div className="flex animate-pulse items-center gap-3 rounded-xl border border-gray-100 p-2.5">
          <div className="h-9 w-9 rounded-full bg-gray-100" />
          <div className="flex-1 space-y-1.5">
            <div className="h-3 w-24 rounded bg-gray-100" />
            <div className="h-2.5 w-32 rounded bg-gray-100" />
          </div>
        </div>
      );
    }

    if (error) {
      return (
        <div className="rounded-xl border border-red-100 bg-red-50/60 p-3">
          <div className="flex items-center gap-2 text-sm text-red-700">
            <AlertCircle className="h-4 w-4" />
            Failed to load profile
          </div>
          <button
            onClick={loadBusinessData}
            className="mt-1 h-auto p-0 text-xs font-medium text-red-700 underline-offset-2 shadow-none hover:underline"
          >
            Try again
          </button>
        </div>
      );
    }

    return (
      <Link
        to="/settings"
        className="group flex items-center gap-3 rounded-xl border border-gray-100 bg-gray-50/60 p-2.5 hover:border-gray-200 hover:bg-gray-50"
      >
        <Avatar name={business?.name || 'My Business'} src={business?.logo_url} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-gray-900">
            {business?.name || 'My Business'}
          </p>
          <p className="truncate text-xs text-gray-500">{business?.address || user?.email}</p>
        </div>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-gray-400 group-hover:text-gray-600" />
      </Link>
    );
  };

  const SidebarNav = () => (
    <nav className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {sections.map((section) => {
        const isCollapsed = !!collapsed[section.title];
        return (
          <div key={section.title}>
            <button
              type="button"
              onClick={() => toggleSection(section.title)}
              aria-expanded={!isCollapsed}
              className="flex h-7 w-full items-center justify-between rounded-md px-3 py-0 text-[11px] font-semibold uppercase tracking-[0.08em] text-gray-400 shadow-none hover:text-gray-600"
            >
              {section.title}
              {isCollapsed ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5" />
              )}
            </button>
            {!isCollapsed && (
              <div className="mt-1 space-y-0.5">
                {section.items.map((item) => {
                  const active = isActive(item.href);
                  return (
                    <NavLink
                      key={item.href}
                      to={item.href}
                      end={item.href === '/'}
                      className={clsx(
                        'group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium',
                        active
                          ? 'bg-primary-50 text-primary-700'
                          : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                      )}
                    >
                      {active && (
                        <span className="absolute -left-3 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-primary-600" />
                      )}
                      <item.icon
                        className={clsx(
                          'h-5 w-5 shrink-0',
                          active ? 'text-primary-600' : 'text-gray-400 group-hover:text-gray-600'
                        )}
                      />
                      <span className="truncate">{item.name}</span>
                    </NavLink>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );

  const SidebarFooter = () => (
    <div className="space-y-0.5 border-t border-gray-100 px-3 py-3">
      <button
        onClick={() => setShowFAQModal(true)}
        className="flex w-full items-center justify-start gap-3 rounded-xl px-3 py-2 text-sm font-medium text-gray-600 shadow-none hover:bg-gray-50 hover:text-gray-900"
      >
        <HelpCircle className="h-5 w-5 text-gray-400" />
        Help &amp; FAQ
      </button>
      <button
        onClick={() => setShowContactModal(true)}
        className="flex w-full items-center justify-start gap-3 rounded-xl px-3 py-2 text-sm font-medium text-gray-600 shadow-none hover:bg-gray-50 hover:text-gray-900"
      >
        <MessageCircle className="h-5 w-5 text-gray-400" />
        Contact support
      </button>
      <button
        onClick={handleSignOut}
        className="flex w-full items-center justify-start gap-3 rounded-xl px-3 py-2 text-sm font-medium text-gray-600 shadow-none hover:bg-red-50 hover:text-red-600"
      >
        <LogOut className="h-5 w-5 text-gray-400" />
        Sign out
      </button>
    </div>
  );

  /* -------------------------------- Render -------------------------------- */

  return (
    <div className="min-h-screen bg-canvas">
      {/* Mobile drawer */}
      <div className="lg:hidden">
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-40 animate-fade-in bg-gray-950/40 backdrop-blur-[2px]"
            onClick={() => setSidebarOpen(false)}
          />
        )}
        <aside
          className={clsx(
            'fixed inset-y-0 left-0 z-50 flex w-[85%] max-w-xs flex-col bg-white shadow-popover transition-transform duration-300 ease-out',
            sidebarOpen ? 'translate-x-0' : '-translate-x-full'
          )}
          aria-hidden={!sidebarOpen}
        >
          <div className="flex h-16 items-center justify-between px-5">
            <Logo size="sm" />
            <IconButton icon={X} label="Close menu" onClick={() => setSidebarOpen(false)} />
          </div>
          <div className="px-3">
            <BusinessCard />
          </div>
          <SidebarNav />
          <div className="pb-safe">
            <SidebarFooter />
          </div>
        </aside>
      </div>

      {/* Desktop sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-gray-100 lg:bg-white">
        <div className="flex h-16 items-center px-6">
          <Link to="/" aria-label="tali home">
            <Logo size="sm" />
          </Link>
        </div>
        <div className="px-3 pt-1">
          <BusinessCard />
        </div>
        <SidebarNav />
        <SidebarFooter />
      </aside>

      {/* Main column */}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 border-b border-gray-100 bg-white/85 backdrop-blur-md supports-[backdrop-filter]:bg-white/75">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
            <IconButton
              icon={Menu}
              label="Open menu"
              onClick={() => setSidebarOpen(true)}
              className="-ml-2 lg:hidden"
            />
            <Link to="/" className="lg:hidden" aria-label="tali home">
              <Logo size="sm" />
            </Link>
            <h2 className="hidden text-lg font-semibold text-gray-900 lg:block">
              {currentItem?.name ?? 'tali'}
            </h2>

            <div className="ml-auto flex items-center gap-2">
              {/* Quick search trigger */}
              <button
                type="button"
                onClick={() => setShowSearch(true)}
                className="hidden h-10 w-64 items-center justify-start gap-2.5 rounded-xl border border-gray-200 bg-white px-3 py-0 text-sm font-normal text-gray-400 shadow-[0_1px_2px_0_rgb(16_24_40/0.04)] hover:border-gray-300 md:flex xl:w-80"
              >
                <Search className="h-[18px] w-[18px]" />
                <span className="flex-1 text-left">Search…</span>
                <kbd className="rounded-md border border-gray-200 bg-gray-50 px-1.5 py-0.5 font-sans text-[11px] font-medium text-gray-500">
                  ⌘ K
                </kbd>
              </button>
              <IconButton
                icon={Search}
                label="Search"
                onClick={() => setShowSearch(true)}
                className="md:hidden"
              />
              <IconButton
                icon={HelpCircle}
                label="Help & FAQ"
                bordered
                onClick={() => setShowFAQModal(true)}
                className="hidden sm:inline-flex"
              />

              {/* User menu */}
              <HMenu as="div" className="relative">
                <HMenu.Button className="flex h-10 items-center gap-2.5 rounded-xl border border-transparent px-1 py-0 shadow-none hover:bg-gray-50 sm:border-gray-200 sm:bg-white sm:pl-1.5 sm:pr-2.5 sm:shadow-[0_1px_2px_0_rgb(16_24_40/0.04)]">
                  <Avatar size="sm" name={business?.name || user?.email} src={business?.logo_url} />
                  <span className="hidden min-w-0 text-left sm:block">
                    <span className="block max-w-[10rem] truncate text-sm font-semibold leading-4 text-gray-900">
                      {business?.name || 'My Business'}
                    </span>
                    <span className="block max-w-[10rem] truncate text-xs font-normal leading-4 text-gray-500">
                      {user?.email}
                    </span>
                  </span>
                  <ChevronDown className="hidden h-4 w-4 text-gray-400 sm:block" />
                </HMenu.Button>
                <Transition
                  as={React.Fragment}
                  enter="transition ease-out duration-100"
                  enterFrom="opacity-0 scale-95"
                  enterTo="opacity-100 scale-100"
                  leave="transition ease-in duration-75"
                  leaveFrom="opacity-100 scale-100"
                  leaveTo="opacity-0 scale-95"
                >
                  <HMenu.Items className="absolute right-0 z-40 mt-2 w-60 origin-top-right rounded-xl border border-gray-100 bg-white p-1 shadow-popover focus:outline-none">
                    <div className="border-b border-gray-100 px-3 py-2.5">
                      <p className="truncate text-sm font-semibold text-gray-900">
                        {business?.name || 'My Business'}
                      </p>
                      <p className="truncate text-xs text-gray-500">{user?.email}</p>
                    </div>
                    <div className="py-1">
                      {[
                        { label: 'Settings', icon: Settings, onClick: () => navigate('/settings') },
                        { label: 'Help & FAQ', icon: HelpCircle, onClick: () => setShowFAQModal(true) },
                        { label: 'Contact support', icon: MessageCircle, onClick: () => setShowContactModal(true) },
                      ].map((item) => (
                        <HMenu.Item key={item.label}>
                          {({ active }) => (
                            <button
                              onClick={item.onClick}
                              className={clsx(
                                'flex w-full items-center justify-start gap-2.5 rounded-lg px-3 py-2 text-sm font-normal text-gray-700 shadow-none',
                                active && 'bg-gray-50'
                              )}
                            >
                              <item.icon className="h-4 w-4 text-gray-400" />
                              {item.label}
                            </button>
                          )}
                        </HMenu.Item>
                      ))}
                    </div>
                    <div className="border-t border-gray-100 pt-1">
                      <HMenu.Item>
                        {({ active }) => (
                          <button
                            onClick={handleSignOut}
                            className={clsx(
                              'flex w-full items-center justify-start gap-2.5 rounded-lg px-3 py-2 text-sm font-normal text-red-600 shadow-none',
                              active && 'bg-red-50'
                            )}
                          >
                            <LogOut className="h-4 w-4" />
                            Sign out
                          </button>
                        )}
                      </HMenu.Item>
                    </div>
                  </HMenu.Items>
                </Transition>
              </HMenu>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] px-4 pb-28 pt-5 sm:px-6 sm:pt-6 lg:px-8 lg:pb-10">
          <Outlet />
        </main>
      </div>

      {/* Mobile bottom tab bar */}
      <nav
        className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-gray-100 bg-white/95 backdrop-blur-md lg:hidden"
        aria-label="Primary"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {mobileTabs.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                to={item.href}
                className={clsx(
                  'flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium',
                  active ? 'text-primary-600' : 'text-gray-500'
                )}
              >
                <span
                  className={clsx(
                    'flex h-7 w-12 items-center justify-center rounded-full transition-colors',
                    active && 'bg-primary-50'
                  )}
                >
                  <item.icon className="h-5 w-5" />
                </span>
                {item.short ?? item.name}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className={clsx(
              'flex flex-col items-center gap-1 rounded-none px-0 py-2.5 text-[11px] font-medium shadow-none',
              mobileTabs.some((t) => isActive(t.href)) ? 'text-gray-500' : 'text-primary-600'
            )}
          >
            <span
              className={clsx(
                'flex h-7 w-12 items-center justify-center rounded-full',
                !mobileTabs.some((t) => isActive(t.href)) && 'bg-primary-50'
              )}
            >
              <Menu className="h-5 w-5" />
            </span>
            More
          </button>
        </div>
      </nav>

      {/* Quick search / command palette */}
      <QuickSearch
        open={showSearch}
        onClose={() => setShowSearch(false)}
        items={allItems}
        onHelp={() => {
          setShowSearch(false);
          setShowFAQModal(true);
        }}
      />

      {/* Contact Modal */}
      <Modal
        open={showContactModal}
        onClose={() => setShowContactModal(false)}
        title="Contact support"
        description="We usually reply within one business day."
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowContactModal(false)}>
              Cancel
            </Button>
            <Button type="submit" form="contact-form" loading={submittingContact} icon={Send}>
              {submittingContact ? 'Sending…' : 'Send message'}
            </Button>
          </>
        }
      >
        <form id="contact-form" onSubmit={handleContactSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" required>
              <input
                type="text"
                required
                value={contactForm.name}
                onChange={(e) => setContactForm((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="Your full name"
              />
            </Field>
            <Field label="Email" required>
              <input
                type="email"
                required
                value={contactForm.email}
                onChange={(e) => setContactForm((prev) => ({ ...prev, email: e.target.value }))}
                placeholder="your@email.com"
              />
            </Field>
          </div>
          <Field label="Subject">
            <input
              type="text"
              value={contactForm.subject}
              onChange={(e) => setContactForm((prev) => ({ ...prev, subject: e.target.value }))}
              placeholder="Brief description of your inquiry"
            />
          </Field>
          <Field label="Message" required>
            <textarea
              required
              rows={5}
              value={contactForm.message}
              onChange={(e) => setContactForm((prev) => ({ ...prev, message: e.target.value }))}
              placeholder="Describe your question or issue in detail…"
            />
          </Field>
        </form>
      </Modal>

      {/* FAQ Modal */}
      <Modal
        open={showFAQModal}
        onClose={() => setShowFAQModal(false)}
        title="Help & FAQ"
        description="Answers to the most common questions."
        size="lg"
      >
        <div className="divide-y divide-gray-100">
          {faqData.map((faq) => (
            <details key={faq.question} className="group py-3 first:pt-0">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium text-gray-900 [&::-webkit-details-marker]:hidden">
                {faq.question}
                <ChevronDown className="h-4 w-4 shrink-0 text-gray-400 transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-2 text-sm leading-relaxed text-gray-600">{faq.answer}</p>
            </details>
          ))}
        </div>

        <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-primary-100 bg-primary-50/60 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-gray-900">Still need help?</p>
            <p className="text-sm text-gray-600">Our team is happy to answer your questions.</p>
          </div>
          <Button
            icon={MessageCircle}
            onClick={() => {
              setShowFAQModal(false);
              setShowContactModal(true);
            }}
          >
            Contact support
          </Button>
        </div>
      </Modal>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Quick search – jump to any page from the keyboard                          */
/* -------------------------------------------------------------------------- */

function QuickSearch({
  open,
  onClose,
  items,
  onHelp,
}: {
  open: boolean;
  onClose: () => void;
  items: NavItem[];
  onHelp: () => void;
}) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = [
      ...items.map((i) => ({ label: i.name, icon: i.icon, hint: 'Page', run: () => navigate(i.href) })),
      { label: 'Help & FAQ', icon: HelpCircle, hint: 'Support', run: onHelp },
    ];
    return q ? base.filter((r) => r.label.toLowerCase().includes(q)) : base;
  }, [items, query, navigate, onHelp]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  useEffect(() => setIndex(0), [query]);

  const run = (i: number) => {
    const r = results[i];
    if (!r) return;
    r.run();
    onClose();
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]">
      <div className="absolute inset-0 animate-fade-in bg-gray-950/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative w-full max-w-lg animate-scale-in overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-popover">
        <div className="flex items-center gap-3 border-b border-gray-100 px-4">
          <Search className="h-5 w-5 text-gray-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setIndex((i) => Math.min(i + 1, results.length - 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setIndex((i) => Math.max(i - 1, 0));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                run(index);
              } else if (e.key === 'Escape') {
                onClose();
              }
            }}
            placeholder="Search pages…"
            className="h-14 rounded-none border-0 px-0 shadow-none focus:ring-0"
            type="text"
          />
          <kbd className="rounded-md border border-gray-200 bg-gray-50 px-1.5 py-0.5 text-[11px] font-medium text-gray-500">
            Esc
          </kbd>
        </div>
        <ul className="scrollbar-thin max-h-80 overflow-y-auto p-2">
          {results.length === 0 && (
            <li className="px-3 py-8 text-center text-sm text-gray-500">No results for “{query}”</li>
          )}
          {results.map((r, i) => (
            <li key={r.label}>
              <button
                type="button"
                onMouseEnter={() => setIndex(i)}
                onClick={() => run(i)}
                className={clsx(
                  'flex w-full items-center justify-start gap-3 rounded-xl px-3 py-2.5 text-sm font-medium shadow-none',
                  i === index ? 'bg-primary-50 text-primary-700' : 'text-gray-700'
                )}
              >
                <r.icon className={clsx('h-5 w-5', i === index ? 'text-primary-600' : 'text-gray-400')} />
                <span className="flex-1 text-left">{r.label}</span>
                <span className="text-xs font-normal text-gray-400">{r.hint}</span>
                {i === index && <ArrowRight className="h-4 w-4" />}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

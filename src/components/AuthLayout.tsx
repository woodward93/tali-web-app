import React from 'react';
import { Link } from 'react-router-dom';
import { Logo } from './ui';
import { ArrowUpRight, CheckCircle, FileText, Package, Receipt } from './ui/icons';

/**
 * Split-screen shell used by every authentication page: the form on the left,
 * a branded product preview on the right (desktop only).
 */
export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-[100dvh] bg-white">
      {/* Form column */}
      <div className="flex w-full flex-col px-5 py-6 sm:px-10 lg:w-[46%] lg:px-14 xl:px-20">
        <Link to="/auth" aria-label="tali home" className="self-start">
          <Logo size="md" />
        </Link>

        <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-10">
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900 sm:text-[1.75rem]">
            {title}
          </h1>
          {subtitle && <p className="mt-2 text-sm text-gray-500 sm:text-base">{subtitle}</p>}
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-8 text-center text-sm text-gray-500">{footer}</div>}
        </div>

        <p className="text-center text-xs text-gray-400 lg:text-left">
          © {new Date().getFullYear()} tali · Bookkeeping for growing businesses
        </p>
      </div>

      {/* Brand column */}
      <div className="relative hidden flex-1 overflow-hidden bg-primary-600 lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        {/* Decorative background */}
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -right-32 -top-32 h-[28rem] w-[28rem] rounded-full bg-primary-400/40 blur-3xl" />
          <div className="absolute -bottom-40 -left-24 h-[26rem] w-[26rem] rounded-full bg-primary-800/50 blur-3xl" />
          <div
            className="absolute inset-0 opacity-[0.08]"
            style={{
              backgroundImage:
                'linear-gradient(to right, white 1px, transparent 1px), linear-gradient(to bottom, white 1px, transparent 1px)',
              backgroundSize: '44px 44px',
              maskImage: 'radial-gradient(ellipse at center, black 30%, transparent 75%)',
              WebkitMaskImage: 'radial-gradient(ellipse at center, black 30%, transparent 75%)',
            }}
          />
        </div>

        <div className="relative max-w-lg">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-primary-50 ring-1 ring-inset ring-white/20">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
            Built for small businesses
          </p>
          <h2 className="mt-5 text-3xl font-semibold leading-tight tracking-tight text-white xl:text-4xl">
            Manage your business with ease.
          </h2>
          <p className="mt-3 text-base text-primary-100">
            Track inventory, record transactions, issue receipts &amp; invoices and grow your
            business — all in one place.
          </p>
        </div>

        {/* Product preview */}
        <div className="relative mt-10 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <PreviewStat label="Total sales" value="₦4,820,500" trend="+12.5%" />
            <PreviewStat label="Outstanding" value="₦356,300" trend="+2.1%" />
          </div>
          <div className="rounded-2xl bg-white p-5 shadow-2xl shadow-primary-900/30">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-gray-900">Cash flow</p>
                <p className="text-xs text-gray-500">Sales vs. expenses, last 6 months</p>
              </div>
              <span className="rounded-lg border border-gray-200 px-2 py-1 text-[11px] font-medium text-gray-600">
                6M
              </span>
            </div>
            <div className="mt-5 flex h-28 items-end gap-3">
              {[
                [55, 30],
                [70, 38],
                [62, 45],
                [85, 40],
                [74, 50],
                [96, 44],
              ].map(([s, e], i) => (
                <div key={i} className="flex h-full flex-1 items-end gap-1">
                  <div className="flex-1 rounded-t-md bg-primary-600" style={{ height: `${s}%` }} />
                  <div className="flex-1 rounded-t-md bg-primary-100" style={{ height: `${e}%` }} />
                </div>
              ))}
            </div>
            <div className="mt-4 space-y-2.5 border-t border-gray-100 pt-4">
              <PreviewRow icon={Receipt} name="INV-0042 · Adaeze Stores" amount="₦125,000" status="Paid" />
              <PreviewRow icon={FileText} name="INV-0041 · Kola Foods" amount="₦48,750" status="Pending" />
              <PreviewRow icon={Package} name="Low stock · Rice 50kg" amount="3 left" status="Restock" />
            </div>
          </div>
          <ul className="flex flex-wrap gap-x-6 gap-y-2 pt-2 text-sm text-primary-50">
            {['Receipts & invoices', 'Inventory alerts', 'Bank reconciliation'].map((f) => (
              <li key={f} className="inline-flex items-center gap-1.5">
                <CheckCircle className="h-4 w-4 text-primary-200" />
                {f}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function PreviewStat({ label, value, trend }: { label: string; value: string; trend: string }) {
  return (
    <div className="rounded-2xl bg-white/10 p-4 ring-1 ring-inset ring-white/20 backdrop-blur">
      <p className="text-xs text-primary-100">{label}</p>
      <p className="mt-1 text-xl font-semibold text-white">{value}</p>
      <p className="mt-1 inline-flex items-center gap-0.5 text-xs font-semibold text-emerald-300">
        <ArrowUpRight className="h-3.5 w-3.5" stroke={2.25} />
        {trend}
        <span className="ml-1 font-normal text-primary-100">vs last month</span>
      </p>
    </div>
  );
}

function PreviewRow({
  icon: Icon,
  name,
  amount,
  status,
}: {
  icon: typeof Receipt;
  name: string;
  amount: string;
  status: string;
}) {
  const tone =
    status === 'Paid'
      ? 'bg-emerald-50 text-emerald-700'
      : status === 'Pending'
      ? 'bg-amber-50 text-amber-700'
      : 'bg-red-50 text-red-700';
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gray-50 text-gray-500">
        <Icon className="h-4 w-4" />
      </span>
      <span className="flex-1 truncate text-xs font-medium text-gray-700">{name}</span>
      <span className="text-xs font-semibold text-gray-900">{amount}</span>
      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${tone}`}>{status}</span>
    </div>
  );
}

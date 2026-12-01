/**
 * tali UI kit – small, composable primitives shared by every page so the
 * product looks and behaves the same everywhere.
 */
import React, { Fragment, forwardRef, useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import type { LinkProps } from 'react-router-dom';
import { Menu as HMenu, Transition } from '@headlessui/react';
import clsx from 'clsx';
import {
  ArrowDownRight,
  ArrowUpRight,
  Calculator,
  Eye,
  EyeOff,
  Inbox,
  Loader2,
  MoreHorizontal,
  Search,
  X,
} from './icons';
import type { IconComponent } from './icons';

export { clsx as cn };

/* -------------------------------------------------------------------------- */
/* Logo                                                                       */
/* -------------------------------------------------------------------------- */

export function Logo({
  size = 'md',
  className,
  inverted = false,
}: {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  inverted?: boolean;
}) {
  const s = {
    sm: { icon: 'h-6 w-6', text: 'text-xl' },
    md: { icon: 'h-7 w-7', text: 'text-2xl' },
    lg: { icon: 'h-10 w-10', text: 'text-4xl' },
  }[size];
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-2',
        inverted ? 'text-white' : 'text-primary-600',
        className
      )}
    >
      <Calculator className={s.icon} />
      <span className={clsx(s.text, 'font-bold tracking-tight')}>tali</span>
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Buttons                                                                    */
/* -------------------------------------------------------------------------- */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-soft' | 'soft';
type ButtonSize = 'sm' | 'md' | 'lg';

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    'bg-primary-600 text-white hover:bg-primary-700 active:bg-primary-800 shadow-[0_1px_2px_0_rgb(16_24_40/0.08),inset_0_1px_0_0_rgb(255_255_255/0.12)]',
  secondary:
    'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 hover:text-gray-900 shadow-[0_1px_2px_0_rgb(16_24_40/0.04)]',
  ghost: 'bg-transparent text-gray-600 hover:bg-gray-100 hover:text-gray-900 shadow-none',
  soft: 'bg-primary-50 text-primary-700 hover:bg-primary-100 shadow-none',
  danger:
    'bg-red-600 text-white hover:bg-red-700 active:bg-red-800 shadow-[0_1px_2px_0_rgb(16_24_40/0.08)]',
  'danger-soft': 'bg-red-50 text-red-700 hover:bg-red-100 shadow-none',
};

const buttonSizes: Record<ButtonSize, string> = {
  sm: 'h-8 gap-1.5 rounded-lg px-3 py-0 text-xs',
  md: 'h-10 gap-2 rounded-xl px-4 py-0 text-sm',
  lg: 'h-12 gap-2 rounded-xl px-5 py-0 text-sm sm:text-base',
};

export function buttonClass(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  className?: string
) {
  return clsx(
    'inline-flex items-center justify-center whitespace-nowrap font-medium transition-all duration-150',
    'focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-500/20',
    'disabled:pointer-events-none disabled:opacity-60',
    buttonVariants[variant],
    buttonSizes[size],
    className
  );
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: IconComponent;
  iconRight?: IconComponent;
  fullWidth?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      loading = false,
      icon: Icon,
      iconRight: IconRight,
      fullWidth,
      className,
      children,
      disabled,
      type = 'button',
      ...props
    },
    ref
  ) => {
    const iconCls = size === 'sm' ? 'h-4 w-4' : 'h-[18px] w-[18px]';
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        className={buttonClass(variant, size, clsx(fullWidth && 'w-full', className))}
        {...props}
      >
        {loading ? (
          <Loader2 className={clsx(iconCls, 'animate-spin')} />
        ) : (
          Icon && <Icon className={clsx(iconCls, '-ml-0.5 shrink-0')} />
        )}
        {children}
        {IconRight && !loading && <IconRight className={clsx(iconCls, '-mr-0.5 shrink-0')} />}
      </button>
    );
  }
);
Button.displayName = 'Button';

export function ButtonLink({
  variant = 'primary',
  size = 'md',
  icon: Icon,
  className,
  children,
  ...props
}: LinkProps & { variant?: ButtonVariant; size?: ButtonSize; icon?: IconComponent }) {
  return (
    <Link className={buttonClass(variant, size, className)} {...props}>
      {Icon && <Icon className="-ml-0.5 h-[18px] w-[18px]" />}
      {children}
    </Link>
  );
}

export const IconButton = forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    icon: IconComponent;
    label: string;
    tone?: 'default' | 'primary' | 'danger';
    size?: 'sm' | 'md';
    bordered?: boolean;
  }
>(({ icon: Icon, label, tone = 'default', size = 'md', bordered, className, ...props }, ref) => (
  <button
    ref={ref}
    type="button"
    aria-label={label}
    title={label}
    className={clsx(
      'inline-flex shrink-0 items-center justify-center p-0 transition-colors duration-150',
      'focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-500/20',
      size === 'sm' ? 'h-8 w-8 rounded-lg' : 'h-10 w-10 rounded-xl',
      bordered && 'border border-gray-200 bg-white shadow-[0_1px_2px_0_rgb(16_24_40/0.04)]',
      tone === 'default' && 'text-gray-500 hover:bg-gray-100 hover:text-gray-900',
      tone === 'primary' && 'text-gray-500 hover:bg-primary-50 hover:text-primary-600',
      tone === 'danger' && 'text-gray-500 hover:bg-red-50 hover:text-red-600',
      className
    )}
    {...props}
  >
    <Icon className={size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} />
  </button>
));
IconButton.displayName = 'IconButton';

/* -------------------------------------------------------------------------- */
/* Layout: Card / PageHeader / Section                                        */
/* -------------------------------------------------------------------------- */

export function Card({
  className,
  children,
  padded = true,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { padded?: boolean }) {
  return (
    <div
      className={clsx(
        'rounded-2xl border border-gray-100 bg-white shadow-card',
        padded && 'p-5 sm:p-6',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  description,
  action,
  icon: Icon,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  icon?: IconComponent;
  className?: string;
}) {
  return (
    <div className={clsx('flex items-start justify-between gap-4', className)}>
      <div className="flex min-w-0 items-start gap-3">
        {Icon && (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gray-100 bg-gray-50 text-gray-600">
            <Icon className="h-[18px] w-[18px]" />
          </span>
        )}
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-gray-900">{title}</h3>
          {description && <p className="mt-0.5 text-sm text-gray-500">{description}</p>}
        </div>
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={clsx(
        'flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between',
        className
      )}
    >
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-gray-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Stat card                                                                  */
/* -------------------------------------------------------------------------- */

export function StatCard({
  icon: Icon,
  label,
  value,
  trend,
  trendLabel,
  hint,
  tone = 'neutral',
  className,
}: {
  icon: IconComponent;
  label: string;
  value: React.ReactNode;
  /** Percentage change; positive renders green, negative red */
  trend?: number | null;
  trendLabel?: string;
  hint?: React.ReactNode;
  tone?: 'neutral' | 'primary' | 'success' | 'warning' | 'danger';
  className?: string;
}) {
  const toneCls = {
    neutral: 'text-gray-600 bg-gray-50 border-gray-100',
    primary: 'text-primary-600 bg-primary-50 border-primary-100',
    success: 'text-emerald-600 bg-emerald-50 border-emerald-100',
    warning: 'text-amber-600 bg-amber-50 border-amber-100',
    danger: 'text-red-600 bg-red-50 border-red-100',
  }[tone];
  const up = (trend ?? 0) >= 0;
  return (
    <Card padded={false} className={clsx('flex flex-col p-4 sm:p-5', className)}>
      <span
        className={clsx(
          'flex h-9 w-9 items-center justify-center rounded-xl border sm:h-10 sm:w-10',
          toneCls
        )}
      >
        <Icon className="h-5 w-5" />
      </span>
      <p className="tabular mt-3 break-words text-lg font-semibold leading-tight tracking-tight text-gray-900 sm:mt-4 sm:text-2xl">
        {value}
      </p>
      <p className="mt-1 text-xs text-gray-500 sm:text-sm">{label}</p>
      {(trend !== undefined && trend !== null) || hint ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs sm:mt-3">
          {trend !== undefined && trend !== null && (
            <span
              className={clsx(
                'inline-flex items-center gap-0.5 font-semibold',
                up ? 'text-emerald-600' : 'text-red-600'
              )}
            >
              {up ? (
                <ArrowUpRight className="h-3.5 w-3.5" stroke={2.25} />
              ) : (
                <ArrowDownRight className="h-3.5 w-3.5" stroke={2.25} />
              )}
              {up ? '+' : ''}
              {trend.toFixed(1)}%
            </span>
          )}
          {trendLabel && <span className="text-gray-500">{trendLabel}</span>}
          {hint && <span className="text-gray-500">{hint}</span>}
        </div>
      ) : null}
    </Card>
  );
}

/** Amount with a de-emphasised currency code suffix. */
export function Money({ value, currency }: { value: string; currency?: string | null }) {
  const code = (currency || '').split(' - ')[0];
  return (
    <span className="tabular">
      {value}
      {code && <span className="ml-1 text-[0.62em] font-medium text-gray-400">{code}</span>}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Badges                                                                     */
/* -------------------------------------------------------------------------- */

export type BadgeTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'primary';

const badgeTones: Record<BadgeTone, string> = {
  success: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15',
  warning: 'bg-amber-50 text-amber-700 ring-amber-600/15',
  danger: 'bg-red-50 text-red-700 ring-red-600/15',
  info: 'bg-sky-50 text-sky-700 ring-sky-600/15',
  primary: 'bg-primary-50 text-primary-700 ring-primary-600/15',
  neutral: 'bg-gray-50 text-gray-600 ring-gray-500/15',
};

const dotTones: Record<BadgeTone, string> = {
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  danger: 'bg-red-500',
  info: 'bg-sky-500',
  primary: 'bg-primary-500',
  neutral: 'bg-gray-400',
};

export function Badge({
  tone = 'neutral',
  dot = false,
  className,
  children,
}: {
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
        badgeTones[tone],
        className
      )}
    >
      {dot && <span className={clsx('h-1.5 w-1.5 rounded-full', dotTones[tone])} />}
      {children}
    </span>
  );
}

const STATUS_TONES: Record<string, BadgeTone> = {
  paid: 'success',
  completed: 'success',
  active: 'success',
  success: 'success',
  delivered: 'success',
  sale: 'success',
  receipt: 'success',
  partially_paid: 'warning',
  pending: 'warning',
  processing: 'warning',
  draft: 'neutral',
  unpaid: 'danger',
  failed: 'danger',
  cancelled: 'danger',
  overdue: 'danger',
  expense: 'danger',
  invoice: 'primary',
  shipped: 'info',
};

/** Badge whose colour is derived from a status keyword (paid, unpaid, …). */
export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const key = (status || '').toLowerCase();
  const text = key.replace(/_/g, ' ');
  return (
    <Badge tone={STATUS_TONES[key] ?? 'neutral'} dot>
      {label ?? text.charAt(0).toUpperCase() + text.slice(1)}
    </Badge>
  );
}

/* -------------------------------------------------------------------------- */
/* Form fields                                                                */
/* -------------------------------------------------------------------------- */

export function Field({
  label,
  hint,
  error,
  required,
  htmlFor,
  className,
  children,
}: {
  label?: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  required?: boolean;
  htmlFor?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={htmlFor}>
          {label}
          {required && <span className="ml-0.5 text-red-500">*</span>}
        </label>
      )}
      {children}
      {error ? <p className="form-error">{error}</p> : hint ? <p className="form-helper">{hint}</p> : null}
    </div>
  );
}

export const Input = forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & { icon?: IconComponent; trailing?: React.ReactNode }
>(({ icon: Icon, trailing, className, ...props }, ref) => (
  <div className="relative w-full">
    {Icon && (
      <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-gray-400">
        <Icon className="h-[18px] w-[18px]" />
      </span>
    )}
    <input ref={ref} className={clsx(Icon && 'pl-10', trailing && 'pr-11', className)} {...props} />
    {trailing && <div className="absolute inset-y-0 right-0 flex items-center pr-1.5">{trailing}</div>}
  </div>
));
Input.displayName = 'Input';

export const PasswordInput = forwardRef<
  HTMLInputElement,
  Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> & { icon?: IconComponent }
>((props, ref) => {
  const [show, setShow] = useState(false);
  return (
    <Input
      ref={ref}
      type={show ? 'text' : 'password'}
      {...props}
      trailing={
        <IconButton
          size="sm"
          icon={show ? EyeOff : Eye}
          label={show ? 'Hide password' : 'Show password'}
          onClick={() => setShow((v) => !v)}
          tabIndex={-1}
        />
      }
    />
  );
});
PasswordInput.displayName = 'PasswordInput';

export function SearchInput({
  value,
  onChange,
  placeholder = 'Search…',
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={clsx('relative', className)}>
      <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-gray-400">
        <Search className="h-[18px] w-[18px]" />
      </span>
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="pl-10"
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Segmented control (date ranges, tabs, toggles)                             */
/* -------------------------------------------------------------------------- */

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className,
  size = 'md',
}: {
  options: { value: T; label: React.ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
  size?: 'sm' | 'md';
}) {
  return (
    <div
      role="tablist"
      className={clsx(
        'scrollbar-none inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-xl border border-gray-200 bg-gray-50 p-1',
        className
      )}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={clsx(
              'shrink-0 whitespace-nowrap rounded-lg font-medium shadow-none transition-all',
              size === 'sm' ? 'h-7 px-2.5 py-0 text-xs' : 'h-8 px-3 py-0 text-sm',
              active
                ? 'bg-white text-gray-900 shadow-[0_1px_2px_0_rgb(16_24_40/0.08)] ring-1 ring-gray-200'
                : 'text-gray-500 hover:text-gray-900'
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Modal – centred dialog on desktop, bottom sheet on mobile                  */
/* -------------------------------------------------------------------------- */

export function Modal({
  open,
  onClose,
  title,
  description,
  size = 'md',
  footer,
  children,
  bodyClassName,
}: {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  description?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  footer?: React.ReactNode;
  children: React.ReactNode;
  bodyClassName?: string;
}) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const width = {
    sm: 'sm:max-w-md',
    md: 'sm:max-w-lg',
    lg: 'sm:max-w-2xl',
    xl: 'sm:max-w-4xl',
    '2xl': 'sm:max-w-6xl',
  }[size];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="absolute inset-0 animate-fade-in bg-gray-950/40 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        className={clsx(
          'relative flex max-h-[92dvh] w-full animate-slide-up flex-col overflow-hidden rounded-t-3xl bg-white shadow-popover sm:max-h-[90vh] sm:animate-scale-in sm:rounded-2xl',
          width
        )}
      >
        <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-gray-200 sm:hidden" />
        {title && (
          <div className="flex shrink-0 items-start justify-between gap-4 border-b border-gray-100 px-5 py-4 sm:px-6">
            <div className="min-w-0">
              <h2 id={titleId} className="text-base font-semibold text-gray-900 sm:text-lg">
                {title}
              </h2>
              {description && <p className="mt-0.5 text-sm text-gray-500">{description}</p>}
            </div>
            <IconButton icon={X} label="Close" size="sm" onClick={onClose} className="-mr-1.5" />
          </div>
        )}
        <div className={clsx('scrollbar-thin flex-1 overflow-y-auto px-5 py-5 sm:px-6', bodyClassName)}>
          {children}
        </div>
        {footer && (
          <div className="pb-safe flex shrink-0 flex-col-reverse gap-2 border-t border-gray-100 bg-gray-50/60 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Dropdown menu                                                              */
/* -------------------------------------------------------------------------- */

export interface MenuItem {
  label: string;
  icon?: IconComponent;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}

export function DropdownMenu({
  items,
  trigger,
  align = 'right',
  label = 'More actions',
}: {
  items: MenuItem[];
  trigger?: React.ReactNode;
  align?: 'left' | 'right';
  label?: string;
}) {
  return (
    <HMenu as="div" className="relative inline-block text-left">
      {trigger ? (
        <HMenu.Button as={Fragment}>{trigger}</HMenu.Button>
      ) : (
        <HMenu.Button
          aria-label={label}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg p-0 text-gray-500 hover:bg-gray-100 hover:text-gray-900"
        >
          <MoreHorizontal className="h-[18px] w-[18px]" />
        </HMenu.Button>
      )}
      <Transition
        as={Fragment}
        enter="transition ease-out duration-100"
        enterFrom="transform opacity-0 scale-95"
        enterTo="transform opacity-100 scale-100"
        leave="transition ease-in duration-75"
        leaveFrom="transform opacity-100 scale-100"
        leaveTo="transform opacity-0 scale-95"
      >
        <HMenu.Items
          className={clsx(
            'absolute z-30 mt-1.5 min-w-[11rem] origin-top-right rounded-xl border border-gray-100 bg-white p-1 shadow-popover focus:outline-none',
            align === 'right' ? 'right-0' : 'left-0'
          )}
        >
          {items.map((item) => (
            <HMenu.Item key={item.label} disabled={item.disabled}>
              {({ active }) => (
                <button
                  type="button"
                  onClick={item.onClick}
                  className={clsx(
                    'flex w-full items-center justify-start gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-normal shadow-none',
                    item.danger ? 'text-red-600' : 'text-gray-700',
                    active && (item.danger ? 'bg-red-50' : 'bg-gray-50')
                  )}
                >
                  {item.icon && <item.icon className="h-4 w-4 shrink-0" />}
                  {item.label}
                </button>
              )}
            </HMenu.Item>
          ))}
        </HMenu.Items>
      </Transition>
    </HMenu>
  );
}

/* -------------------------------------------------------------------------- */
/* Feedback: empty states, spinners, skeletons                                */
/* -------------------------------------------------------------------------- */

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  className,
}: {
  icon?: IconComponent;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={clsx('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-gray-100 bg-gray-50 text-gray-400">
        <Icon className="h-6 w-6" />
      </span>
      <h3 className="mt-4 text-sm font-semibold text-gray-900">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-gray-500">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={clsx('h-5 w-5 animate-spin text-primary-600', className)} />;
}

export function PageLoader({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 text-sm text-gray-500">
      <Spinner className="h-7 w-7" />
      {label}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx('animate-pulse rounded-lg bg-gray-100', className)} />;
}

/* -------------------------------------------------------------------------- */
/* Avatar                                                                     */
/* -------------------------------------------------------------------------- */

const AVATAR_TONES = [
  'bg-primary-50 text-primary-700',
  'bg-emerald-50 text-emerald-700',
  'bg-amber-50 text-amber-700',
  'bg-violet-50 text-violet-700',
  'bg-rose-50 text-rose-700',
  'bg-sky-50 text-sky-700',
];

export function Avatar({
  name,
  src,
  size = 'md',
  className,
}: {
  name?: string | null;
  src?: string | null;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const dim = { sm: 'h-8 w-8 text-xs', md: 'h-9 w-9 text-sm', lg: 'h-12 w-12 text-base' }[size];
  const initials =
    (name || '?')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join('') || '?';
  const tone = AVATAR_TONES[(name || '').length % AVATAR_TONES.length];
  if (src) {
    return (
      <img
        src={src}
        alt={name ? `${name} logo` : ''}
        className={clsx(dim, 'shrink-0 rounded-full bg-gray-100 object-cover ring-1 ring-gray-200', className)}
      />
    );
  }
  return (
    <span
      className={clsx(
        dim,
        tone,
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold ring-1 ring-inset ring-black/5',
        className
      )}
    >
      {initials}
    </span>
  );
}

/* -------------------------------------------------------------------------- */
/* Table helpers                                                              */
/* -------------------------------------------------------------------------- */

/** Card wrapper for tables: rounded, bordered, horizontally scrollable. */
export function TableCard({
  header,
  footer,
  children,
  className,
}: {
  header?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={clsx('overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-card', className)}>
      {header && <div className="border-b border-gray-100 px-5 py-4 sm:px-6">{header}</div>}
      <div className="scrollbar-thin overflow-x-auto">{children}</div>
      {footer && <div className="border-t border-gray-100 px-5 py-3 sm:px-6">{footer}</div>}
    </div>
  );
}

/** A labelled list row, used for mobile cards and side panels. */
export function ListRow({
  title,
  subtitle,
  leading,
  trailing,
  className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={clsx('flex items-center gap-3 py-3', className)}>
      {leading}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-gray-900">{title}</p>
        {subtitle && <p className="truncate text-xs text-gray-500">{subtitle}</p>}
      </div>
      {trailing && <div className="shrink-0 text-right">{trailing}</div>}
    </div>
  );
}

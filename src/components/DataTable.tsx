import React from 'react';
import clsx from 'clsx';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ChevronsUpDown, Inbox, Search } from './ui/icons';
import { EmptyState } from './ui';

interface Column<T> {
  key: keyof T | string;
  title: string;
  render?: (value: any, item: T) => React.ReactNode;
  sortable?: boolean;
  align?: 'left' | 'right';
}

interface DataTableProps<T> {
  data: T[];
  columns: Column<T>[];
  totalItems: number;
  page: number;
  perPage: number;
  search?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sortBy?: any;
  sortDirection?: 'asc' | 'desc';
  onPageChange: (page: number) => void;
  onPerPageChange: (perPage: number) => void;
  onSearchChange?: (search: string) => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onSort?: (field: any) => void;
  /** Optional title shown in the card header */
  title?: React.ReactNode;
  /** Optional controls rendered in the toolbar (filters, export…) */
  toolbar?: React.ReactNode;
  searchPlaceholder?: string;
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: React.ReactNode;
  emptyAction?: React.ReactNode;
}

export function DataTable<T extends Record<string, any>>({
  data,
  columns: rawColumns,
  totalItems,
  page,
  perPage,
  search,
  sortBy,
  sortDirection,
  onPageChange,
  onPerPageChange,
  onSearchChange,
  onSort,
  title,
  toolbar,
  searchPlaceholder = 'Search…',
  loading = false,
  emptyTitle = 'No records found',
  emptyDescription = 'Try adjusting your search or filters.',
  emptyAction,
}: DataTableProps<T>) {
  const columns = rawColumns;
  const totalPages = Math.max(1, Math.ceil(totalItems / perPage));
  const startItem = totalItems === 0 ? 0 : (page - 1) * perPage + 1;
  const endItem = Math.min(page * perPage, totalItems);

  const pages = Array.from({ length: totalPages }, (_, i) => i + 1).filter(
    (p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1
  );

  const isLast = (key: keyof T | string) => columns[columns.length - 1].key === key;

  return (
    <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-card">
      {/* Toolbar */}
      {(onSearchChange || title || toolbar) && (
        <div className="flex flex-col gap-3 border-b border-gray-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {title && <h3 className="truncate text-base font-semibold text-gray-900">{title}</h3>}
            {onSearchChange && (
              <div className="relative w-full sm:max-w-xs">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-gray-400">
                  <Search className="h-[18px] w-[18px]" />
                </span>
                <input
                  type="search"
                  value={search}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="h-10 py-0 pl-10"
                />
              </div>
            )}
          </div>
          {toolbar && <div className="flex flex-wrap items-center gap-2">{toolbar}</div>}
        </div>
      )}

      <div className="scrollbar-thin overflow-x-auto">
        <table className="min-w-full">
          <thead>
            <tr>
              {columns.map((column) => {
                const active = sortBy === column.key;
                const right = column.align === 'right' || (isLast(column.key) && column.title === 'Actions');
                return (
                  <th
                    key={column.key as string}
                    className={clsx(
                      'whitespace-nowrap',
                      right && 'text-right',
                      column.sortable && 'cursor-pointer select-none hover:text-gray-700'
                    )}
                    onClick={() => {
                      if (column.sortable && onSort) onSort(column.key);
                    }}
                    aria-sort={active ? (sortDirection === 'asc' ? 'ascending' : 'descending') : undefined}
                  >
                    <span className={clsx('inline-flex items-center gap-1', right && 'justify-end')}>
                      {column.title}
                      {column.sortable &&
                        (active ? (
                          sortDirection === 'asc' ? (
                            <ChevronUp className="h-3.5 w-3.5 text-gray-700" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5 text-gray-700" />
                          )
                        ) : (
                          <ChevronsUpDown className="h-3.5 w-3.5 text-gray-300" />
                        ))}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {loading &&
              data.length === 0 &&
              [...Array(5)].map((_, i) => (
                <tr key={`sk-${i}`}>
                  {columns.map((c) => (
                    <td key={c.key as string}>
                      <div className="h-4 w-3/4 animate-pulse rounded bg-gray-100" />
                    </td>
                  ))}
                </tr>
              ))}
            {data.map((item, index) => (
              <tr
                key={(item.id as string) ?? index}
                className={clsx('transition-colors hover:bg-gray-50/70', loading && 'opacity-60')}
              >
                {columns.map((column) => (
                  <td
                    key={column.key as string}
                    className={clsx(
                      'whitespace-nowrap',
                      (column.align === 'right' || (isLast(column.key) && column.title === 'Actions')) &&
                        'text-right'
                    )}
                  >
                    {column.render ? column.render(item[column.key as keyof T], item) : (item[column.key as keyof T] as React.ReactNode)}
                  </td>
                ))}
              </tr>
            ))}
            {!loading && data.length === 0 && (
              <tr>
                <td colSpan={columns.length} className="p-0">
                  <EmptyState
                    icon={Inbox}
                    title={emptyTitle}
                    description={emptyDescription}
                    action={emptyAction}
                  />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Footer / pagination */}
      <div className="flex flex-col gap-3 border-t border-gray-100 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 text-sm text-gray-500">
          <select
            value={perPage}
            onChange={(e) => onPerPageChange(Number(e.target.value))}
            className="h-8 w-auto rounded-lg py-0 pl-2.5 pr-8 text-sm"
            aria-label="Rows per page"
          >
            {[10, 20, 50, 100].map((n) => (
              <option key={n} value={n}>
                {n} / page
              </option>
            ))}
          </select>
          <span>
            {startItem}–{endItem} of {totalItems}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <PagerButton onClick={() => onPageChange(page - 1)} disabled={page <= 1} label="Previous page">
            <ChevronLeft className="h-4 w-4" />
          </PagerButton>
          {pages.map((p, i, arr) => (
            <React.Fragment key={p}>
              {i > 0 && arr[i - 1] !== p - 1 && <span className="px-1 text-sm text-gray-400">…</span>}
              <PagerButton onClick={() => onPageChange(p)} active={p === page} label={`Page ${p}`}>
                {p}
              </PagerButton>
            </React.Fragment>
          ))}
          <PagerButton
            onClick={() => onPageChange(page + 1)}
            disabled={page >= totalPages}
            label="Next page"
          >
            <ChevronRight className="h-4 w-4" />
          </PagerButton>
        </div>
      </div>
    </div>
  );
}

function PagerButton({
  children,
  onClick,
  disabled,
  active,
  label,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      className={clsx(
        'h-8 min-w-[2rem] rounded-lg px-2 py-0 text-sm font-medium shadow-none',
        active
          ? 'bg-primary-50 text-primary-700 ring-1 ring-inset ring-primary-200'
          : 'text-gray-600 hover:bg-gray-100'
      )}
    >
      {children}
    </button>
  );
}

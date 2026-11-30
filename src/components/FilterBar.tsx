import { X } from './ui/icons';
import { DateRangeFilter } from './DateRangeFilter';
import { DATE_RANGES } from '../lib/dateRanges';

interface FilterOption<T> {
  key: keyof T | string;
  label: string;
  type: 'select' | 'dateRange';
  options?: { value: string; label: string }[];
}

type DateFilterValue = { option: string; customRange?: { start: string; end: string } };

interface FilterBarProps<T> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  filters: Partial<T> | Record<string, any>;
  options: FilterOption<T>[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onFilterChange: (key: any, value: any) => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onFilterRemove: (key: any) => void;
  onFiltersClear: () => void;
  /** Render without the card chrome (e.g. inside a modal / sheet) */
  bare?: boolean;
}

export function FilterBar<T>({
  filters,
  options,
  onFilterChange,
  onFilterRemove,
  onFiltersClear,
  bare = false,
}: FilterBarProps<T>) {
  const activeFilters = Object.keys(filters).length;

  if (activeFilters === 0 && options.length === 0) {
    return null;
  }

  return (
    <div className={bare ? '' : 'rounded-2xl border border-gray-100 bg-white p-4 shadow-card sm:p-5'}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {options.map((option) => (
          <div key={option.key as string}>
            <label className="text-xs font-medium uppercase tracking-wide text-gray-500">{option.label}</label>
            {option.type === 'select' && option.options && (
              <select
                value={((filters as Record<string, string>)[option.key as string]) || ''}
                onChange={(e) => onFilterChange(option.key, e.target.value)}
              >
                <option value="">All</option>
                {option.options.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}
            {option.type === 'dateRange' && (
              <DateRangeFilter
                value={(filters as Record<string, DateFilterValue | undefined>)[option.key as string]?.option || ''}
                customRange={(filters as Record<string, DateFilterValue | undefined>)[option.key as string]?.customRange}
                onChange={(range) => onFilterChange(option.key, range)}
                onClear={() => onFilterRemove(option.key)}
              />
            )}
          </div>
        ))}
      </div>

      {activeFilters > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-4">
          {Object.entries(filters).map(([key, value]) => {
            const option = options.find((opt) => opt.key === key);
            if (!option) return null;

            let label = '';
            if (option.type === 'select') {
              const opt = option.options?.find((o) => o.value === value);
              label = `${option.label}: ${opt?.label || value}`;
            } else if (option.type === 'dateRange') {
              const range = value as { option: string; customRange?: { start: string; end: string } };
              const dateRange = DATE_RANGES.find((r) => r.value === range.option);
              if (range.option === 'custom') {
                label = `${option.label}: ${range.customRange?.start || '…'} to ${range.customRange?.end || '…'}`;
              } else {
                label = `${option.label}: ${dateRange?.label || 'Custom Range'}`;
              }
            }

            return (
              <span
                key={key}
                className="inline-flex items-center gap-1 rounded-full bg-primary-50 py-1 pl-3 pr-1 text-xs font-medium text-primary-700 ring-1 ring-inset ring-primary-100"
              >
                {label}
                <button
                  type="button"
                  onClick={() => onFilterRemove(key as keyof T)}
                  aria-label={`Remove ${option.label} filter`}
                  className="h-5 w-5 rounded-full p-0 shadow-none hover:bg-primary-100"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            );
          })}
          <button
            type="button"
            onClick={onFiltersClear}
            className="h-auto px-2 py-1 text-xs font-medium text-gray-500 shadow-none hover:text-gray-900"
          >
            Clear all
          </button>
        </div>
      )}
    </div>
  );
}

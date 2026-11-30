import {
  addDays,
  endOfMonth,
  endOfQuarter,
  endOfWeek,
  endOfYear,
  format,
  parseISO,
  startOfMonth,
  startOfQuarter,
  startOfWeek,
  startOfYear,
  subMonths,
  subQuarters,
  subWeeks,
  subYears,
} from 'date-fns';

export type DateRangeOption = {
  label: string;
  value: string;
  getRange: () => { start: string; end: string };
};

/** Value stored in a page's filter state by <DateRangeFilter>. */
export interface DateRangeFilterValue {
  option: string;
  customRange?: { start: string; end: string };
}

// Local calendar date (not UTC), so "today" is correct in every timezone
const day = (d: Date) => format(d, 'yyyy-MM-dd');
const today = () => new Date();

export const DATE_RANGES: DateRangeOption[] = [
  {
    label: 'Today',
    value: 'today',
    getRange: () => ({ start: day(today()), end: day(today()) }),
  },
  {
    label: 'This Week',
    value: 'this_week',
    getRange: () => ({ start: day(startOfWeek(today())), end: day(endOfWeek(today())) }),
  },
  {
    label: 'This Month',
    value: 'this_month',
    getRange: () => ({ start: day(startOfMonth(today())), end: day(endOfMonth(today())) }),
  },
  {
    label: 'This Quarter',
    value: 'this_quarter',
    getRange: () => ({ start: day(startOfQuarter(today())), end: day(endOfQuarter(today())) }),
  },
  {
    label: 'This Year',
    value: 'this_year',
    getRange: () => ({ start: day(startOfYear(today())), end: day(endOfYear(today())) }),
  },
  {
    label: 'Last Week',
    value: 'last_week',
    getRange: () => {
      const d = subWeeks(today(), 1);
      return { start: day(startOfWeek(d)), end: day(endOfWeek(d)) };
    },
  },
  {
    label: 'Last Month',
    value: 'last_month',
    getRange: () => {
      const d = subMonths(today(), 1);
      return { start: day(startOfMonth(d)), end: day(endOfMonth(d)) };
    },
  },
  {
    label: 'Last Quarter',
    value: 'last_quarter',
    getRange: () => {
      const d = subQuarters(today(), 1);
      return { start: day(startOfQuarter(d)), end: day(endOfQuarter(d)) };
    },
  },
  {
    label: 'Last Year',
    value: 'last_year',
    getRange: () => {
      const d = subYears(today(), 1);
      return { start: day(startOfYear(d)), end: day(endOfYear(d)) };
    },
  },
  {
    label: 'Custom Range',
    value: 'custom',
    getRange: () => ({ start: day(today()), end: day(today()) }),
  },
];

export const getDateRangeFromOption = (option: string, customRange?: { start: string; end: string }) => {
  if (option === 'custom' && customRange) {
    return {
      start: customRange.start,
      end: customRange.end,
    };
  }

  const dateRange = DATE_RANGES.find((range) => range.value === option);
  return dateRange ? dateRange.getRange() : null;
};

/**
 * Turn a date-range filter into query bounds for a timestamp column:
 * `from` is inclusive, `to` is exclusive (the day after the end date), so the
 * whole end day is included. Preset ranges are recomputed so they stay current.
 * Returns null when no usable range is set.
 */
export function getDateQueryBounds(
  value?: DateRangeFilterValue | null
): { from?: string; to?: string } | null {
  if (!value?.option) return null;
  const range =
    value.option === 'custom'
      ? value.customRange
      : getDateRangeFromOption(value.option) ?? value.customRange;
  if (!range) return null;

  let { start, end } = range;
  if (start && end && start > end) [start, end] = [end, start];

  const bounds: { from?: string; to?: string } = {};
  if (start) bounds.from = start;
  if (end) bounds.to = day(addDays(parseISO(end), 1));
  return bounds.from || bounds.to ? bounds : null;
}

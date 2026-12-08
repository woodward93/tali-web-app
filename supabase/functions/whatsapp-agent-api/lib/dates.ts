// Period handling in the business's time zone.

import { AgentError } from './util.ts';

export const PERIODS = [
  'today',
  'yesterday',
  'this_week',
  'last_week',
  'last_7_days',
  'this_month',
  'last_month',
  'last_30_days',
  'last_3_months',
  'last_6_months',
  'this_quarter',
  'this_year',
  'last_year',
  'all_time',
  'custom',
] as const;
export type Period = (typeof PERIODS)[number];

export interface Range {
  from: Date; // inclusive
  to: Date; // exclusive
  label: string;
}

/** Offset (ms) of `tz` from UTC at the given instant. */
function tzOffsetMs(tz: string, at: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/** Calendar date (y, m, d) of `at` in `tz`. */
function localYmd(tz: string, at: Date): { y: number; m: number; d: number; dow: number } {
  const local = new Date(at.getTime() + tzOffsetMs(tz, at));
  return { y: local.getUTCFullYear(), m: local.getUTCMonth(), d: local.getUTCDate(), dow: local.getUTCDay() };
}

/** UTC instant of local midnight for the calendar date y-m-d in `tz`. */
function localMidnight(tz: string, y: number, m: number, d: number): Date {
  const guess = new Date(Date.UTC(y, m, d));
  return new Date(guess.getTime() - tzOffsetMs(tz, guess));
}

export function validTimeZone(tz: string | undefined | null, fallback: string): string {
  if (!tz) return fallback;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return tz;
  } catch {
    return fallback;
  }
}

function parseYmd(s: string, field: string): { y: number; m: number; d: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  if (!match) throw new AgentError('VALIDATION', `${field} must be a date like 2026-12-31.`);
  return { y: Number(match[1]), m: Number(match[2]) - 1, d: Number(match[3]) };
}

export function resolveRange(period: Period, tz: string, now = new Date(), from?: string, to?: string): Range {
  const t = localYmd(tz, now);
  const mid = (y: number, m: number, d: number) => localMidnight(tz, y, m, d);
  const today = mid(t.y, t.m, t.d);
  const tomorrow = mid(t.y, t.m, t.d + 1);

  switch (period) {
    case 'today':
      return { from: today, to: tomorrow, label: 'Today' };
    case 'yesterday':
      return { from: mid(t.y, t.m, t.d - 1), to: today, label: 'Yesterday' };
    case 'this_week': {
      const back = (t.dow + 6) % 7; // weeks start on Monday
      return { from: mid(t.y, t.m, t.d - back), to: tomorrow, label: 'This week' };
    }
    case 'last_week': {
      const back = (t.dow + 6) % 7;
      return { from: mid(t.y, t.m, t.d - back - 7), to: mid(t.y, t.m, t.d - back), label: 'Last week' };
    }
    case 'last_7_days':
      return { from: mid(t.y, t.m, t.d - 6), to: tomorrow, label: 'Last 7 days' };
    case 'this_month':
      return { from: mid(t.y, t.m, 1), to: tomorrow, label: 'This month' };
    case 'last_month':
      return { from: mid(t.y, t.m - 1, 1), to: mid(t.y, t.m, 1), label: 'Last month' };
    case 'last_30_days':
      return { from: mid(t.y, t.m, t.d - 29), to: tomorrow, label: 'Last 30 days' };
    case 'last_3_months':
      return { from: mid(t.y, t.m - 3, t.d + 1), to: tomorrow, label: 'Last 3 months' };
    case 'last_6_months':
      return { from: mid(t.y, t.m - 6, t.d + 1), to: tomorrow, label: 'Last 6 months' };
    case 'this_quarter': {
      const qm = Math.floor(t.m / 3) * 3;
      return { from: mid(t.y, qm, 1), to: tomorrow, label: 'This quarter' };
    }
    case 'this_year':
      return { from: mid(t.y, 0, 1), to: tomorrow, label: 'This year' };
    case 'last_year':
      return { from: mid(t.y - 1, 0, 1), to: mid(t.y, 0, 1), label: 'Last year' };
    case 'all_time':
      return { from: new Date(Date.UTC(2000, 0, 1)), to: tomorrow, label: 'All time' };
    case 'custom': {
      if (!from) throw new AgentError('VALIDATION', 'from is required for a custom period.');
      const f = parseYmd(from, 'from');
      const e = to ? parseYmd(to, 'to') : { y: t.y, m: t.m, d: t.d };
      const start = mid(f.y, f.m, f.d);
      const end = mid(e.y, e.m, e.d + 1);
      if (end <= start) throw new AgentError('VALIDATION', 'to must be on or after from.');
      return { from: start, to: end, label: `${from} to ${to ?? 'today'}` };
    }
  }
}

/** The range of equal length right before `r`, for period-over-period comparison. */
export function previousRange(r: Range): Range {
  const len = r.to.getTime() - r.from.getTime();
  return { from: new Date(r.from.getTime() - len), to: r.from, label: 'Previous period' };
}

/**
 * Transaction date to store. The web app stores the chosen calendar day
 * ("2026-12-07", i.e. midnight UTC); we do the same so both look identical.
 */
export function transactionDate(input: string | undefined, tz: string, now = new Date()): string {
  if (input) {
    const { y, m, d } = parseYmd(input, 'date');
    return new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
  }
  const t = localYmd(tz, now);
  return new Date(Date.UTC(t.y, t.m, t.d)).toISOString().slice(0, 10);
}

/**
 * Because the app stores dates as midnight UTC of the calendar day, filter
 * transactions by calendar day rather than by local instant.
 */
export function dayBounds(r: Range, tz: string): { fromDay: string; toDay: string } {
  const f = localYmd(tz, r.from);
  const t = localYmd(tz, r.to);
  return {
    fromDay: new Date(Date.UTC(f.y, f.m, f.d)).toISOString(),
    toDay: new Date(Date.UTC(t.y, t.m, t.d)).toISOString(),
  };
}

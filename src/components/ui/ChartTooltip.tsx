import { formatMoney } from '../../lib/format';

/** Tooltip used by every Recharts chart in the app. */
export function ChartTooltip({
  active,
  payload,
  label,
  currency,
}: {
  active?: boolean;
  payload?: { name: string; value: number; color: string }[];
  label?: string;
  currency?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-gray-100 bg-white px-3 py-2.5 text-xs shadow-popover">
      <p className="mb-1.5 font-semibold text-gray-900">{label}</p>
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2 text-gray-600">
          <span className="h-2 w-2 rounded-sm" style={{ background: p.color }} />
          {p.name}
          <span className="tabular ml-auto pl-4 font-semibold text-gray-900">{formatMoney(p.value, currency)}</span>
        </p>
      ))}
    </div>
  );
}

/** Shared axis / grid styling so charts look the same everywhere. */
export const chartAxis = {
  axisLine: false,
  tickLine: false,
  tick: { fill: '#9CA3AF', fontSize: 12 },
} as const;

export const CHART_COLORS = {
  primary: '#0052CC',
  primarySoft: '#99C2FF',
  success: '#10B981',
  danger: '#F43F5E',
  grid: '#F1F2F4',
};

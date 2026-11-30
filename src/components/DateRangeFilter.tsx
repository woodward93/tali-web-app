import { format } from 'date-fns';
import { DATE_RANGES } from '../lib/dateRanges';

interface DateRangeFilterProps {
  /** Selected option; empty string means "All time" (no filter). */
  value: string;
  customRange?: { start: string; end: string };
  onChange: (range: { option: string; customRange?: { start: string; end: string } }) => void;
  /** Called when "All time" is chosen, so the filter can be removed. */
  onClear?: () => void;
}

export function DateRangeFilter({ value, customRange, onChange, onClear }: DateRangeFilterProps) {
  const showCustomRange = value === 'custom';

  const handleOptionChange = (option: string) => {
    if (!option) {
      onClear?.();
      return;
    }
    if (option === 'custom') {
      const today = format(new Date(), 'yyyy-MM-dd');
      onChange({
        option: 'custom',
        customRange: customRange?.start ? customRange : { start: today, end: today },
      });
      return;
    }
    const dateRange = DATE_RANGES.find((range) => range.value === option);
    if (dateRange) {
      onChange({ option, customRange: dateRange.getRange() });
    }
  };

  const setCustom = (patch: Partial<{ start: string; end: string }>) =>
    onChange({
      option: 'custom',
      customRange: { start: customRange?.start || '', end: customRange?.end || '', ...patch },
    });

  return (
    <div className="space-y-2">
      <select value={value} onChange={(e) => handleOptionChange(e.target.value)}>
        <option value="">All time</option>
        {DATE_RANGES.map((range) => (
          <option key={range.value} value={range.value}>
            {range.label}
          </option>
        ))}
      </select>

      {showCustomRange && (
        <div className="grid grid-cols-2 gap-2">
          <input
            type="date"
            aria-label="Start date"
            value={customRange?.start || ''}
            max={customRange?.end || undefined}
            onChange={(e) => setCustom({ start: e.target.value })}
          />
          <input
            type="date"
            aria-label="End date"
            value={customRange?.end || ''}
            min={customRange?.start || undefined}
            onChange={(e) => setCustom({ end: e.target.value })}
          />
        </div>
      )}
    </div>
  );
}

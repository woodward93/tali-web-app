import { useCallback, useEffect, useState } from 'react';
import type { DateRange } from '../lib/metrics';

type Fetcher<T> = (businessId: string, dateRange: DateRange, signal?: AbortSignal) => Promise<T>;

/**
 * Loads data for a business and date range, reloading when either changes.
 * Superseded requests are aborted so a slow response can't replace a newer one.
 * Previous data stays available while `loading`, and is cleared on failure so
 * figures from one range are never shown under another.
 */
export function useRangeData<T>(
  fetcher: Fetcher<T>,
  businessId: string | undefined,
  dateRange: DateRange
) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!businessId) return;
    const controller = new AbortController();
    setLoading(true);
    setError(false);

    fetcher(businessId, dateRange, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setData(result);
        setLoading(false);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        console.error('Error loading data:', err);
        setData(null);
        setError(true);
        setLoading(false);
      });

    return () => controller.abort();
  }, [fetcher, businessId, dateRange, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return { data, loading, error, retry };
}

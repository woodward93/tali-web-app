import { supabase } from './supabase';

// Plain fetch rather than supabase.functions.invoke: the shared client adds an
// x-application-name header that the functions' CORS policy doesn't allow.
export async function callFunction<T>(name: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();
  if (error) throw error;
  if (!session) throw new Error('Authentication required');

  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/${name}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    const details = await response.json().catch(() => null);
    throw new Error(details?.error || details?.message || `${name} failed (${response.status})`);
  }
  return response.json();
}

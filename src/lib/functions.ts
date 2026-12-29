import { supabase } from './supabase';

// Keeps the function's full reply, which can say how to put the problem right
export class FunctionError extends Error {
  constructor(message: string, readonly details: Record<string, unknown>) {
    super(message);
  }
}

// For functions shoppers use without signing in
export async function callPublicFunction<T>(name: string, body: unknown, options?: RequestInit): Promise<T> {
  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/${name}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    ...options,
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new FunctionError(data?.error || 'Something went wrong. Please try again.', data ?? {});
  }
  return data;
}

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

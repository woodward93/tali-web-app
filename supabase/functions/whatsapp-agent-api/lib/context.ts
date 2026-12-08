import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { currencyCode } from './util.ts';

export interface Env {
  supabaseUrl: string;
  anonKey: string;
  serviceRoleKey: string;
  agentSecret: string;
  appUrl: string;
  defaultTimeZone: string;
  defaultCallingCode: string;
}

export interface Business {
  id: string;
  user_id: string;
  name: string;
  preferred_currency?: string | null;
  currency?: string | null;
  country?: string | null;
  address?: string | null;
  logo_url?: string | null;
  [key: string]: unknown;
}

/** Before we know who the sender is. `admin` uses the service role. */
export interface Ctx {
  admin: SupabaseClient;
  env: Env;
  waId: string;
}

/**
 * A recognised Tali user. `db` is a client signed in as that user, so row level
 * security applies exactly as in the web app; `accessToken` is used to call
 * Tali's existing edge functions on the user's behalf.
 */
export interface LinkedCtx extends Ctx {
  db: SupabaseClient;
  accessToken: string;
  userId: string;
  firstName: string | null;
  business: Business;
  currency: string;
  tz: string;
}

export function businessCurrency(b: Business): string {
  return currencyCode(b.preferred_currency || b.currency || '');
}

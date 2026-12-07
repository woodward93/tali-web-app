import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { AgentError, currencyCode } from './util.ts';
import { validTimeZone } from './dates.ts';

export interface Env {
  supabaseUrl: string;
  serviceRoleKey: string;
  agentSecret: string;
  appUrl: string;
  resendApiKey?: string;
  emailFrom: string;
  defaultTimeZone: string;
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
  timezone?: string | null;
  [key: string]: unknown;
}

export interface Ctx {
  db: SupabaseClient;
  env: Env;
  waId: string;
}

export interface LinkedCtx extends Ctx {
  userId: string;
  business: Business;
  currency: string;
  tz: string;
}

export function businessCurrency(b: Business): string {
  return currencyCode(b.preferred_currency || b.currency || '');
}

export async function loadLinked(ctx: Ctx): Promise<LinkedCtx | null> {
  const { data: link, error } = await ctx.db
    .from('whatsapp_links')
    .select('user_id, business_id')
    .eq('wa_id', ctx.waId)
    .maybeSingle();
  if (error) throw new AgentError('DB_ERROR', 'Could not look up this WhatsApp number.');
  if (!link) return null;

  const { data: business, error: bErr } = await ctx.db
    .from('businesses')
    .select('*')
    .eq('id', link.business_id)
    .maybeSingle();
  if (bErr) throw new AgentError('DB_ERROR', 'Could not load the business.');
  if (!business) return null;

  const b = business as Business;
  return {
    ...ctx,
    userId: link.user_id,
    business: b,
    currency: businessCurrency(b),
    tz: validTimeZone(b.timezone as string | undefined, ctx.env.defaultTimeZone),
  };
}

export async function requireLinked(ctx: Ctx): Promise<LinkedCtx> {
  const linked = await loadLinked(ctx);
  if (!linked) {
    throw new AgentError(
      'NOT_LINKED',
      'This WhatsApp number is not connected to a Tali account yet. Sign up or connect an existing account first.',
    );
  }
  return linked;
}

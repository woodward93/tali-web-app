// Who is messaging? A WhatsApp number is matched to a Tali user through
// user_profiles.phone, then the gateway gets a real Supabase session for that
// user so it can call Tali's edge functions and tables as them.

import { createClient } from 'npm:@supabase/supabase-js@2';
import { AgentError, str } from './util.ts';
import { businessCurrency, type Business, type Ctx, type LinkedCtx } from './context.ts';
import { validTimeZone } from './dates.ts';

// Country calling codes for the countries Tali users are in, used to read
// phone numbers saved without a country code ("08031234567").
const CALLING_CODES: Record<string, string> = {
  NG: '234', NIGERIA: '234', GH: '233', KE: '254', TZ: '255', UG: '256', RW: '250', ZA: '27', CM: '237',
  SN: '221', CI: '225', BJ: '229', TG: '228', ZM: '260', ZW: '263', ET: '251', EG: '20', MA: '212',
  AF: '93', IN: '91', PK: '92', AE: '971', GB: '44', US: '1', CA: '1',
};

const TIME_ZONES: Record<string, string> = {
  NG: 'Africa/Lagos', NIGERIA: 'Africa/Lagos', GH: 'Africa/Accra', KE: 'Africa/Nairobi', TZ: 'Africa/Dar_es_Salaam',
  UG: 'Africa/Kampala', RW: 'Africa/Kigali', ZA: 'Africa/Johannesburg', CM: 'Africa/Douala', AF: 'Asia/Kabul',
  GB: 'Europe/London', AE: 'Asia/Dubai', IN: 'Asia/Kolkata',
};

interface Candidate {
  user_id: string;
  phone: string | null;
  email: string | null;
  first_name: string | null;
  country: string | null;
}

/** Does the phone saved in a profile belong to this WhatsApp number? */
export function phoneMatches(waId: string, savedPhone: string | null, country: string | null, defaultCode: string): boolean {
  const raw = (savedPhone ?? '').trim();
  let digits = raw.replace(/\D/g, '');
  if (digits.length < 7) return false;
  if (raw.startsWith('+') || raw.startsWith('00')) {
    return digits.replace(/^00/, '') === waId; // saved in international format
  }
  if (digits === waId) return true; // international digits without "+"
  // Local format: drop the trunk "0" and put the country code in front.
  digits = digits.replace(/^0+/, '');
  const code = CALLING_CODES[(country ?? '').trim().toUpperCase()] ?? defaultCode;
  return `${code}${digits}` === waId;
}

export type Identity =
  | { status: 'unregistered' }
  | { status: 'ambiguous' }
  | { status: 'no_business'; first_name: string | null }
  | { status: 'ok'; ctx: LinkedCtx };

export async function identify(ctx: Ctx): Promise<Identity> {
  const { data, error } = await ctx.admin.rpc('wa_profile_candidates', { p_tail: ctx.waId.slice(-9) });
  if (error) {
    console.error('wa_profile_candidates failed', error);
    throw new AgentError('DB_ERROR', 'Could not look up this WhatsApp number.');
  }
  const matches = ((data ?? []) as Candidate[]).filter((c) =>
    phoneMatches(ctx.waId, c.phone, c.country, ctx.env.defaultCallingCode)
  );
  const userIds = [...new Set(matches.map((m) => m.user_id))];
  if (userIds.length === 0) return { status: 'unregistered' };
  if (userIds.length > 1) return { status: 'ambiguous' };

  const profile = matches[0];
  const { data: business } = await ctx.admin
    .from('businesses')
    .select('*')
    .eq('user_id', profile.user_id)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!business) return { status: 'no_business', first_name: profile.first_name };

  const accessToken = await userAccessToken(ctx, profile.user_id);
  const db = createClient(ctx.env.supabaseUrl, ctx.env.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
  const b = business as Business;
  const country = (b.country ?? '').trim().toUpperCase();
  return {
    status: 'ok',
    ctx: {
      ...ctx,
      db,
      accessToken,
      userId: profile.user_id,
      firstName: profile.first_name,
      business: b,
      currency: businessCurrency(b),
      tz: validTimeZone(TIME_ZONES[country], ctx.env.defaultTimeZone),
    },
  };
}

function anonClient(ctx: Ctx) {
  return createClient(ctx.env.supabaseUrl, ctx.env.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/**
 * A valid access token for the user. Reuses the stored session, refreshes it
 * when it is about to expire, and otherwise signs the user in server-side with
 * a one-time magic link token (no email is sent).
 */
async function userAccessToken(ctx: Ctx, userId: string): Promise<string> {
  const { data: stored } = await ctx.admin
    .from('whatsapp_sessions')
    .select('*')
    .eq('wa_id', ctx.waId)
    .maybeSingle();

  if (stored && stored.user_id === userId) {
    if (new Date(stored.expires_at).getTime() - Date.now() > 120_000) return stored.access_token;
    const { data, error } = await anonClient(ctx).auth.refreshSession({ refresh_token: stored.refresh_token });
    if (!error && data.session && data.user?.id === userId) {
      await saveSession(ctx, userId, data.session);
      return data.session.access_token;
    }
  }

  const { data: authUser, error: userErr } = await ctx.admin.auth.admin.getUserById(userId);
  const email = authUser?.user?.email;
  if (userErr || !email) throw new AgentError('AUTH_FAILED', 'Could not sign in to this Tali account.');

  const { data: link, error: linkErr } = await ctx.admin.auth.admin.generateLink({ type: 'magiclink', email });
  const tokenHash = link?.properties?.hashed_token;
  if (linkErr || !tokenHash) {
    console.error('generateLink failed', linkErr);
    throw new AgentError('AUTH_FAILED', 'Could not sign in to this Tali account.');
  }
  const { data: verified, error: verifyErr } = await anonClient(ctx).auth.verifyOtp({
    token_hash: tokenHash,
    type: 'magiclink',
  });
  if (verifyErr || !verified.session || verified.user?.id !== userId) {
    console.error('verifyOtp failed', verifyErr);
    throw new AgentError('AUTH_FAILED', 'Could not sign in to this Tali account.');
  }
  await saveSession(ctx, userId, verified.session);
  return verified.session.access_token;
}

async function saveSession(
  ctx: Ctx,
  userId: string,
  s: { access_token: string; refresh_token: string; expires_at?: number; expires_in?: number },
) {
  const expiresAt = s.expires_at ? s.expires_at * 1000 : Date.now() + (s.expires_in ?? 3600) * 1000;
  const { error } = await ctx.admin.from('whatsapp_sessions').upsert(
    {
      wa_id: ctx.waId,
      user_id: userId,
      access_token: s.access_token,
      refresh_token: s.refresh_token,
      expires_at: new Date(expiresAt).toISOString(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'wa_id' },
  );
  if (error) console.error('Could not store WhatsApp session', error);
}

/**
 * Called by n8n for every inbound message before anything else. Records the
 * message id (so a webhook Meta retries is ignored) and says who is writing.
 */
export async function session(ctx: Ctx, params: Record<string, unknown>) {
  const messageId = str(params.message_id, 'message_id', { max: 200 });
  let duplicate = false;
  if (messageId) {
    const { error } = await ctx.admin
      .from('whatsapp_processed_messages')
      .insert({ message_id: messageId, wa_id: ctx.waId });
    if (error) {
      if (error.code === '23505') duplicate = true;
      else console.error('Could not record message id', error);
    }
  }
  if (duplicate) return { duplicate: true };

  const who = await identify(ctx);
  if (who.status !== 'ok') return { duplicate, status: who.status, first_name: 'first_name' in who ? who.first_name : null };

  const c = who.ctx;
  return {
    duplicate,
    status: 'ok',
    first_name: c.firstName,
    business: { name: c.business.name, currency: c.currency || null, country: c.business.country ?? null },
    timezone: c.tz,
    today: new Intl.DateTimeFormat('en-CA', { timeZone: c.tz }).format(new Date()),
  };
}

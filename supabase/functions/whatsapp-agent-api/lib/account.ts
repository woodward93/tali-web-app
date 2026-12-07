// Session lookup, sign-up and account linking.

import { AgentError, sha256Hex, str } from './util.ts';
import { type Ctx, loadLinked } from './context.ts';

const CODE_TTL_MINUTES = 10;
const MAX_CODES_PER_HOUR = 3;
const MAX_CODE_ATTEMPTS = 5;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Called by n8n before the agent runs, for every inbound message.
 * Records the message id (so a webhook Meta retries is ignored) and tells the
 * agent who it is talking to.
 */
export async function session(ctx: Ctx, params: Record<string, unknown>) {
  const messageId = str(params.message_id, 'message_id', { max: 200 });
  const profileName = str(params.profile_name, 'profile_name', { max: 200 });

  let duplicate = false;
  if (messageId) {
    const { error } = await ctx.db
      .from('whatsapp_processed_messages')
      .insert({ message_id: messageId, wa_id: ctx.waId });
    if (error) {
      if (error.code === '23505') duplicate = true;
      else console.error('Could not record message id', error);
    }
  }

  const linked = await loadLinked(ctx);
  if (!linked) {
    return {
      duplicate,
      linked: false,
      wa_profile_name: profileName ?? null,
      possible_existing_account: await phoneMatchesAProfile(ctx),
    };
  }

  await ctx.db
    .from('whatsapp_links')
    .update({ last_seen_at: new Date().toISOString(), ...(profileName ? { wa_profile_name: profileName } : {}) })
    .eq('wa_id', ctx.waId);

  const { data: profile } = await ctx.db
    .from('user_profiles')
    .select('first_name, last_name')
    .eq('user_id', linked.userId)
    .maybeSingle();

  const today = new Intl.DateTimeFormat('en-CA', { timeZone: linked.tz }).format(new Date());

  return {
    duplicate,
    linked: true,
    user: { first_name: profile?.first_name ?? profileName ?? null, last_name: profile?.last_name ?? null },
    business: {
      name: linked.business.name,
      currency: linked.currency || null,
      country: linked.business.country ?? null,
    },
    timezone: linked.tz,
    today,
  };
}

/** True when some user profile lists this WhatsApp number as its phone. */
async function phoneMatchesAProfile(ctx: Ctx): Promise<boolean> {
  const tail = ctx.waId.slice(-7);
  const { data } = await ctx.db.from('user_profiles').select('phone').ilike('phone', `%${tail}%`).limit(20);
  const want = ctx.waId.slice(-10);
  return (data ?? []).some((p: { phone: string | null }) => {
    const digits = (p.phone ?? '').replace(/\D/g, '');
    const local = digits.replace(/^0+/, ''); // "08012345678" -> "8012345678"
    return digits.endsWith(want) || (local.length >= 9 && want.endsWith(local));
  });
}

/** Create a new Tali account from WhatsApp. The WhatsApp number is verified by Meta. */
export async function signup(ctx: Ctx, params: Record<string, unknown>) {
  const firstName = str(params.first_name, 'first_name', { required: true, max: 80 })!;
  const lastName = str(params.last_name, 'last_name', { max: 80 });
  const email = str(params.email, 'email', { required: true, max: 254 })!.toLowerCase();
  const businessName = str(params.business_name, 'business_name', { required: true, max: 120 })!;
  const country = str(params.country, 'country', { required: true, max: 2 })!.toUpperCase();
  const currency = str(params.currency, 'currency', { required: true, max: 3 })!.toUpperCase();

  if (!EMAIL_RE.test(email)) throw new AgentError('VALIDATION', 'That email address does not look valid.');
  if (!/^[A-Z]{2}$/.test(country)) throw new AgentError('VALIDATION', 'country must be a 2-letter ISO code, e.g. NG.');
  if (!/^[A-Z]{3}$/.test(currency)) throw new AgentError('VALIDATION', 'currency must be a 3-letter ISO code, e.g. NGN.');

  if (await loadLinked(ctx)) {
    throw new AgentError('ALREADY_LINKED', 'This WhatsApp number is already connected to a Tali account.');
  }

  const { data: existingId, error: findErr } = await ctx.db.rpc('wa_find_user_by_email', { p_email: email });
  if (findErr) throw new AgentError('DB_ERROR', 'Could not check that email address.');
  if (existingId) {
    throw new AgentError(
      'EMAIL_EXISTS',
      'A Tali account already uses this email. Offer to connect it instead (request_link_code).',
    );
  }

  // Creates the auth user and emails them a link to set a password for the web app.
  const { data: invited, error: inviteErr } = await ctx.db.auth.admin.inviteUserByEmail(email, {
    data: { first_name: firstName, last_name: lastName ?? null, signup_source: 'whatsapp' },
    redirectTo: `${ctx.env.appUrl}/auth/reset-password`,
  });
  if (inviteErr || !invited?.user) {
    console.error('inviteUserByEmail failed', inviteErr);
    throw new AgentError('SIGNUP_FAILED', 'Could not create the account right now. Please try again shortly.');
  }
  const userId = invited.user.id;

  try {
    const { error: profileErr } = await ctx.db.from('user_profiles').insert({
      user_id: userId,
      first_name: firstName,
      last_name: lastName ?? null,
      phone: `+${ctx.waId}`,
      email,
    });
    if (profileErr) throw profileErr;

    const { data: business, error: bizErr } = await ctx.db
      .from('businesses')
      .insert({ user_id: userId, name: businessName, country, preferred_currency: currency })
      .select('id')
      .single();
    if (bizErr) throw bizErr;

    const { error: linkErr } = await ctx.db.from('whatsapp_links').insert({
      wa_id: ctx.waId,
      user_id: userId,
      business_id: business.id,
      linked_via: 'signup',
    });
    if (linkErr) throw linkErr;
  } catch (err) {
    console.error('Signup failed after invite; rolling back', err);
    await ctx.db.from('whatsapp_links').delete().eq('user_id', userId);
    await ctx.db.from('businesses').delete().eq('user_id', userId);
    await ctx.db.from('user_profiles').delete().eq('user_id', userId);
    await ctx.db.auth.admin.deleteUser(userId);
    throw new AgentError('SIGNUP_FAILED', 'Could not finish creating the account. Please try again.');
  }

  return {
    created: true,
    business_name: businessName,
    currency,
    web_app_note: `We emailed ${email} a link to set a password for the Tali web app (${ctx.env.appUrl}).`,
  };
}

async function codeHash(ctx: Ctx, code: string): Promise<string> {
  return await sha256Hex(`${ctx.env.agentSecret}:${ctx.waId}:${code}`);
}

/** Email a one-time code to the owner of an existing account. */
export async function requestLinkCode(ctx: Ctx, params: Record<string, unknown>) {
  const email = str(params.email, 'email', { required: true, max: 254 })!.toLowerCase();
  if (!EMAIL_RE.test(email)) throw new AgentError('VALIDATION', 'That email address does not look valid.');

  if (await loadLinked(ctx)) {
    throw new AgentError('ALREADY_LINKED', 'This WhatsApp number is already connected to a Tali account.');
  }

  const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count } = await ctx.db
    .from('whatsapp_link_codes')
    .select('id', { count: 'exact', head: true })
    .eq('wa_id', ctx.waId)
    .gte('created_at', hourAgo);
  if ((count ?? 0) >= MAX_CODES_PER_HOUR) {
    throw new AgentError('RATE_LIMITED', 'Too many codes requested. Please wait an hour and try again.');
  }

  // Same answer whether or not the email exists, so the bot cannot be used to
  // find out which emails have Tali accounts.
  const generic = {
    sent: true,
    message: `If a Tali account uses ${email}, a 6-digit code is on its way. It expires in ${CODE_TTL_MINUTES} minutes. Check the spelling and spam folder if it does not arrive.`,
  };

  const { data: userId, error } = await ctx.db.rpc('wa_find_user_by_email', { p_email: email });
  if (error) throw new AgentError('DB_ERROR', 'Could not check that email address.');
  if (!userId) return generic;

  const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0');
  const { error: insErr } = await ctx.db.from('whatsapp_link_codes').insert({
    wa_id: ctx.waId,
    user_id: userId,
    code_hash: await codeHash(ctx, code),
    expires_at: new Date(Date.now() + CODE_TTL_MINUTES * 60 * 1000).toISOString(),
  });
  if (insErr) throw new AgentError('DB_ERROR', 'Could not create a code. Please try again.');

  await sendCodeEmail(ctx, email, code);
  return generic;
}

async function sendCodeEmail(ctx: Ctx, email: string, code: string) {
  if (!ctx.env.resendApiKey) {
    throw new AgentError('EMAIL_NOT_CONFIGURED', 'Email sending is not configured on the server.');
  }
  const masked = `+${ctx.waId.slice(0, 3)}••••${ctx.waId.slice(-3)}`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${ctx.env.resendApiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: ctx.env.emailFrom,
      to: [email],
      subject: `Your Tali WhatsApp code: ${code}`,
      text:
        `Your code to connect WhatsApp number ${masked} to your Tali account is ${code}.\n\n` +
        `It expires in ${CODE_TTL_MINUTES} minutes. If you did not ask for this, ignore this email; ` +
        `nobody can connect to your account without this code.`,
      html:
        `<p>Your code to connect WhatsApp number <strong>${masked}</strong> to your Tali account is:</p>` +
        `<p style="font-size:28px;font-weight:700;letter-spacing:6px">${code}</p>` +
        `<p>It expires in ${CODE_TTL_MINUTES} minutes. If you did not ask for this, ignore this email; ` +
        `nobody can connect to your account without this code.</p>`,
    }),
  });
  if (!res.ok) {
    console.error('Resend error', res.status, await res.text());
    throw new AgentError('EMAIL_FAILED', 'Could not send the code email. Please try again.');
  }
}

/** Check the emailed code and connect this WhatsApp number to the account. */
export async function verifyLinkCode(ctx: Ctx, params: Record<string, unknown>) {
  const code = (str(params.code, 'code', { required: true, max: 12 }) ?? '').replace(/\D/g, '');
  if (code.length !== 6) throw new AgentError('VALIDATION', 'The code has 6 digits.');

  const { data: row, error } = await ctx.db
    .from('whatsapp_link_codes')
    .select('*')
    .eq('wa_id', ctx.waId)
    .is('consumed_at', null)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new AgentError('DB_ERROR', 'Could not check the code.');
  if (!row) throw new AgentError('CODE_EXPIRED', 'No valid code found. Ask for a new one.');
  if (row.attempts >= MAX_CODE_ATTEMPTS) {
    throw new AgentError('TOO_MANY_ATTEMPTS', 'Too many wrong attempts. Ask for a new code.');
  }

  if ((await codeHash(ctx, code)) !== row.code_hash) {
    await ctx.db.from('whatsapp_link_codes').update({ attempts: row.attempts + 1 }).eq('id', row.id);
    const left = MAX_CODE_ATTEMPTS - row.attempts - 1;
    throw new AgentError('CODE_INVALID', `That code is not right. ${left} attempt(s) left.`);
  }

  // The account owner proved access to the email. Find (or create) their business.
  const { data: business } = await ctx.db
    .from('businesses')
    .select('id, name')
    .eq('user_id', row.user_id)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  let businessId = business?.id as string | undefined;
  let businessName = business?.name as string | undefined;

  if (!businessId) {
    const name = str(params.business_name, 'business_name', { max: 120 });
    const country = str(params.country, 'country', { max: 2 })?.toUpperCase();
    const currency = str(params.currency, 'currency', { max: 3 })?.toUpperCase();
    if (!name || !country || !currency) {
      // Code stays valid: the agent asks for these and calls again with the same code.
      throw new AgentError(
        'NEEDS_BUSINESS_PROFILE',
        'The code is correct, but this account has no business profile yet. Ask for business_name, country (ISO-2) and currency (ISO-3), then call verify_link_code again with the same code.',
      );
    }
    const { data: created, error: bizErr } = await ctx.db
      .from('businesses')
      .insert({ user_id: row.user_id, name, country, preferred_currency: currency })
      .select('id, name')
      .single();
    if (bizErr) throw new AgentError('DB_ERROR', 'Could not create the business profile.');
    businessId = created.id;
    businessName = created.name;
  }

  await ctx.db.from('whatsapp_link_codes').update({ consumed_at: new Date().toISOString() }).eq('id', row.id);

  const { error: linkErr } = await ctx.db.from('whatsapp_links').upsert(
    { wa_id: ctx.waId, user_id: row.user_id, business_id: businessId, linked_via: 'email_code', linked_at: new Date().toISOString() },
    { onConflict: 'wa_id' },
  );
  if (linkErr) throw new AgentError('DB_ERROR', 'Could not connect this number. Please try again.');

  return { linked: true, business_name: businessName };
}

export async function unlink(ctx: Ctx) {
  const { error } = await ctx.db.from('whatsapp_links').delete().eq('wa_id', ctx.waId);
  if (error) throw new AgentError('DB_ERROR', 'Could not disconnect this number.');
  return { unlinked: true };
}

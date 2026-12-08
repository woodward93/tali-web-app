// whatsapp-agent-api
//
// The tool gateway for Tali's WhatsApp agent (n8n). n8n calls it with:
//
//   POST /functions/v1/whatsapp-agent-api
//   x-tali-agent-secret: <WHATSAPP_AGENT_SECRET>
//   { "action": "record_transaction", "wa_id": "2348012345678", "params": { ... } }
//
// Identity: `wa_id` is the sender's WhatsApp number as delivered by Meta's
// webhook. n8n fills it in from the trigger, never from the language model, so
// the model cannot act on another number's business. The number must match the
// phone saved in the user's Tali profile (user_profiles.phone). The gateway then
// signs in as that user and works through Tali's own edge functions
// (save-transaction, delete-transaction, get-analytics-data,
// get-dashboard-metrics) and row level security, like the web app does.
//
// Responses are always HTTP 200 JSON, `{ ok: true, data }` or
// `{ ok: false, error: { code, message, details } }`, so the agent can read and
// explain failures. Only a bad secret gets a 401.
//
// Deploy with JWT verification off (the shared secret is the auth):
//   supabase functions deploy whatsapp-agent-api --no-verify-jwt

import { createClient } from 'npm:@supabase/supabase-js@2';
import { AgentError, json, normalizeWaId, safeEqual } from './lib/util.ts';
import type { Ctx, Env, LinkedCtx } from './lib/context.ts';
import { identify, session } from './lib/identity.ts';
import { adjustStock, deleteItem, listItems, upsertItem } from './lib/inventory.ts';
import {
  deleteTransaction,
  listContacts,
  listTransactions,
  recordPayment,
  recordTransaction,
} from './lib/transactions.ts';
import { analytics } from './lib/analytics.ts';
import { issueDocument } from './lib/documents.ts';

type Params = Record<string, unknown>;

const publicActions: Record<string, (ctx: Ctx, p: Params) => Promise<unknown>> = { session };

const NOT_LINKED: Record<string, string> = {
  unregistered: 'This WhatsApp number is not on any Tali profile. The user must add it to their profile in the Tali web app.',
  ambiguous: 'This WhatsApp number is on more than one Tali profile. The user must remove it from the accounts they do not use.',
  no_business: 'This Tali account has no business profile yet. The user must complete it in the Tali web app.',
};

async function requireUser(ctx: Ctx): Promise<LinkedCtx> {
  const who = await identify(ctx);
  if (who.status === 'ok') return who.ctx;
  throw new AgentError(`NOT_LINKED_${who.status.toUpperCase()}`, NOT_LINKED[who.status]);
}

const businessActions: Record<string, (ctx: LinkedCtx, p: Params) => Promise<unknown>> = {
  business_profile: async (ctx) => ({
    name: ctx.business.name,
    currency: ctx.currency,
    country: ctx.business.country ?? null,
    address: ctx.business.address ?? null,
    timezone: ctx.tz,
    web_app: ctx.env.appUrl,
  }),
  list_items: listItems,
  upsert_item: upsertItem,
  adjust_stock: adjustStock,
  delete_item: deleteItem,
  list_contacts: listContacts,
  record_transaction: recordTransaction,
  list_transactions: listTransactions,
  record_payment: recordPayment,
  delete_transaction: deleteTransaction,
  issue_document: issueDocument,
  analytics,
};

function loadEnv(): Env {
  const need = (k: string) => {
    const v = Deno.env.get(k);
    if (!v) throw new Error(`Missing environment variable ${k}`);
    return v;
  };
  return {
    supabaseUrl: need('SUPABASE_URL'),
    anonKey: need('SUPABASE_ANON_KEY'),
    serviceRoleKey: need('SUPABASE_SERVICE_ROLE_KEY'),
    agentSecret: need('WHATSAPP_AGENT_SECRET'),
    appUrl: (Deno.env.get('TALI_APP_URL') ?? 'https://app.tali.ng').replace(/\/+$/, ''),
    defaultTimeZone: Deno.env.get('TALI_DEFAULT_TIMEZONE') ?? 'Africa/Lagos',
    defaultCallingCode: Deno.env.get('TALI_DEFAULT_CALLING_CODE') ?? '234',
  };
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ ok: false, error: { code: 'METHOD', message: 'POST only' } }, 405);

  let env: Env;
  try {
    env = loadEnv();
  } catch (err) {
    console.error(err);
    return json({ ok: false, error: { code: 'SERVER_CONFIG', message: 'Server is not configured.' } }, 500);
  }

  const secret = req.headers.get('x-tali-agent-secret') ?? '';
  if (!secret || !safeEqual(secret, env.agentSecret)) {
    return json({ ok: false, error: { code: 'UNAUTHORIZED', message: 'Bad agent secret.' } }, 401);
  }

  let action = 'unknown';
  try {
    const body = (await req.json().catch(() => null)) as { action?: string; wa_id?: unknown; params?: unknown } | null;
    if (!body || typeof body.action !== 'string') throw new AgentError('BAD_REQUEST', 'action is required.');
    action = body.action;

    // n8n's tool nodes may send params as an object or as a JSON string.
    let params: Params = {};
    if (typeof body.params === 'string' && body.params.trim()) {
      try {
        params = JSON.parse(body.params);
      } catch {
        throw new AgentError('BAD_REQUEST', 'params is not valid JSON.');
      }
    } else if (body.params && typeof body.params === 'object') {
      params = body.params as Params;
    }

    const ctx: Ctx = {
      admin: createClient(env.supabaseUrl, env.serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      }),
      env,
      waId: normalizeWaId(body.wa_id),
    };

    let data: unknown;
    if (publicActions[action]) {
      data = await publicActions[action](ctx, params);
    } else if (businessActions[action]) {
      data = await businessActions[action](await requireUser(ctx), params);
    } else {
      throw new AgentError('UNKNOWN_ACTION', `Unknown action "${action}".`);
    }
    return json({ ok: true, data });
  } catch (err) {
    if (err instanceof AgentError) {
      return json({ ok: false, error: { code: err.code, message: err.message, details: err.details ?? null } });
    }
    console.error(`Unhandled error in ${action}:`, err);
    return json({ ok: false, error: { code: 'INTERNAL', message: 'Something went wrong. Please try again.' } });
  }
});

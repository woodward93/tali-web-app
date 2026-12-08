// Calls Tali's existing edge functions as the signed-in user.

import { AgentError } from './util.ts';
import type { LinkedCtx } from './context.ts';

export async function callTaliFunction<T = Record<string, unknown>>(
  ctx: LinkedCtx,
  slug: string,
  body: Record<string, unknown>,
  what: string,
): Promise<T> {
  const res = await fetch(`${ctx.env.supabaseUrl}/functions/v1/${slug}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${ctx.accessToken}`,
      apikey: ctx.env.anonKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    /* not JSON */
  }
  if (!res.ok) {
    console.error(`${slug} returned ${res.status}: ${text.slice(0, 500)}`);
    const msg = String(data.error ?? '');
    if (/usage limit exceeded/i.test(msg)) {
      throw new AgentError('PLAN_LIMIT', 'This business has reached its plan limit. Upgrade in the Tali web app.');
    }
    throw new AgentError('TALI_ERROR', `Could not ${what}. Please try again.`);
  }
  return data as T;
}

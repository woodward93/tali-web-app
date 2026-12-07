// Shared helpers for the WhatsApp agent API.

export class AgentError extends Error {
  code: string;
  details?: Record<string, unknown>;
  constructor(code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Constant-time string comparison for the shared secret. */
export function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  let diff = ab.length ^ bb.length;
  const len = Math.max(ab.length, bb.length);
  for (let i = 0; i < len; i++) diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  return diff === 0;
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** WhatsApp ids are the international number with digits only. */
export function normalizeWaId(raw: unknown): string {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) {
    throw new AgentError('BAD_REQUEST', 'wa_id must be an international phone number (digits only).');
  }
  return digits;
}

/** "USD - United States Dollar" -> "USD" (the app stores both forms). */
export function currencyCode(currency?: string | null): string {
  return (currency || '').split(' - ')[0].trim().toUpperCase();
}

export function money(value: number, currency?: string | null): string {
  const n = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
    Number(value) || 0,
  );
  const code = currencyCode(currency);
  return code ? `${code} ${n}` : n;
}

export function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function str(v: unknown, field: string, opts: { required?: boolean; max?: number } = {}): string | undefined {
  if (v === undefined || v === null || (typeof v === 'string' && v.trim() === '')) {
    if (opts.required) throw new AgentError('VALIDATION', `${field} is required.`);
    return undefined;
  }
  const s = String(v).trim();
  if (opts.max && s.length > opts.max) throw new AgentError('VALIDATION', `${field} is too long (max ${opts.max}).`);
  return s;
}

export function num(v: unknown, field: string, opts: { required?: boolean; min?: number } = {}): number | undefined {
  if (v === undefined || v === null || v === '') {
    if (opts.required) throw new AgentError('VALIDATION', `${field} is required.`);
    return undefined;
  }
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[, ]/g, ''));
  if (!Number.isFinite(n)) throw new AgentError('VALIDATION', `${field} must be a number.`);
  if (opts.min !== undefined && n < opts.min) throw new AgentError('VALIDATION', `${field} must be at least ${opts.min}.`);
  return n;
}

export function oneOf<T extends string>(v: unknown, field: string, allowed: readonly T[], fallback?: T): T {
  if (v === undefined || v === null || v === '') {
    if (fallback !== undefined) return fallback;
    throw new AgentError('VALIDATION', `${field} is required (one of: ${allowed.join(', ')}).`);
  }
  const s = String(v).trim().toLowerCase().replace(/[\s-]+/g, '_') as T;
  if (!allowed.includes(s)) throw new AgentError('VALIDATION', `${field} must be one of: ${allowed.join(', ')}.`);
  return s;
}

/** Escape LIKE wildcards so user text is matched literally in ilike filters. */
export function likeEscape(term: string): string {
  return term.replace(/[\\%_]/g, (m) => `\\${m}`);
}

export function shortRef(id: string): string {
  return id.replace(/-/g, '').slice(0, 8).toUpperCase();
}

/** Turn Postgres / PostgREST errors into something the agent can explain. */
export function fromDbError(err: { message?: string; code?: string } | null, what: string): AgentError {
  const msg = err?.message || 'unknown database error';
  if (/usage limit exceeded/i.test(msg)) {
    return new AgentError(
      'PLAN_LIMIT',
      'This business has reached its monthly limit on the current Tali plan. Upgrade in the Tali web app to continue.',
    );
  }
  console.error(`DB error while ${what}:`, err);
  return new AgentError('DB_ERROR', `Could not ${what}. Please try again.`);
}

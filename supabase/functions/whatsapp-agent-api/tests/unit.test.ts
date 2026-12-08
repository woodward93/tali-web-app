// Run: deno test --allow-net=registry.npmjs.org supabase/functions/whatsapp-agent-api/tests/
import { assert, assertEquals, assertThrows } from 'jsr:@std/assert@1';
import { dayBounds, previousRange, resolveRange, transactionDate } from '../lib/dates.ts';
import { currencyCode, likeEscape, money, normalizeWaId, safeEqual } from '../lib/util.ts';
import { renderPdf } from '../lib/documents.ts';
import type { LinkedCtx } from '../lib/context.ts';
import type { TxRow } from '../lib/transactions.ts';

const LAGOS = 'Africa/Lagos'; // UTC+1, no DST
// 2026-12-07 00:30 in Lagos == 2026-12-06 23:30 UTC (a Monday in Lagos)
const NOW = new Date('2026-12-06T23:30:00Z');

Deno.test('today is the local calendar day, not the UTC one', () => {
  const r = resolveRange('today', LAGOS, NOW);
  assertEquals(r.from.toISOString(), '2026-12-06T23:00:00.000Z');
  assertEquals(r.to.toISOString(), '2026-12-07T23:00:00.000Z');
  assertEquals(dayBounds(r, LAGOS), { fromDay: '2026-12-07T00:00:00.000Z', toDay: '2026-12-08T00:00:00.000Z' });
  assertEquals(transactionDate(undefined, LAGOS, NOW), '2026-12-07');
});

Deno.test('weeks start on Monday; months and custom ranges', () => {
  assertEquals(dayBounds(resolveRange('this_week', LAGOS, NOW), LAGOS).fromDay.slice(0, 10), '2026-12-07');
  assertEquals(dayBounds(resolveRange('last_week', LAGOS, NOW), LAGOS).fromDay.slice(0, 10), '2026-11-30');
  const lm = dayBounds(resolveRange('last_month', LAGOS, NOW), LAGOS);
  assertEquals([lm.fromDay.slice(0, 10), lm.toDay.slice(0, 10)], ['2026-11-01', '2026-12-01']);
  const c = dayBounds(resolveRange('custom', LAGOS, NOW, '2026-01-01', '2026-01-31'), LAGOS);
  assertEquals([c.fromDay.slice(0, 10), c.toDay.slice(0, 10)], ['2026-01-01', '2026-02-01']);
  assertThrows(() => resolveRange('custom', LAGOS, NOW, '2026-02-01', '2026-01-01'));
  const prev = dayBounds(previousRange(resolveRange('last_7_days', LAGOS, NOW)), LAGOS);
  assertEquals([prev.fromDay.slice(0, 10), prev.toDay.slice(0, 10)], ['2026-11-24', '2026-12-01']);
});

Deno.test('DST time zone keeps whole days', () => {
  // London switches to BST on 2026-03-29
  const r = dayBounds(resolveRange('custom', 'Europe/London', NOW, '2026-03-29', '2026-03-29'), 'Europe/London');
  assertEquals([r.fromDay.slice(0, 10), r.toDay.slice(0, 10)], ['2026-03-29', '2026-03-30']);
});

Deno.test('helpers', () => {
  assertEquals(normalizeWaId('+234 801 234 5678'), '2348012345678');
  assertThrows(() => normalizeWaId('123'));
  assertEquals(currencyCode('NGN - Nigerian Naira'), 'NGN');
  assertEquals(money(1234.5, 'NGN'), 'NGN 1,234.50');
  assertEquals(likeEscape('50%_off\\'), '50\\%\\_off\\\\');
  assert(safeEqual('abc', 'abc'));
  assert(!safeEqual('abc', 'abd'));
  assert(!safeEqual('abc', 'abcd'));
});

Deno.test('receipt PDF renders', async () => {
  const ctx = {
    currency: 'NGN',
    tz: LAGOS,
    business: { id: 'b1', user_id: 'u1', name: 'Ada Stores', address: '12 Market Road, Lagos', logo_url: null },
  } as unknown as LinkedCtx;
  const tx: TxRow = {
    id: '6f1c2a3b-0000-4000-8000-000000000001',
    type: 'sale',
    items: [
      { id: 'i1', name: 'Rice 50kg bag', type: 'product', quantity_selected: 2, selling_price: 45000, subtotal: 90000 },
      { id: 'i2', name: 'Delivery', type: 'service', quantity_selected: 1, selling_price: 2500, subtotal: 2500 },
    ],
    subtotal: 92500,
    discount: 500,
    total: 92000,
    amount_paid: 50000,
    payment_method: 'bank_transfer',
    payment_status: 'partially_paid',
    date: '2026-12-07',
    created_at: '2026-12-07T10:00:00Z',
    contact_id: 'c1',
    contact: { name: 'Chinedu Okafor', phone: '+2348012345678' },
  };
  const bytes = await renderPdf(ctx, tx, 'invoice', 'INV-6F1C2A3B');
  assertEquals(new TextDecoder().decode(bytes.slice(0, 5)), '%PDF-');
  assert(bytes.length > 2000);
  const outDir = Deno.env.get('PDF_OUT');
  if (outDir) await Deno.writeFile(`${outDir}/sample-invoice.pdf`, bytes);
});

import { phoneMatches } from '../lib/identity.ts';

Deno.test('WhatsApp number matches the ways phones are saved in user_profiles', () => {
  const wa = '2348031234567';
  assert(phoneMatches(wa, '08031234567', 'NG', '234')); // local with trunk 0
  assert(phoneMatches(wa, '8031234567', 'NG', '234')); // local without 0
  assert(phoneMatches(wa, '0803 123 4567', 'NG', '234')); // spaces
  assert(phoneMatches(wa, '+2348031234567', 'NG', '234')); // international
  assert(phoneMatches(wa, '2348031234567', null, '234')); // international, no +
  assert(phoneMatches(wa, '08031234567', 'Nigeria', '234')); // country stored as a name
  assert(phoneMatches(wa, '08031234567', null, '234')); // no business yet: default code
  assert(!phoneMatches(wa, '08031234568', 'NG', '234')); // different number
  assert(!phoneMatches(wa, '08031234567', 'GH', '234')); // same digits, Ghana
  assert(!phoneMatches(wa, '+448031234567', 'NG', '234')); // UK number
  assert(!phoneMatches(wa, '', 'NG', '234'));
  assert(phoneMatches('255712345678', '0712345678', 'TZ', '234')); // Tanzania
});

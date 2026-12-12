import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buyingComparison, yearRange } from '../app/js/insights.js';
import { gramPrice } from '../app/js/price.js';
import { fmt } from '../app/js/money.js';

const now = Date.parse('2026-12-12T07:28:00Z');
const bp = { usd: 3731.419922, at: Date.parse('2026-12-12T04:47:00Z') };
const displayed = (usd) => Number(fmt(gramPrice(usd, 24), 'OMR', 'gram'));
const compare = (rows, price = bp) => buyingComparison(rows, price, now, displayed);

// Fixed sessions and representative prices, independent of the rolling production history.
const days = Array.from({ length: 364 }, (_, i) => new Date(Date.UTC(2025, 11, 12 + i)))
  .filter((d) => d.getUTCDay() > 0 && d.getUTCDay() < 6)
  .map((d) => d.toISOString().slice(0, 10))
  .filter((d) => !['2025-12-25', '2026-01-01', '2026-04-03'].includes(d));
const lower = new Set(['2026-11-18', '2026-11-19', '2026-11-20', '2026-11-23', '2026-11-24', '2026-11-25',
  '2026-11-26', '2026-11-27', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-10']);
const daily = days.map((d) => ({ d, c: d === '2026-11-20' ? 3538.19 : lower.has(d) ? 3650 : 4000 }));

test('a low price for the year can be higher than most recent prices', () => {
  const result = compare(daily);
  assert.deepEqual(result.year, { lower: 12, total: 257 });
  assert.deepEqual(result.month, { lower: 12, total: 21 });
  assert.deepEqual(result.low, { d: '2026-11-20', c: 3538.19 });
  assert.equal(displayed(bp.usd), 46.128);
  assert.equal(displayed(result.low.c), 43.739);
  assert.equal((displayed(bp.usd) - displayed(result.low.c)).toFixed(3), '2.389');
  assert.deepEqual(yearRange(daily, now, bp.usd, bp.at).lo, result.low);
});

test('only distinct, valid, previous sessions count, even after the Friday close is backfilled', () => {
  const extra = [{ d: '2025-12-11', c: 1000 }, { d: '2026-11-21', c: 900 }, { d: '2026-02-30', c: 1800 },
    daily[0], { d: '2026-11-18', c: -5 }, { d: '2026-12-11', c: 3000 }, { d: '2026-12-14', c: 3500 }];
  assert.deepEqual(compare([...daily, ...extra]), compare(daily));
  const close = { d: '2026-12-11', c: 3731.42 };
  assert.deepEqual(compare([...daily, close], { usd: close.c, at: Date.parse('2026-12-11T21:00:00Z') }), compare(daily));
});

test('ties are not lower, including differences too small to display', () => {
  const flat = daily.map(({ d }) => ({ d, c: bp.usd }));
  assert.equal(compare(flat).year.lower, 0);
  assert.equal(compare(flat, { ...bp, usd: bp.usd + 0.001 }).year.lower, 0);
  assert.equal(compare(flat, { ...bp, usd: 3900 }).year.lower, 257);
  assert.equal(compare(flat, { ...bp, usd: 3600 }).month.lower, 0);
});

test('short, gapped, stale or absent records cannot support the comparison', () => {
  for (const rows of [[], null, daily.slice(-1), daily.slice(-149), daily.slice(-200), daily.slice(0, -8),
    daily.filter((x) => !x.d.startsWith('2026-07'))]) assert.equal(compare(rows), null);
  for (const at of [now - 5 * 864e5, now + 864e5, NaN]) assert.equal(compare(daily, { ...bp, at }), null);
  assert.equal(compare(daily, { ...bp, usd: NaN }), null);
  assert.ok(compare(daily, { ...bp, at: now - 3 * 864e5 }));
});

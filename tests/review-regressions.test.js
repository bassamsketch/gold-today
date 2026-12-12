import test from 'node:test';
import assert from 'node:assert/strict';
import { changePiece, load, save, PIECES } from '../app/js/store.js';
import { sellEstimate, validatePiece } from '../app/js/gold.js';
import { buyAdvice, sellAdvice } from '../app/js/calc.js';
import { planOutcome } from '../app/js/plan.js';
import { bankView } from '../app/js/outlook.js';
import { bestPrice } from '../app/js/insights.js';
import { liveStatus } from '../app/js/time.js';
import { statusOf } from '../scripts/data-status.mjs';

const now = Date.parse('2026-12-12T10:00Z');
const item = validatePiece({ id: '1', name: 'Bangle', grams: 10, karat: 24, bar: false, boughtPrice: 540 });
function memory() {
  const map = new Map([['goldToday', JSON.stringify({ pieces: [item], karat: 22 })]]);
  return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) };
}

test('legacy list migrates on a successful edit and survives an older tab saving its preferences', () => {
  const storage = memory(), stale = load(storage);
  const next = { ...item, grams: 15 };
  assert.deepEqual(stale.pieces, [item]);
  assert.ok(changePiece(storage, stale.pieces, item, next).saved);
  save({ ...stale, karat: 21 }, storage);
  assert.deepEqual(load(storage).pieces, [next]);
  assert.equal(load(storage).karat, 21);
  assert.equal(JSON.parse(storage.getItem('goldToday')).pieces, undefined);
  assert.ok(changePiece(storage, stale.pieces, item, null).conflict);
  assert.deepEqual(load(storage).pieces, [next]);
  assert.ok(changePiece(storage, stale.pieces, next, null).saved);
  save(stale, storage);
  assert.deepEqual(load(storage).pieces, []);
  assert.ok(changePiece(storage, stale.pieces, next, item).conflict);
});

test('two additions are merged by ID and broken storage does not erase existing entries', () => {
  const storage = memory();
  const more = (id) => changePiece(storage, [item], null, { ...item, id });
  assert.ok(more('2').saved);
  assert.ok(more('3').saved);
  assert.deepEqual(load(storage).pieces.map((p) => p.id), ['1', '2', '3']);
  storage.setItem(PIECES, '{');
  assert.equal(more('4').saved, false);
  assert.equal(storage.getItem(PIECES), '{');
});

test('the same 24K piece gets the same deductions on every screen', () => {
  const usd = 3731.419922;
  for (const bar of [true, false]) {
    const p = validatePiece({ ...item, bar });
    const buy = buyAdvice({ ...p, price: 540 }, usd);
    const sale = sellAdvice({ ...p, offer: 441 }, usd);
    const plan = planOutcome({ ...p, paid: 540 }, usd, usd);
    assert.equal(buy.back, bar ? 452 : 443);
    assert.equal(buy.back, Math.round(sellEstimate([p], usd).mid));
    assert.equal(plan.payMid, buy.back);
    assert.deepEqual(sale.fair, plan.pay);
    assert.equal(sale.verdict, bar ? 'low' : 'usual');
  }
  const legacy = validatePiece({ ...item, bar: undefined });
  assert.equal(legacy.bar, undefined);
  assert.equal(Math.round(sellEstimate([legacy], usd).mid), 452);
});

test('quotes below one rial never enter the rounded receipts', () => {
  for (const n of [0, 0.25, 0.99]) {
    assert.equal(buyAdvice({ ...item, price: n }, 3731), null);
    assert.equal(sellAdvice({ ...item, offer: n }, 3731), null);
  }
});

test('expired or malformed horizons cannot win a majority or linger into January in Muscat', () => {
  const fc = { targets: ['2026-11', '2026-11', '2026-12', '2027-88'].map((horizon) => ({ horizon, usd: 4000 })) };
  assert.equal(bankView(fc, now).horizon, '2026-12');
  assert.equal(bankView(fc, Date.parse('2026-12-31T20:00Z')), null);
});

test('clock skew never grants a live badge or displaces the prior snapshot', () => {
  const updatedAt = now + 300001;
  assert.equal(liveStatus({ price: 3731, updatedAt, fetchedAt: now, now }), 'delayed');
  assert.equal(bestPrice({ usd: 3731, updatedAt }, [], now), null);
  assert.equal(bestPrice({ usd: 3731, updatedAt }, [{ d: '2026-12-10', c: 3650 }], now).usd, 3650);
});

test('data checks tolerate the weekend and flag missing, future and late updates', () => {
  assert.equal(statusOf('2026-12-11', now), 'ok');
  assert.equal(statusOf('2026-12-08', now), 'update overdue');
  assert.equal(statusOf('2026-12-13', now), 'future date');
  assert.equal(statusOf(undefined, now), 'missing date');
});

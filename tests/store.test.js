import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, save } from '../app/js/store.js';

const memory = (init) => {
  const mem = new Map(init);
  return { mem, getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
};

test('load survives corrupted storage', () => {
  assert.deepEqual(load(memory([['goldToday', '{not json']])), { v: 1, lang: 'ar', karat: 22, currency: 'OMR', pieces: [], last: null, tips: {}, visits: [] });
});

test('load keeps good fields and drops bad pieces', () => {
  const s = load(memory([['goldToday', JSON.stringify({ v: 1, lang: 'en', karat: 99, pieces: [{ id: 'a', name: 'x', grams: 10, karat: 21, boughtPrice: null, boughtYm: null }, { grams: -1 }] })]]));
  assert.equal(s.lang, 'en');
  assert.equal(s.karat, 22);
  assert.equal(s.pieces.length, 1);
  assert.equal(s.pieces[0].id, 'a');
});

test('load works without any storage', () => {
  assert.equal(load(undefined).lang, 'ar');
  assert.equal(load({ getItem: () => { throw new Error('blocked'); } }).karat, 22);
});

test('save then load round-trips the state', () => {
  const st = memory([]);
  const state = { v: 1, lang: 'en', karat: 21, currency: 'AED', pieces: [], last: { usd: 3470, updatedAt: 1795608000000 }, tips: { install: true }, visits: [{ d: '2026-12-01', usd: 3612 }] };
  save(state, st);
  assert.deepEqual(load(st), state);
});

test('the display currency defaults to rials and refuses unknown codes', () => {
  assert.equal(load(memory([])).currency, 'OMR');
  assert.equal(load(memory([['goldToday', JSON.stringify({ currency: 'LBP' })]])).currency, 'LBP');
  assert.equal(load(memory([['goldToday', JSON.stringify({ currency: 'XYZ' })]])).currency, 'OMR');
});

test('a saved last price must be a real price (review, 2026-11-29)', () => {
  const withLast = (last) => load(memory([['goldToday', JSON.stringify({ v: 1, last })]])).last;
  assert.deepEqual(withLast({ usd: 3650, updatedAt: 1795608000000 }), { usd: 3650, updatedAt: 1795608000000 });
  assert.equal(withLast({ usd: 0, updatedAt: 1795608000000 }), null);
  assert.equal(withLast({ usd: -5, updatedAt: 1795608000000 }), null);
  assert.equal(withLast({ usd: 1e12, updatedAt: 1795608000000 }), null);
});

test('save says whether the state was stored, so My gold can warn when it was not (review, 2026-11-29)', () => {
  assert.equal(save({ v: 1 }, memory([])), true);
  assert.equal(save({ v: 1 }, { setItem: () => { throw new Error('QuotaExceededError'); } }), false);
  assert.equal(save({ v: 1 }, undefined), false);
});

test('the prices seen on the last two visit days are kept, and anything else is dropped (owner, 2026-12-04)', () => {
  const withVisits = (visits) => load(memory([['goldToday', JSON.stringify({ v: 1, visits })]])).visits;
  const a = { d: '2026-12-01', usd: 3612 }, b = { d: '2026-12-04', usd: 3644.89 };
  assert.deepEqual(withVisits([a, b]), [a, b]);
  assert.deepEqual(withVisits([b, a]), [a, b], 'oldest first');
  assert.deepEqual(withVisits([{ d: '2026-11-27', usd: 3650 }, a, b]), [a, b], 'two days at most');
  assert.deepEqual(withVisits([a, { d: 'x', usd: 3600 }, { d: '2026-12-04', usd: 5 }, null, { d: '2026-12-04' }]), [a], 'a bad day or a price that is not a gold price');
  assert.deepEqual(withVisits([{ ...a, extra: 1 }]), [a], 'only the day and the price');
  assert.deepEqual(withVisits('x'), []);
  assert.deepEqual(withVisits(undefined), []);
});

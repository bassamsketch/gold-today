import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, save } from '../app/js/store.js';

const memory = (init) => {
  const mem = new Map(init);
  return { mem, getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
};

test('load survives corrupted storage', () => {
  assert.deepEqual(load(memory([['goldToday', '{not json']])), { v: 1, lang: 'ar', karat: 22, currency: 'OMR', pieces: [], last: null, tips: {} });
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
  const state = { v: 1, lang: 'en', karat: 21, currency: 'AED', pieces: [], last: { usd: 3470, updatedAt: 1795608000000 }, tips: { install: true } };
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

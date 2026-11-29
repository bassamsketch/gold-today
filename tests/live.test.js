import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed, startLive, fetchFeed, plausible, steadyPrice } from '../app/js/live.js';
import { POLL_MS, BACKOFF_MS } from '../app/js/config.js';

const flush = () => new Promise((r) => setTimeout(r, 0));

test('parseFeed reads the gold-api.com shape', () => {
  assert.deepEqual(parseFeed({ price: 3470.5, updatedAt: '2026-11-25T12:00:00Z' }), { usd: 3470.5, updatedAt: 1795608000000 });
  assert.equal(parseFeed({ price: 'x' }), null);
  assert.equal(parseFeed({ price: -1 }), null);
  assert.equal(parseFeed(null), null);
});

test('backs off to BACKOFF_MS after three failures', async () => {
  const delays = [];
  let next = null;
  startLive({
    fetchFn: async () => { throw new Error('offline'); },
    onPrice() {},
    schedule: (fn, ms) => { delays.push(ms); next = fn; return 0; },
    cancel() {},
  });
  await flush();
  await next();
  await next();
  assert.deepEqual(delays, [POLL_MS, POLL_MS, BACKOFF_MS]);
});

test('a good response is delivered and resets the delay', async () => {
  const delays = [], prices = [];
  let calls = 0, next = null;
  startLive({
    fetchFn: async () => { calls++; if (calls <= 3) throw new Error('x'); return { price: 3500, updatedAt: '2026-11-25T12:00:00Z' }; },
    onPrice: (p) => prices.push(p.usd),
    schedule: (fn, ms) => { delays.push(ms); next = fn; return 0; },
    cancel() {},
  });
  await flush();
  await next();
  await next();
  await next();
  assert.deepEqual(prices, [3500]);
  assert.equal(delays.at(-1), POLL_MS);
});

test('stop prevents further polling', async () => {
  const delays = [];
  const live = startLive({ fetchFn: async () => ({ price: 3500 }), onPrice() {}, schedule: (fn, ms) => { delays.push(ms); return 0; }, cancel() {} });
  live.stop();
  await flush();
  assert.equal(delays.length, 0);
});

test('the feed request carries a timeout signal', async () => {
  const real = globalThis.fetch;
  let opts = null;
  globalThis.fetch = async (url, o) => { opts = o; return new Response('{"price":3500}', { status: 200 }); };
  try {
    assert.deepEqual(await fetchFeed(), { price: 3500 });
    assert.ok(opts.signal instanceof AbortSignal);
  } finally {
    globalThis.fetch = real;
  }
});

test('a feed answer without a usable time is not a price (review, 2026-11-29)', () => {
  assert.equal(parseFeed({ price: 3650 }), null); // it was stamped with the phone's own time and shown as live
  assert.equal(parseFeed({ price: 3650, updatedAt: 'soon' }), null);
});

test('a feed price far from the last close is refused (review, 2026-11-29)', () => {
  const now = Date.parse('2026-11-30T10:00:00Z');
  const ref = { close: 3653.94, closeAt: Date.parse('2026-11-27T21:00:00Z'), saved: null, now };
  assert.equal(plausible(3671, ref), true);
  assert.equal(plausible(36500, ref), false); // ten times too high was shown as 413 rials a gram, "Live"
  assert.equal(plausible(365.4, ref), false);
  assert.equal(plausible(3653.94 * 1.19, ref), true);
  assert.equal(plausible(3653.94 * 1.21, ref), false);
  assert.equal(plausible(3653.94 * 0.79, ref), false);
  // a close that is weeks old is no reference. Neither is the phone's own saved price: a wrong one would lock
  // every real price out until it aged (final review, 2026-11-29). Only an impossible price is refused then.
  assert.equal(plausible(4500, { close: 3653.94, closeAt: now - 40 * 864e5, now }), true);
  assert.equal(plausible(4500, { close: 3653.94, closeAt: now - 40 * 864e5, saved: { usd: 3660, updatedAt: now - 3600e3 }, now }), true);
  // with nothing recent to compare with, only an impossible price is refused
  const none = { close: null, closeAt: null, saved: null, now };
  assert.equal(plausible(4100, none), true);
  assert.equal(plausible(0.0001, none), false);
  assert.equal(plausible(1e12, none), false);
  assert.equal(plausible(NaN, none), false);
});

test('while trading is shut, the first price read is kept (owner, 2026-11-29)', () => {
  // On Sunday 29 Nov 2026 the feed answered 3650 and 3668.5 in turn, each with a fresh time.
  const sun = Date.parse('2026-11-29T12:00:00Z');
  const first = { usd: 3650, updatedAt: sun - 60e3 };
  assert.deepEqual(steadyPrice(first, { usd: 3668.5, updatedAt: sun }, sun), first);
  // a price saved before Friday's close gives way to the first one read after it
  const thu = { usd: 3566, updatedAt: Date.parse('2026-11-26T15:00:00Z') };
  assert.deepEqual(steadyPrice(thu, { usd: 3650, updatedAt: sun }, sun), { usd: 3650, updatedAt: sun });
  assert.deepEqual(steadyPrice(null, { usd: 3650, updatedAt: sun }, sun), { usd: 3650, updatedAt: sun });
  // trading again: every new price is taken
  const mon = Date.parse('2026-11-30T08:00:00Z');
  assert.deepEqual(steadyPrice(first, { usd: 3671, updatedAt: mon }, mon), { usd: 3671, updatedAt: mon });
});

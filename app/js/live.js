import { FEED_URL, POLL_MS, BACKOFF_MS, MAX_FAILS, USD_RANGE } from './config.js';
import { isMarketClosed, closedSince } from './time.js';

/** { usd, updatedAt } from a gold-api.com response, or null when it is not a usable price. */
export function parseFeed(json) {
  if (!json || typeof json.price !== 'number' || !Number.isFinite(json.price) || json.price <= 0) return null;
  const at = Date.parse(json.updatedAt);
  // without its own time a price cannot be called live or old, so it is not used: it used to take the phone's
  // time and show as live (review, 2026-11-29)
  return Number.isFinite(at) ? { usd: json.price, updatedAt: at } : null;
}

const FAR = 0.2, RECENT = 10 * 864e5;
/**
 * Whether a feed price can be believed: inside USD_RANGE, and within 20% of the last daily close when that close
 * is at most 10 days old. Gold has never moved 20% in a few days, and a feed that answered ten times too much was
 * shown as the live price (review, 2026-11-29). The phone's own saved price is not a reference: a wrong one would
 * lock every real price out.
 */
export function plausible(usd, { close = null, closeAt = null, now = Date.now() } = {}) {
  if (!Number.isFinite(usd) || usd < USD_RANGE[0] || usd > USD_RANGE[1]) return false;
  const ref = Number.isFinite(close) && close > 0 && now - closeAt <= RECENT ? close : null;
  return ref == null || Math.abs(usd / ref - 1) <= FAR;
}

/**
 * The price to keep when the feed answers `next` and `prev` is held. While trading is shut the feed can answer
 * different prices in turn, each with a fresh time (3650 and 3668.5 on Sunday 29 Nov 2026), so the first price
 * read after the close is kept until trading reopens.
 */
export function steadyPrice(prev, next, now = Date.now()) {
  if (!isMarketClosed(new Date(now))) return next;
  const held = prev && Number.isFinite(prev.usd) && prev.updatedAt >= closedSince(now) && prev.updatedAt <= now;
  return held ? { usd: prev.usd, updatedAt: prev.updatedAt } : next;
}

/** One request to the feed. It gives up after 8 s, so a hung request never holds the status at "live" (QA24). */
export function fetchFeed() {
  const signal = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined;
  return fetch(FEED_URL, { cache: 'no-store', signal }).then((r) => {
    if (!r.ok) throw new Error(`feed ${r.status}`);
    return r.json();
  });
}

/**
 * Poll the live feed every POLL_MS; after MAX_FAILS failures in a row wait BACKOFF_MS between tries.
 * Returns { stop() }. The caller pauses it while the page is hidden.
 */
export function startLive({ fetchFn = fetchFeed, onPrice, onError = () => {}, schedule = (fn, ms) => setTimeout(fn, ms), cancel = clearTimeout }) {
  let fails = 0;
  let timer = null;
  let stopped = false;
  async function tick() {
    if (stopped) return;
    try {
      const p = parseFeed(await fetchFn());
      if (stopped) return;
      if (!p) throw new Error('unusable feed response');
      fails = 0;
      onPrice(p);
    } catch (err) {
      fails++;
      onError(err, fails);
    }
    if (!stopped) timer = schedule(tick, fails >= MAX_FAILS ? BACKOFF_MS : POLL_MS);
  }
  queueMicrotask(tick);
  return {
    stop() {
      stopped = true;
      cancel(timer);
    },
  };
}

// Daily GitHub Action step: save the closing price of every trading day of the past week that is missing from
// app/data/history.json (design 7.3, D7). The close is the price when New York stops trading: 21:00 UTC while New
// York keeps summer time, 22:00 UTC in winter. For an hour after it the price stands still, and a run in that hour
// reads it from the live feed. The news routine starts this job then (scripts/gold-news.mjs), because GitHub starts
// its own scheduled runs three to twenty hours late. A later run reads the close from Dukascopy's free minute bars
// for spot gold (bid side). The script always exits 0, so the closes it did save are committed. When a close is more
// than two days overdue it writes `stuck=<days>` to $GITHUB_OUTPUT, and a later workflow step fails the job, so
// GitHub e-mails the owner.
// Until 23 December 2026 the close was the price at 21:00 UTC all year, an hour before the winter close: gold moved
// by up to 0.45% in that hour, so a day's rise or fall could differ from the day's reports.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseFeed } from '../app/js/live.js';
import { FEED_URL } from '../app/js/config.js';
import { closeHourUtc, closeTime, isTradingDay } from '../app/js/time.js';

const round2 = (x) => Math.round(x * 100) / 100;
const DAY = 864e5;
const BARS = 1440, BAR_BYTES = 24;
const OVERDUE = 2 * DAY;
const MAX_DAY_MOVE = 0.12; // gold's largest one-day moves on record are under this
const DUKASCOPY = 'https://datafeed.dukascopy.com/datafeed/XAUUSD';
const SOURCE = 'Daily and monthly closes from Dec 2021: OANDA XAU/USD via TradingView. Monthly 1971-2021: World Bank averages via freegoldapi.com. Updated daily with the price when New York closes (at 21:00 UTC all year from 25 November to 23 December 2026), from gold-api.com, or from Dukascopy minute bars (bid) when the job runs late.';
const ymdOf = (t) => new Date(t).toISOString().slice(0, 10);

/**
 * The trading day whose close a run at `at` can read from the live feed, or null. Only a run in the hour after the
 * New York close can: trading then starts again and the live price moves on.
 */
export function closeDay(at) {
  const day = ymdOf(at);
  return isTradingDay(day) && at.getUTCHours() === closeHourUtc(day) ? day : null;
}

/**
 * Trading days of the past `lookback` days whose close has passed by `now` and is not saved. Gaps before the last
 * saved close count too, so a day that failed once is tried again on the next run.
 */
export function missingCloseDays(history, now, lookback = 7) {
  const have = new Set(history.daily.map((x) => x.d));
  const out = [];
  for (let i = lookback; i >= 0; i--) {
    const d = ymdOf(+now - i * DAY);
    if (isTradingDay(d) && !have.has(d) && closeTime(d) <= +now) out.push(d);
  }
  return out;
}

/** Dukascopy's file of one day's minute bars (bid side). Its months count from 0. */
export function candleUrl(ymd) {
  const [y, m, d] = ymd.split('-');
  return `${DUKASCOPY}/${y}/${String(Number(m) - 1).padStart(2, '0')}/${d}/BID_candles_min_1.bi5`;
}

/**
 * The price at `hour`:00 UTC from one day of unpacked minute bars (1440 bars of 24 bytes, big-endian: seconds from
 * midnight, open, close, low, high in thousandths of a dollar, volume): the close of the last traded bar before it.
 * After an early close the bars stay flat at that price with no volume, so that bar still holds it. Null when the
 * file is empty or the day had no trading. Throws on anything but a whole day, so a file that is still being written
 * can never give a close.
 */
export function closeFromCandles(buf, hour) {
  if (!buf.length) return null;
  if (buf.length !== BARS * BAR_BYTES) throw new Error(`not a whole day (${buf.length} bytes)`);
  let close = null;
  for (let o = 0; o < buf.length; o += BAR_BYTES) {
    if (buf.readInt32BE(o) >= hour * 3600) break;
    if (buf.readFloatBE(o + 20) > 0) close = buf.readInt32BE(o + 8) / 1000;
  }
  return close;
}

/** Add or replace the close for the UTC date of `at`, keep 400 daily entries, and set that month to its latest close. */
export function appendClose(history, { usd, at }) {
  const d = at.toISOString().slice(0, 10), m = d.slice(0, 7);
  const daily = history.daily.filter((x) => x.d !== d).concat({ d, c: round2(usd) }).sort((a, b) => (a.d < b.d ? -1 : 1)).slice(-400);
  const c = daily.filter((x) => x.d.startsWith(m)).at(-1).c;
  const monthly = history.monthly.filter((x) => x.d !== m).concat({ d: m, c }).sort((a, b) => (a.d < b.d ? -1 : 1));
  return { ...history, daily, monthly };
}

/**
 * Save every missing close it can. `fetchCandles(day)` gives a day's unpacked bars, or null on a 404.
 * `liveUsd(day)` gives the live price, or null. A day's Dukascopy file is read only after that UTC day has ended.
 * Returns the new history, the days saved, the days more than two days overdue that could not be read, and a log.
 */
export async function run({ history, now, fetchCandles, liveUsd }) {
  const saved = [], stuck = [], log = [];
  for (const day of missingCloseDays(history, now)) {
    let usd = null, why = '';
    if (day === closeDay(now)) {
      try { usd = await liveUsd(day); } catch (e) { why = e.message; }
      if (usd === null && !why) why = 'the live feed gave no price for today';
    } else if (ymdOf(now) === day) {
      log.push(`${day}: waiting for the UTC day to end before reading Dukascopy`);
      continue;
    } else {
      try {
        const candles = await fetchCandles(day);
        if (candles === null) why = 'Dukascopy has no file for this day (404)';
        else {
          usd = closeFromCandles(candles, closeHourUtc(day));
          if (usd === null) { log.push(`${day}: no trading that day, nothing to save`); continue; }
        }
      } catch (e) { why = `Dukascopy: ${e.message}`; }
    }
    if (usd === null) {
      log.push(`${day}: no close yet (${why})`);
      if (+now - closeTime(day) > OVERDUE) stuck.push(day);
      continue;
    }
    // a close of 0, or far from the close before it, is a broken source, not a price: it is not saved, and the
    // alarm goes at once so the owner can set the day by hand
    const before = history.daily.filter((x) => x.d < day).at(-1)?.c;
    if (!(usd > 0) || (before > 0 && Math.abs(usd / before - 1) > MAX_DAY_MOVE)) {
      log.push(`${day}: ${round2(usd)} is not a believable close after ${before}, not saved`);
      stuck.push(day);
      continue;
    }
    history = appendClose(history, { usd, at: new Date(closeTime(day)) });
    saved.push(day);
    log.push(`close ${day} = ${round2(usd)} (from ${day === closeDay(now) ? 'the live feed' : 'Dukascopy'})`);
  }
  return { history, saved, stuck, log };
}

// Dukascopy often answers 503 to the first request for a day and gives the file some minutes later: in December 2026
// the first of the night's two runs failed on six nights of seven, and the second usually worked. So one run keeps
// asking, for about eight minutes in all.
const WAITS = [5, 15, 60, 90, 120, 180];
const PATIENCE = Number(process.env.CLOSE_PATIENCE_MS ?? 10 * 60e3); // the news gathering job does not wait

/** One day's minute bars from Dukascopy, unpacked; null on a 404. Throws when every try fails. */
async function dukascopyCandles(day, until) {
  let err;
  for (let i = 0; i <= WAITS.length; i++) {
    try {
      // Dukascopy answers Node's own user agent with 429 Too Many Requests
      const res = await fetch(candleUrl(day), { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; gold-today-close/1.0)' }, signal: AbortSignal.timeout(30000) });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const packed = Buffer.from(await res.arrayBuffer());
      if (!packed.length) return Buffer.alloc(0);
      const xz = spawnSync('xz', ['--format=lzma', '--decompress', '--stdout'], { input: packed, maxBuffer: 1 << 24 });
      if (xz.status !== 0) throw new Error(`xz could not unpack it: ${xz.stderr}`);
      return xz.stdout;
    } catch (e) {
      err = e;
      if (i === WAITS.length || Date.now() + WAITS[i] * 1000 > until) break;
      await sleep(WAITS[i] * 1000);
    }
  }
  throw err;
}

/** Whether a feed price is from the last half hour: a feed stalled since the morning is not the close. */
export const feedIsCurrent = (price, now) => now - price.updatedAt <= 30 * 60e3 && price.updatedAt - now <= 5 * 60e3;

/** The middle of three prices: while trading is shut the feed can answer another quote now and then. */
export const middleOf = (prices) => [...prices].sort((a, b) => a - b)[prices.length >> 1];

/** The live price, only when the feed's own time is current (a holiday's or a stalled feed shows an older one). */
async function feedUsd() {
  const prices = [];
  for (let i = 0; i < 3; i++) {
    if (i) await sleep(5000);
    const res = await fetch(FEED_URL, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`the live feed answered HTTP ${res.status}`);
    const price = parseFeed(await res.json());
    if (!price) throw new Error('the live feed gave no usable price');
    if (!feedIsCurrent(price, Date.now())) throw new Error(`the live price is from ${new Date(price.updatedAt).toISOString()}`);
    prices.push(price.usd);
  }
  return middleOf(prices);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const file = new URL('../app/data/history.json', import.meta.url);
  const now = new Date(), until = Date.now() + PATIENCE;
  const r = await run({ history: JSON.parse(readFileSync(file, 'utf8')), now, fetchCandles: (day) => dukascopyCandles(day, until), liveUsd: feedUsd });
  for (const line of r.log) console.log(line);
  if (!r.log.length) console.log(`${now.toISOString()}: every close of the past week is saved`);
  if (r.saved.length) writeFileSync(file, JSON.stringify({ ...r.history, source: SOURCE }));
  if (r.stuck.length) {
    console.error(`no close could be read for ${r.stuck.join(', ')}`);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `stuck=${r.stuck.join(' ')}\n`);
  }
}

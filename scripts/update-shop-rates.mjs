// Daily GitHub Action step: read the gram rates Oman's gold shops post, so the app's normal price range follows
// them (owner, 2026-11-29). Gulf News publishes the rates for 24, 22, 21 and 18 karat on one page, the same
// figures Joyalukkas Oman showed that day. The page is read once per run, as an ordinary visitor would, and its
// robots rules allow it. A page that cannot be read, or rates that cannot be shop rates, leave
// app/data/shoprates.json as it was. The script then exits 1, so the step shows as failed on GitHub, while the
// workflow carries on (continue-on-error) and the daily close is never blocked. The app stops using a file more
// than a week old and falls back to its fixed range.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { gramPrice } from '../app/js/price.js';
import { parseFeed } from '../app/js/live.js';
import { bestPrice } from '../app/js/insights.js';
import { FEED_URL } from '../app/js/config.js';
import { SHOP_RATIO } from '../app/js/shoprates.js';

export const SHOP_RATES_URL = 'https://gulfnews.com/gold-forex/oman-gold-prices';
const KARATS = [24, 22, 21, 18];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAY = 864e5;
const round = (x, dp) => Math.round(x * 10 ** dp) / 10 ** dp;

/**
 * The posted rates from the page's "Oman Gold Rates (OMR/g)" table: { asOf: 'YYYY-MM-DD', slot, perGram: { 24, 22, 21, 18 } }.
 * Each karat has a Morning, Afternoon and Evening rate and yesterday's. The latest one posted today is taken, and
 * `slot` says which it is, as the first page names it ("this morning"). Before the first rate of the day, yesterday's
 * is taken, dated yesterday and without a slot. Null when the table, its date or any karat cannot be read, or when
 * the rates do not fall with the karat.
 */
export function parseShopRates(html) {
  const at = String(html ?? '').indexOf('Oman Gold Rates');
  if (at < 0) return null;
  const part = html.slice(at, at + 6000);
  const date = /(\d{1,2})(?:st|nd|rd|th)\s+([A-Za-z]{3})[a-z]*\s+(20\d{2})/.exec(part);
  const month = date ? MONTHS.indexOf(date[2].toLowerCase()) : -1;
  if (month < 0) return null;
  const day = Date.UTC(Number(date[3]), month, Number(date[1]));
  const rows = {};
  for (const k of KARATS) {
    const row = new RegExp(`<td>${k}\\s*Carat</td>([\\s\\S]*?)</tr>`).exec(part);
    if (!row) return null;
    // only a plain number is a rate: "46,75" must not be read as 46
    const cells = [...row[1].matchAll(/<td>(?:<span>)?([^<]*)(?:<\/span>)?<\/td>/g)].map((m) => (/^\d+(\.\d+)?$/.test(m[1].trim()) ? Number(m[1]) : NaN));
    if (cells.length < 4) return null;
    rows[k] = cells;
  }
  // the latest board time of today that every karat has (evening, afternoon, morning), so the rates are never a
  // mix of two board times; else yesterday's
  const col = [2, 1, 0, 3].find((i) => KARATS.every((k) => Number.isFinite(rows[k][i])));
  if (col === undefined) return null;
  const useToday = col < 3;
  const perGram = Object.fromEntries(KARATS.map((k) => [k, rows[k][col]]));
  if (!KARATS.every((k) => Number.isFinite(perGram[k]) && perGram[k] > 0)) return null;
  if (!(perGram[24] > perGram[22] && perGram[22] > perGram[21] && perGram[21] > perGram[18])) return null;
  return { asOf: new Date(useToday ? day : day - DAY).toISOString().slice(0, 10), slot: ['morning', 'afternoon', 'evening'][col] ?? null, perGram };
}

/**
 * The file to write from the parsed rates, or null to leave the file as it was. \`ratio\` is how far each posted
 * rate sits above the world price (\`usd\`, dollars an ounce at the time): it must be between the app's bounds, or
 * the rates are not shop rates. The date must be within three days of \`now\`. A shop sets its board a few times a
 * day and the world price moves between, so each day's ratio is averaged with the one kept before (when that is
 * at most ten days old): the shop's margin changes slowly.
 */
export function shopRatesFile(parsed, usd, prev, now = Date.now()) {
  if (!parsed || !Number.isFinite(usd) || usd <= 0) return null;
  const today = new Date(now + 4 * 3600e3).toISOString().slice(0, 10); // Muscat's date
  const age = (Date.parse(today) - Date.parse(parsed.asOf)) / DAY;
  if (!(age >= 0 && age <= 3)) return null;
  const since = prev?.ratio ? (Date.parse(parsed.asOf) - Date.parse(prev.asOf)) / DAY : NaN;
  const mix = since >= 0 && since <= 10; // a kept figure dated after the new one, or long before it, is left out
  const ratio = {};
  for (const k of KARATS) {
    const raw = parsed.perGram[k] / gramPrice(usd, k);
    if (!(raw >= SHOP_RATIO[0] && raw <= SHOP_RATIO[1])) return null;
    const kept = mix ? prev.ratio[k] : null;
    const usable = Number.isFinite(kept) && kept >= SHOP_RATIO[0] && kept <= SHOP_RATIO[1]; // a bad kept figure must not poison the new one
    ratio[k] = round(usable ? (kept + raw) / 2 : raw, 4);
  }
  return { asOf: parsed.asOf, slot: parsed.slot ?? null, source: 'Gulf News', url: SHOP_RATES_URL, usd, perGram: parsed.perGram, ratio };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const file = new URL('../app/data/shoprates.json', import.meta.url);
  const read = (url) => { try { return JSON.parse(readFileSync(url, 'utf8')); } catch { return null; } };
  const prev = read(file), history = read(new URL('../app/data/history.json', import.meta.url));
  let next = null;
  try {
    // the world price to compare with: the live price, or the last close while trading is shut (as the app shows it)
    let live = null;
    try {
      const res = await fetch(FEED_URL, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
      live = res.ok ? parseFeed(await res.json()) : null;
    } catch { /* the last close stands in */ }
    const world = bestPrice(live, history?.daily, Date.now());
    const res = await fetch(SHOP_RATES_URL, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; gold-today-rates/1.0)' }, signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const parsed = parseShopRates(await res.text());
    if (!parsed) throw new Error('the rates table could not be read');
    next = shopRatesFile(parsed, world?.usd, prev, Date.now());
    if (!next) throw new Error(`rates of ${parsed.asOf} are not usable beside a world price of ${world?.usd}: ${JSON.stringify(parsed.perGram)}`);
  } catch (err) {
    console.error(`shop rates not read: ${err.message}`);
  }
  if (!next) {
    console.log('no usable shop rates; shoprates.json left as it was');
    process.exit(1); // seen as a failed step; the workflow continues
  }
  if (prev && prev.asOf === next.asOf && prev.slot === next.slot && JSON.stringify(prev.perGram) === JSON.stringify(next.perGram)) console.log(`shop rates of ${next.asOf} already saved`);
  else {
    writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`);
    console.log(`shop rates ${next.asOf}: ${KARATS.map((k) => `${k}k ${next.perGram[k]} (x${next.ratio[k]})`).join(', ')}`);
  }
}

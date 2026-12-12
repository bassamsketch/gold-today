// What the Outlook tab says to a buyer, a seller and a keeper (owner, 2026-12-04): the banks' forecasts and how
// earlier forecasts did, the fall under way beside the earlier ones, gold kept for years, and earlier prices.
// Pure functions over the app's data, in dollars an ounce unless a figure "as shown" is named.
import { fallUnderway, higherOdds, closeBefore, closeYearsAgo } from './insights.js';
import { muscatDate } from './history.js';

const DAY = 864e5, MONTH = 30.44 * DAY, MIN_CLOSES = 20;

// The average close of a year, for a forecast of that year's average to be set against. It needs closes from the
// year's first days on and at least twenty of them (three closes in January are no average), and for a year that
// is over, closes to its end. Null otherwise.
function yearAverage(daily, year, running) {
  const y = String(year), closes = (daily || []).filter((x) => x.d.startsWith(y));
  if (closes.length < MIN_CLOSES || closes[0].d > `${y}-01-15`) return null;
  if (!running && closes.at(-1).d < `${y}-12-15`) return null;
  return closes.reduce((sum, x) => sum + x.c, 0) / closes.length;
}

/** The date most forecasts are for, e.g. '2027-12'; a tie goes to the nearer date. '' without forecasts. */
export function sharedHorizon(targets) {
  const count = {};
  for (const x of targets || []) count[x.horizon] = (count[x.horizon] || 0) + 1;
  return Object.entries(count).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0] || '';
}

/**
 * The banks' forecasts for the date they share, lowest first: { horizon, n, list }. A bank that names another date
 * is left out. The view distinguishes quarter estimates from year-end targets. Null without a usable forecast.
 */
export function bankView(fc, now = Date.now()) {
  const month = muscatDate(now).slice(0, 7);
  const priced = (Array.isArray(fc?.targets) ? fc.targets : []).filter((x) =>
    Number.isFinite(x?.usd) && x.usd > 0 && /^\d{4}-(0[1-9]|1[0-2])$/.test(x.horizon) && x.horizon >= month);
  const horizon = sharedHorizon(priced);
  const list = priced.filter((x) => x.horizon === horizon).sort((a, b) => a.usd - b.usd);
  return list.length ? { horizon, n: list.length, list } : null;
}

/**
 * Where a range of forecasts lies against today's price, all three as the figures shown: 'up' when none is below
 * today, 'down' when none is above, 'same' when they all show today's price, 'both' when today is inside the range.
 */
export function sideOf(lo, hi, today) {
  if (lo === today && hi === today) return 'same';
  if (lo >= today) return 'up';
  if (hi <= today) return 'down';
  return 'both';
}

/**
 * Earlier forecasts against what happened, oldest first. The London Bullion Market Association names each year's
 * best forecast of the year's average price ('best'), and gives the analysts' average forecast for the running
 * year ('average'; `partial` while that year is not over). `miss` is the forecast over what happened, less one:
 * -0.09 is 9% too low. `verdict` says which way they missed: 'low', 'high', 'both', or null when none missed by
 * as much as half a percent. Null without any row.
 */
export function forecastRecord(lbma, daily, now = Date.now()) {
  if (!lbma) return null;
  const rows = (Array.isArray(lbma.winners) ? lbma.winners : [])
    .filter((w) => Number.isInteger(w?.year) && Number.isFinite(w.forecast) && Number.isFinite(w.actual) && w.actual > 0)
    .map((w) => ({ year: w.year, miss: w.forecast / w.actual - 1, kind: 'best', partial: false }));
  const sv = lbma.survey;
  if (sv && Number.isInteger(sv.year) && Number.isFinite(sv.avg)) {
    const partial = String(sv.year) === muscatDate(now).slice(0, 4);
    const actual = yearAverage(daily, sv.year, partial);
    if (actual) rows.push({ year: sv.year, miss: sv.avg / actual - 1, kind: 'average', partial });
  }
  if (!rows.length) return null;
  rows.sort((a, b) => a.year - b.year);
  const sides = new Set(rows.filter((r) => Math.round(Math.abs(r.miss) * 100) >= 1).map((r) => (r.miss < 0 ? 'low' : 'high')));
  return { rows, verdict: sides.size === 2 ? 'both' : sides.size === 1 ? [...sides][0] : null };
}

/**
 * The fall of 20% or more that is under way: { months }, the whole months since the record (at least one). Null
 * when no such fall is under way. A record known only from the monthly closes is dated to the middle of its
 * month. How deep the fall is today is the gap the Price now screen shows, so the two screens say one figure.
 */
export function fallNow(history, usd, rec, now = Date.now()) {
  if (!fallUnderway(history, usd, rec)) return null;
  const since = Date.parse(`${rec.day ? rec.d : `${rec.d}-15`}T00:00:00Z`);
  return { months: Math.max(1, Math.round((now - since) / MONTH)) };
}

/** The earlier falls in four figures: how many, the shortest and longest wait in months, the shallowest and deepest. */
export function fallsSummary(falls) {
  if (!falls?.length) return null;
  const months = falls.map((f) => f.months), depths = falls.map((f) => f.depth);
  return { n: falls.length, shortest: Math.min(...months), longest: Math.max(...months), shallow: Math.min(...depths), deep: Math.max(...depths) };
}

/** Gold kept for 1, 5 and 10 years since 1971: { years, tens, worst, worstMonth } for each period the data covers. */
export function keptOdds(monthly, periods = [1, 5, 10]) {
  return periods.map((years) => [years, higherOdds(monthly, years)]).filter(([, o]) => o).map(([years, o]) => ({ years, tens: o.tens, worst: o.worst, worstMonth: o.worstMonth }));
}

/** Whether each longer period was higher at least as often as the one before, and the longest more often than the shortest. */
export function risingOdds(rows) {
  return rows.length > 1 && rows.every((r, i) => !i || r.tens >= rows[i - 1].tens) && rows.at(-1).tens > rows[0].tens;
}

/**
 * Earlier prices to set today's against: the close of the same day a year before the trading day `day`, and the
 * close of the same month 5 and 10 years ago. Only those the data holds.
 */
export function earlierPrices(history, day, now = Date.now()) {
  if (!history) return [];
  const year = closeBefore(history.daily, day, 365);
  return [[1, year], [5, closeYearsAgo(history.monthly, 5, now)], [10, closeYearsAgo(history.monthly, 10, now)]]
    .filter(([, c]) => c).map(([years, c]) => ({ years, d: c.d, c: c.c }));
}

/** The difference between two figures as shown, to their `dp` decimals: 67.0 less 46.3 is 20.7, so sums add up. */
export function gap(a, b, dp) {
  const k = 10 ** dp;
  return Math.round((a - b) * k) / k;
}

/** Where `v` sits on a track from `lo` to `hi`, in percent, kept between 4 and 96. One value alone sits in the middle. */
export function scaleAt(v, lo, hi) {
  if (!(hi > lo)) return 50;
  return Math.min(96, Math.max(4, 4 + ((v - lo) / (hi - lo)) * 92));
}

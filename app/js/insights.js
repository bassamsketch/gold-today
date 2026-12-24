// Facts from gold's own history for the Outlook and My gold tabs (design 7.3). Pure functions, USD per ounce.
import { muscatDate, priceSession } from './history.js';
import { isMarketClosed, closedDay, closedSince, closeTime, AHEAD } from './time.js';
import { plausible } from './live.js';

const DAY = 864e5;
const since1971 = (monthly) => (monthly || []).filter((m) => m.d >= '1971-01');

/**
 * The highest price on record: the top daily close, the top monthly close, or the live price when it is higher.
 * `d` is a day (daily data) or a month (monthly data), and null when the live price is the record.
 */
export function recordHigh(history, liveUsd) {
  if (!history) return null;
  const top = (list) => (list || []).reduce((a, b) => (!a || b.c > a.c ? b : a), null);
  const day = top(history.daily), month = top(history.monthly);
  if (!day && !month) return null;
  const rec = day && (!month || day.c >= month.c) ? { usd: day.c, d: day.d, day: true, live: false } : { usd: month.c, d: month.d, day: false, live: false };
  if (Number.isFinite(liveUsd) && liveUsd > rec.usd) return { usd: liveUsd, d: null, day: false, live: true };
  return rec;
}

/**
 * Whether a fall of 20% or more from the record is still under way: the lowest price since the record reached it,
 * and the record has not been regained. Today's price alone can be back within 20% while the fall goes on (OL2).
 */
export function fallUnderway(history, liveUsd, rec, threshold = 0.2) {
  if (!history || !rec || rec.live || !Number.isFinite(liveUsd) || liveUsd >= rec.usd) return false;
  const after = ((rec.day ? history.daily : history.monthly) || []).filter((x) => x.d > rec.d).map((x) => x.c);
  return 1 - Math.min(liveUsd, ...after) / rec.usd >= threshold;
}

/** Every completed fall of `threshold` or more under the running peak since 1971: the peak's year, how deep, months to regain it. */
export function pastFalls(monthly, threshold = 0.2) {
  const m = since1971(monthly);
  if (!m.length) return [];
  const falls = [];
  let peak = m[0].c, at = 0, trough = m[0].c, falling = false;
  for (let i = 1; i < m.length; i++) {
    const c = m[i].c;
    if (c >= peak) {
      if (falling) falls.push({ year: m[at].d.slice(0, 4), depth: 1 - trough / peak, months: i - at });
      peak = c;
      at = i;
      trough = c;
      falling = false;
    } else {
      trough = Math.min(trough, c);
      if (trough <= peak * (1 - threshold)) falling = true;
    }
  }
  return falls;
}

/**
 * Over every monthly start since 1971: the share of times the close `years` later was higher, rounded to tenths,
 * the middle change (usual), and the worst change with the year it started. Null without enough data.
 */
export function higherOdds(monthly, years) {
  const m = since1971(monthly), span = years * 12;
  if (m.length <= span) return null;
  const changes = [];
  for (let i = 0; i + span < m.length; i++) changes.push({ from: m[i].d, r: m[i + span].c / m[i].c - 1 });
  const sorted = [...changes].sort((a, b) => a.r - b.r);
  const share = changes.filter((x) => x.r > 0).length / changes.length;
  // "10 in 10" only when every case was higher, and "0 in 10" only when none was
  const tens = Math.min(Math.max(Math.round(share * 10), share > 0 ? 1 : 0), share < 1 ? 9 : 10);
  return { share, tens, typical: sorted[Math.floor(sorted.length / 2)].r, worst: sorted[0].r, worstFrom: sorted[0].from.slice(0, 4), worstMonth: sorted[0].from };
}

const OLD_AFTER = 15 * 60e3;
const GAP_DAYS = 5; // a weekend with a holiday on each side

/**
 * The price to show: the saved live price, unless the last daily close (when New York closed that day) is newer.
 * While trading is shut it is the saved close of the last trading day, one steady figure for the whole weekend:
 * the feed answered 3650 and 3668.5 in turn on Sunday 29 Nov 2026 (owner, 2026-11-29). A saved price that is not
 * a believable gold price is never used. `old` says the price is more than 15 minutes old, or dated ahead of the
 * phone's clock, so a tab can name its time (design 6.1). Null without either.
 */
export function bestPrice(price, daily, now = Date.now()) {
  const last = daily?.at(-1);
  const closeAt = last ? closeTime(last.d) : -Infinity;
  const real = Number.isFinite(price?.usd) && !(price.updatedAt - now > AHEAD) && plausible(price.usd, { close: last?.c ?? null, closeAt, now });
  const saved = real ? { usd: price.usd, at: Number.isFinite(price.updatedAt) ? price.updatedAt : -Infinity } : null;
  // The last close stands while trading is shut, at a weekend or on a holiday, and after the reopening until a
  // price from open trading arrives: the saved price may be the quote the phone kept while it was shut.
  const weekendQuote = saved && Number.isFinite(saved.at) && saved.at >= closedSince(now) && isMarketClosed(new Date(saved.at));
  const shut = Boolean(last) && last.d === closedDay(now) && (isMarketClosed(new Date(now)) || weekendQuote);
  const pick = saved && !shut && (saved.at >= closeAt || !last) ? saved : last ? { usd: last.c, at: closeAt } : null;
  return pick && { usd: pick.usd, at: pick.at, old: now - pick.at > OLD_AFTER || pick.at - now > AHEAD };
}

/** The 60 completed months before the current Muscat month (the current one is drawn as today's price). */
export function historyWindow(monthly, now = Date.now()) {
  const month = muscatDate(now).slice(0, 7);
  const done = monthly.at(-1)?.d >= month ? monthly.slice(0, -1) : monthly;
  return done.slice(-60);
}

/**
 * Where a record sits on the chart, in points from the first month: points are month-end closes, so a daily
 * record falls inside its month, before that month's point. Null when it is older than the chart.
 */
export function recordX(firstYm, rec) {
  if (!rec || rec.live || !rec.d) return null;
  const [y0, m0] = firstYm.split('-').map(Number);
  const [y, m] = rec.d.slice(0, 7).split('-').map(Number);
  const idx = (y - y0) * 12 + (m - m0);
  const x = rec.day ? idx - 1 + Number(rec.d.slice(8, 10)) / 31 : idx;
  return x < 0 ? null : x;
}

/**
 * The close of the day `days` before the trading day `day` ('YYYY-MM-DD'), as { d, c }: the price "a week ago" is
 * the close of the same weekday last week. A day without a close (a weekend, a holiday) takes the last close
 * before it. Null when no close is within five days of that day: closes that stopped weeks ago gave a "past week"
 * of +21.7% (review, 2026-11-29).
 * It used to be the last close before the same hour `days` earlier (OL1). On a Friday morning that was the
 * Thursday before, and from the evening the Friday, so the same price read "more than a week ago" and then
 * "cheaper than a week ago", and never matched the days of the first page's strip (review, 2026-12-04).
 */
export function closeBefore(daily, day, days) {
  if (!daily?.length || typeof day !== 'string') return null;
  const target = Date.parse(`${day}T00:00:00Z`) - days * DAY;
  const ymd = new Date(target).toISOString().slice(0, 10);
  for (let i = daily.length - 1; i >= 0; i--) {
    if (daily[i].d <= ymd) return target - Date.parse(`${daily[i].d}T00:00:00Z`) <= GAP_DAYS * DAY ? { d: daily[i].d, c: daily[i].c } : null;
  }
  return null;
}

/** Change of `priceUsd`, a price of the trading day `day`, against that close. The Today tab shows the same closes. */
export function moveSince(daily, priceUsd, day, days) {
  if (!Number.isFinite(priceUsd)) return null;
  const ref = closeBefore(daily, day, days);
  return ref ? priceUsd / ref.c - 1 : null;
}

/**
 * The trading day of the price shown (`bp`, from bestPrice): the day of the last close when that close is the
 * price, else the day its own time belongs to (a weekend time belongs to Friday).
 */
export function priceDay(daily, bp) {
  const last = daily?.at(-1);
  return last && bp.usd === last.c && bp.at === closeTime(last.d) ? last.d : priceSession(bp.at);
}

// The annual range and the trading-day counts must use the same dates. A session can
// appear as both a saved close and the displayed price. Never count it against itself.
function earlierCloses(daily, now, before) {
  const cutoff = muscatDate(+now - 365 * DAY);
  const byDate = new Map();
  for (const row of daily || []) {
    if (!Number.isFinite(row?.c) || row.c <= 0 || typeof row.d !== 'string' || row.d < cutoff || row.d >= before) continue;
    const date = new Date(row.d + 'T00:00:00Z'), weekday = date.getUTCDay();
    if (!weekday || weekday === 6 || date.toISOString().slice(0, 10) !== row.d) continue;
    byDate.set(row.d, row);
  }
  return [...byDate.values()].sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
}

/** A missing month is not a year of evidence. Allow long holiday weekends and late daily updates. */
function covered(rows, now, days, min) {
  return rows.length >= min && rows[0].d <= muscatDate(+now - (days - 7) * DAY)
    && rows.at(-1).d >= muscatDate(+now - 7 * DAY)
    && rows.every((row, i) => !i || Date.parse(row.d) - Date.parse(rows[i - 1].d) <= 7 * DAY);
}

/**
 * Compare one prior observation per trading day with the latest quote. Round both sides to
 * the displayed karat and currency first. Equal displayed prices are never cheaper.
 */
export function buyingComparison(daily, bp, now, displayed) {
  if (!Number.isFinite(bp?.at) || !Number.isFinite(bp.usd) || bp.usd <= 0
    || +now - bp.at > 4 * DAY || bp.at > +now + AHEAD) return null;
  const day = priceDay(daily, bp);
  const rows = earlierCloses(daily, now, day);
  if (!covered(rows, now, 365, 150)) return null;
  const latest = displayed(bp.usd);
  const low = rows.reduce((a, b) => a.c <= b.c ? a : b);
  const count = (samples) => ({
    lower: samples.filter((x) => displayed(x.c) < latest).length,
    total: samples.length,
  });
  const start = muscatDate(+now - 30 * DAY);
  const recent = rows.filter((x) => x.d >= start);
  return {
    low, year: count(rows), month: covered(recent, now, 30, 12) ? count(recent) : null,
  };
}

/** My gold includes the latest price in the range and assigns it to its own trading session. */
export function yearRange(daily, now, usd, at = +now) {
  const hasQuote = Number.isFinite(usd) && Number.isFinite(at);
  const day = hasQuote ? priceDay(daily, { usd, at }) : muscatDate(+now + DAY);
  const year = earlierCloses(daily, now, day);
  if (!year.length) return null;
  if (hasQuote) year.push({ d: day, c: usd });
  const pick = (better) => year.reduce((a, b) => (better(b.c, a.c) ? b : a));
  const lo = pick((x, y) => x < y), hi = pick((x, y) => x > y);
  return { lo: { d: lo.d, c: lo.c }, hi: { d: hi.d, c: hi.c } };
}

/**
 * The monthly close for the same month `years` before the latest month; null when the data does not reach back,
 * or when its latest month is older than last month (it would name the wrong month as "5 years ago").
 */
export function closeYearsAgo(monthly, years, now = Date.now()) {
  const last = monthly?.at(-1);
  if (!last) return null;
  const [cy, cm] = muscatDate(now).split('-').map(Number);
  if (last.d < (cm === 1 ? `${cy - 1}-12` : `${cy}-${String(cm - 1).padStart(2, '0')}`)) return null;
  const [y, mo] = last.d.split('-');
  const want = `${Number(y) - years}-${mo}`;
  const hit = monthly.find((x) => x.d === want);
  return hit ? { d: hit.d, c: hit.c } : null;
}

import { sessionDate, isMarketClosed, isTradingDay, closedSince } from './time.js';

const DAY = 864e5;
const ymdOf = (t) => new Date(t).toISOString().slice(0, 10);
const dayNum = (ymd) => Date.parse(`${ymd}T00:00:00Z`) / DAY;

const MAX_MISSED = 2; // trading days whose closes may be missing before a comparison is no longer made

/** Trading days after `from` and before `to`: 0 between a Friday and a Monday, or across a holiday. */
export function daysMissed(from, to) {
  let n = 0;
  for (let d = dayNum(from) + 1; d < dayNum(to); d++) if (isTradingDay(ymdOf(d * DAY))) n++;
  return n;
}

/**
 * Latest close before the current session; null when more than two trading days are missing between them. It used to
 * be three calendar days, which hid every comparison on the Monday after a holiday Friday, and on a Tuesday whose
 * Monday close had not been saved yet.
 */
export function lastClose(daily, now) {
  const sd = sessionDate(now);
  for (let i = daily.length - 1; i >= 0; i--) {
    if (daily[i].d < sd) return daysMissed(daily[i].d, sd) > MAX_MISSED ? null : daily[i];
  }
  return null;
}

const HOUR = 3600e3;
/** The calendar date in Muscat (UTC+4) at instant t. */
export const muscatDate = (t) => ymdOf(+t + 4 * HOUR);

/** The trading day before `ymd`: Friday for a Monday, and never a holiday. */
export function prevTradingDay(ymd) {
  let n = dayNum(ymd) - 1;
  while (!isTradingDay(ymdOf(n * DAY))) n--;
  return ymdOf(n * DAY);
}

/**
 * A time in a closure stands for the last trading minute before it: the feed keeps moving its time on while the
 * market is shut, with the price frozen.
 */
const lastTradingMoment = (t) => (isMarketClosed(new Date(t)) ? closedSince(t) - 60e3 : t);

/** The trading day a price dated `at` belongs to, as YYYY-MM-DD: a weekend price belongs to Friday, a holiday's to the day before it. */
export const priceSession = (at) => sessionDate(new Date(lastTradingMoment(at)));

/**
 * The close a price is compared with: the last close before the price's own session, so the weekend
 * shows Friday's move. `yesterday` says whether that close was the day before today in Muscat.
 */
export function compareClose(daily, priceAt, now) {
  const lc = lastClose(daily, new Date(lastTradingMoment(priceAt)));
  if (!lc) return null;
  return { d: lc.d, c: lc.c, yesterday: lc.d === muscatDate(+now - DAY) };
}

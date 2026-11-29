import { sessionDate, isMarketClosed, closeHourUtc } from './time.js';

const DAY = 864e5;
const dayNum = (ymd) => Date.parse(`${ymd}T00:00:00Z`) / DAY;

/** Latest close before the current session; null when it is more than 3 days old. */
export function lastClose(daily, now) {
  const sd = sessionDate(now);
  for (let i = daily.length - 1; i >= 0; i--) {
    if (daily[i].d < sd) return dayNum(sd) - dayNum(daily[i].d) > 3 ? null : daily[i];
  }
  return null;
}

const MIN_CLOSES = 150, FRESH_DAYS = 7, PRICE_DAYS = 4;
/**
 * Share (0..1) of the closes in the last 365 days that are strictly below `price`. Null without a year that can be
 * trusted: fewer than 150 closes in it, the newest more than 7 days old, or a price (from `priceAt`) more than
 * 4 days old, for which "today" would be false. One close alone used to say "cheaper than almost every day in the
 * past 12 months" (review, 2026-11-29).
 */
export function yearShareBelow(daily, price, now, priceAt = +now) {
  if (+now - priceAt > PRICE_DAYS * DAY) return null;
  const today = dayNum(sessionDate(now)), cutoff = today - 365;
  let n = 0, below = 0, newest = -Infinity;
  for (const { d, c } of daily) {
    const day = dayNum(d);
    if (day < cutoff) continue;
    n++;
    if (day > newest) newest = day;
    if (c < price) below++;
  }
  return n >= MIN_CLOSES && today - newest <= FRESH_DAYS ? below / n : null;
}

/** 0 cheapest ... 4 most expensive, cut at 10%, 35%, 65% and 90% (design 7.4). */
export function tierOf(share) {
  return share < 0.1 ? 0 : share < 0.35 ? 1 : share < 0.65 ? 2 : share < 0.9 ? 3 : 4;
}

/** 0: buying favourable, 1: ordinary moment, 2: selling favourable. */
export function hintOf(tier) {
  return tier < 2 ? 0 : tier === 2 ? 1 : 2;
}

const HOUR = 3600e3;
const YMD = /^\d{4}-\d{2}-\d{2}$/;
const ymdOf = (t) => new Date(t).toISOString().slice(0, 10);
/** The calendar date in Muscat (UTC+4) at instant t. */
export const muscatDate = (t) => ymdOf(+t + 4 * HOUR);

function prevTradingDay(ymd) {
  let n = dayNum(ymd) - 1;
  while ([0, 6].includes(new Date(n * DAY).getUTCDay())) n--;
  return ymdOf(n * DAY);
}

/** A news line dated `ymd` stays up until the trading day after it has passed (QA22). */
export function newsVisible(ymd, now) {
  if (typeof ymd !== 'string' || !YMD.test(ymd)) return false;
  const t = Date.parse(`${ymd}T00:00:00Z`);
  if (!Number.isFinite(t) || ymdOf(t) !== ymd) return false; // 2026-13-45 or 31 November
  const today = muscatDate(now);
  return ymd >= prevTradingDay(today) && ymd <= today; // never a date that has not come
}

/**
 * A weekend time stands for Friday's last trading minute: the feed keeps moving its time on while the market is
 * shut, with the price frozen at Friday's.
 */
function lastTradingMoment(t) {
  if (!isMarketClosed(new Date(t))) return t;
  const d = new Date(t);
  const fri = ymdOf(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 2) % 7)));
  return Date.parse(`${fri}T00:00:00Z`) + closeHourUtc(fri) * HOUR - 60e3;
}

/**
 * The close a price is compared with: the last close before the price's own session, so the weekend
 * shows Friday's move. `yesterday` says whether that close was the day before today in Muscat.
 */
export function compareClose(daily, priceAt, now) {
  const lc = lastClose(daily, new Date(lastTradingMoment(priceAt)));
  if (!lc) return null;
  return { d: lc.d, c: lc.c, yesterday: lc.d === muscatDate(+now - DAY) };
}

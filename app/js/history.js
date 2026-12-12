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

const HOUR = 3600e3;
const ymdOf = (t) => new Date(t).toISOString().slice(0, 10);
/** The calendar date in Muscat (UTC+4) at instant t. */
export const muscatDate = (t) => ymdOf(+t + 4 * HOUR);

/** The weekday before `ymd`: Friday for a Monday. */
export function prevTradingDay(ymd) {
  let n = dayNum(ymd) - 1;
  while ([0, 6].includes(new Date(n * DAY).getUTCDay())) n--;
  return ymdOf(n * DAY);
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

/** The trading day a price dated `at` belongs to, as YYYY-MM-DD: a weekend price belongs to Friday. */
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

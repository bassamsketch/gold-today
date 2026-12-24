const HOUR = 3600e3;
/** A price dated more than this far ahead of the phone's clock has an unknown age. */
export const AHEAD = 5 * 60e3;
const utcYmd = (t) => new Date(t).toISOString().slice(0, 10);

// the n-th Sunday of a month (1-12), as a day of the month
function nthSunday(year, month, n) {
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  return 1 + ((7 - first) % 7) + (n - 1) * 7;
}

/**
 * The UTC hour of the 17:00 New York close on the UTC date `ymd`: 21 while New York keeps summer time
 * (second Sunday of March to first Sunday of November), else 22 (TD2).
 */
export function closeHourUtc(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  const summer = (m > 3 && m < 11) || (m === 3 && d >= nthSunday(y, 3, 2)) || (m === 11 && d < nthSunday(y, 11, 1));
  return summer ? 21 : 22;
}

const DAY = 864e5;
const dateOf = (ymd) => new Date(`${ymd}T00:00:00Z`);

/** Easter Sunday of a year (anonymous Gregorian algorithm), as YYYY-MM-DD. */
export function easter(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** The weekdays the world gold market is shut: New Year's Day, Good Friday and Christmas Day. */
export function isHoliday(ymd) {
  const md = ymd.slice(5);
  return md === '01-01' || md === '12-25' || utcYmd(Date.parse(`${easter(Number(ymd.slice(0, 4)))}T00:00:00Z`) - 2 * DAY) === ymd;
}

/** Whether gold trades on the date `ymd`. */
export function isTradingDay(ymd) {
  const w = dateOf(ymd).getUTCDay();
  return w !== 0 && w !== 6 && !isHoliday(ymd);
}

const step = (ymd, days) => utcYmd(+dateOf(ymd) + days * DAY);

/** The moment of a day's close, in milliseconds: when New York stops trading (design D7). */
export const closeTime = (ymd) => +dateOf(ymd) + closeHourUtc(ymd) * HOUR;

/**
 * Spot gold stops at 17:00 New York time before a weekend or a holiday and reopens at 18:00 the evening before the
 * next trading day (design D7). The break of one hour on other evenings is not counted.
 */
export function isMarketClosed(now) {
  const session = sessionDate(now);
  if (!isTradingDay(session)) return true;
  const before = step(session, -1); // the calendar day whose New York close opened this session
  return !isTradingDay(before) && +now < closeTime(before) + HOUR;
}

/** The last trading day (YYYY-MM-DD) before the closure that `now` is in, or was last in: a Friday, or the day before a holiday. */
export function closedDay(now) {
  for (let d = utcYmd(now); ; d = step(d, -1)) {
    if (isTradingDay(d) && !isTradingDay(step(d, 1)) && +now >= closeTime(d)) return d;
  }
}

/** When that closure began: the New York close on that day. */
export const closedSince = (now) => closeTime(closedDay(now));

/** The trading day on which gold trades again after the closure `now` is in. Its session opens before dawn in Muscat. */
export function reopenDay(now) {
  let d = step(closedDay(now), 1);
  while (!isTradingDay(d)) d = step(d, 1);
  return d;
}

/** The trading session a moment belongs to, as YYYY-MM-DD: after the New York close it is the next day's. */
export function sessionDate(now) {
  return utcYmd(now.getTime() + (24 - closeHourUtc(utcYmd(now))) * HOUR);
}

/**
 * What the status line may claim (QA24). 'loading' in the first 8 s before any fetch has answered,
 * 'none' without a price, 'closed' at the weekend for a price from Friday's last trading, 'delayed' when the
 * price itself is over 15 minutes old (or, at the weekend, older than Friday's close), 'live' only while the
 * last successful fetch is at most 30 s old, else 'recent'.
 */
export function liveStatus({ price, updatedAt, fetchedAt = null, now, startedAt = null }) {
  const starting = fetchedAt == null && startedAt != null && now - startedAt < 8e3;
  if (price == null || !Number.isFinite(price)) return starting ? 'loading' : 'none';
  if (updatedAt - now > AHEAD) return 'delayed';
  if (isMarketClosed(new Date(now))) {
    // the last trading day's price is true only of a price from then; an older one names its own time (TD1)
    return updatedAt != null && updatedAt >= closedSince(now) - 15 * 60e3 ? 'closed' : 'delayed';
  }
  if (starting) return 'loading';
  if (updatedAt == null || now - updatedAt > 15 * 60e3) return 'delayed';
  if (fetchedAt != null && now - fetchedAt <= 30e3) return 'live';
  return 'recent';
}

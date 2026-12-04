// The first page's story (owner, 2026-12-04): what gold did on the day of the price shown, what stands out about
// it, the last five trading days, and the closes a week, a month and a year ago. Pure functions, USD an ounce.
//
// The rules, in words:
// R1. A price belongs to its trading day (a weekend price to Friday). It is compared with the last close before
//     that day, as the change line always was.
// R2. The headline word needs that close to be the trading day before: a move over two days is not "today's".
//     Under 0.1% either way gold is steady. 1.5% or more is a drop or a jump. Between them it fell or rose.
// R3. One thing may stand out, the first of these that the closes show:
//     a. the price is above (or below) every close of the last 20 trading days or more: "the highest since" the
//        day it was last that high, or "in 12 months" when no close of a full year reaches it;
//     b. three or more days running the same way, today included;
//     c. the largest one-day move that way for 10 trading days or more: "since" the last day that moved as much.
//        Moves are compared in money, as the page shows them, not in percent.
//     b and c need a headline word that is not "steady".
// R4. The strip of days shows the last five trading days with each day's change from the one before. The day of
//     the price is among them only when its change is one day's change (R2). A day a week old or more is left
//     out, so that a weekday's name always means the nearest one.
//     A day the market was shut has no close, so the day after it shows its change from the last close before.
// R5. A week, a month and a year ago are the closes of the same day then (the last close before it when that day
//     had none), so the week's figure is the sum of the strip's days. The Outlook tab's past week and past month
//     use the same closes.
import { compareClose, muscatDate, prevTradingDay, priceSession } from './history.js';
import { closeBefore } from './insights.js';

const DAY = 864e5;
export const STEADY = 0.001, BIG_MOVE = 0.015;
export const LEVEL_DAYS = 20, MOVE_DAYS = 10, RUN_DAYS = 3, YEAR_CLOSES = 150, STRIP_DAYS = 5;
const ymdOf = (t) => new Date(t).toISOString().slice(0, 10);

// R3a. `year` holds the closes of the 365 days before the price's day, oldest first.
function level(year, usd) {
  for (const [kind, reaches] of [['high', (c) => c >= usd], ['low', (c) => c <= usd]]) {
    let n = 0, hit = null;
    for (let i = year.length - 1; i >= 0; i--) {
      if (reaches(year[i].c)) { hit = year[i]; break; }
      n++;
    }
    if (hit ? n >= LEVEL_DAYS : n > 0 && year.length >= YEAR_CLOSES) return { kind, since: hit ? hit.d : null };
  }
  return null;
}

// R3b. Today's move and the closes before it that moved the same way, without a break.
function run(year, move) {
  const up = move > 0;
  let days = 1;
  for (let i = year.length - 1; i > 0; i--) {
    const d = year[i].c - year[i - 1].c;
    if (!(up ? d > 0 : d < 0)) break;
    days++;
  }
  return days >= RUN_DAYS ? { kind: 'run', up, days } : null;
}

// R3c. The last day that moved as much the same way, and how many trading days lie between.
function biggest(year, move) {
  const up = move > 0, size = Math.abs(move);
  for (let i = year.length - 1; i > 0; i--) {
    const d = year[i].c - year[i - 1].c;
    if ((up ? d > 0 : d < 0) && Math.abs(d) >= size) return year.length - 1 - i >= MOVE_DAYS ? { kind: 'big', up, since: year[i].d } : null;
  }
  return year.length >= YEAR_CLOSES ? { kind: 'big', up, since: null } : null;
}

/**
 * The story of the price `usd` dated `at`, from the saved closes; null without a price or closes.
 *   day          the price's trading day, YYYY-MM-DD
 *   today        whether that day is today in Muscat
 *   ref          the close it is compared with, { d, c, yesterday }, or null when the closes are too old
 *   consecutive  whether that close is the trading day before `day`
 *   move         usd less that close, or null
 *   verdict      'drop', 'fall', 'flat', 'rise' or 'jump'; null unless `consecutive`
 *   standout     { kind: 'high' | 'low', since }, { kind: 'run', up, days }, { kind: 'big', up, since } or null;
 *                `since` is a day, or null for "in 12 months"
 *   days         up to five trading days, oldest first: { d, c, change }
 */
export function dayStory({ daily, usd, at, now }) {
  if (!Number.isFinite(usd) || !Number.isFinite(at) || !daily?.length) return null;
  const day = priceSession(at);
  const ref = compareClose(daily, at, now);
  const before = daily.filter((x) => x.d < day);
  const consecutive = Boolean(ref) && ref.d === prevTradingDay(day);
  const move = ref ? usd - ref.c : null;
  const pct = ref ? usd / ref.c - 1 : 0;
  const verdict = !consecutive ? null : Math.abs(pct) < STEADY ? 'flat' : pct <= -BIG_MOVE ? 'drop' : pct < 0 ? 'fall' : pct >= BIG_MOVE ? 'jump' : 'rise';
  const from = ymdOf(Date.parse(`${day}T00:00:00Z`) - 365 * DAY);
  const year = before.filter((x) => x.d >= from);
  const moved = verdict && verdict !== 'flat';
  const standout = !ref ? null : level(year, usd) || (moved ? run(year, move) || biggest(year, move) : null);
  const tail = (consecutive ? [...before, { d: day, c: usd }] : before).slice(-(STRIP_DAYS + 1));
  const today = muscatDate(now), weekAgo = ymdOf(Date.parse(`${today}T00:00:00Z`) - 7 * DAY);
  const days = !ref ? [] : tail.slice(1).map((x, i) => ({ d: x.d, c: x.c, change: x.c - tail[i].c })).filter((x) => x.d > weekAgo);
  return { day, today: day === today, ref, consecutive, move, verdict, standout, days };
}

/** The closes a week, a month and a year before the trading day `day`; null where no close is near that day (R5). */
export function compareRefs(daily, day) {
  return { week: closeBefore(daily, day, 7), month: closeBefore(daily, day, 30), year: closeBefore(daily, day, 365) };
}

/** The points of the drawing: the closes from `ref` up to the day of the price, then the price itself. */
export function chartPoints(daily, ref, day, usd) {
  if (!ref || !daily?.length) return [];
  return [...daily.filter((x) => x.d >= ref.d && x.d < day).map((x) => ({ d: x.d, c: x.c })), { d: day, c: usd }];
}

/**
 * The prices last seen on the last two days the app was opened, oldest first: [{ d, usd }]. `today` is the Muscat
 * date. The same day keeps its latest price. A saved day later than today means the phone's clock was wrong on one
 * of the two days: it is dropped.
 */
export function noteVisit(visits, today, usd) {
  const saved = Array.isArray(visits) ? visits : [];
  if (!Number.isFinite(usd)) return saved;
  const list = saved.some((x) => x.d > today) ? saved.filter((x) => x.d <= today) : saved;
  const last = list.at(-1);
  if (last && last.d === today) return last.usd === usd ? list : [...list.slice(0, -1), { d: today, usd }];
  return [...list, { d: today, usd }].slice(-2);
}

/**
 * The visit to name on the first page: the last one before today, when it was before the day of the close the
 * price is compared with (`refDay`). A later one would repeat "than yesterday". Null when over a year old.
 */
export function lastVisit(visits, today, refDay) {
  if (!refDay) return null;
  const seen = (Array.isArray(visits) ? visits : []).filter((x) => x.d < today).at(-1);
  if (!seen || seen.d >= refDay) return null;
  return Date.parse(`${today}T00:00:00Z`) - Date.parse(`${seen.d}T00:00:00Z`) > 365 * DAY ? null : { d: seen.d, usd: seen.usd };
}

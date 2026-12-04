// The first page's story, worked by hand from the real closes (tests/fixtures/closes.json, saved 2026-12-03).
// USD an ounce: 26 Nov 3566.13, 27 Nov 3653.94, 30 Nov 3625.47, 1 Dec 3609.83, 2 Dec 3661.95, 3 Dec 3743.03.
// One-day moves: 19 Nov -100.55, 20 Nov -86.44, 24 Nov -78.43, 30 Nov -28.47, 1 Dec -15.64, 2 Dec +52.12, 3 Dec +81.08.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dayStory, compareRefs, chartPoints, noteVisit, lastVisit } from '../app/js/story.js';
import { closeBefore, moveSince } from '../app/js/insights.js';
import { priceSession, prevTradingDay } from '../app/js/history.js';

const REAL = JSON.parse(readFileSync(new URL('./fixtures/closes.json', import.meta.url), 'utf8'));
const near = (a, b, eps = 0.005) => assert.ok(Math.abs(a - b) < eps, `${a} is not ${b}`);
const T = (iso) => Date.parse(iso);
const DAY = 864e5;
// n closes on consecutive weekdays ending on `end`, with the prices given by fn(i), i = 0 for the oldest
function weekdays(n, end, fn) {
  const out = [];
  for (let t = T(`${end}T00:00:00Z`); out.length < n; t -= DAY) {
    if (![0, 6].includes(new Date(t).getUTCDay())) out.unshift({ d: new Date(t).toISOString().slice(0, 10) });
  }
  return out.map((x, i) => ({ d: x.d, c: fn(i) }));
}

test('a price belongs to its trading day, and the weekend to Friday', () => {
  assert.equal(priceSession(T('2026-12-04T06:35:00Z')), '2026-12-04');
  assert.equal(priceSession(T('2026-12-03T21:30:00Z')), '2026-12-03', 'New York closes at 22:00 UTC in winter');
  assert.equal(priceSession(T('2026-12-03T23:30:00Z')), '2026-12-04', 'after the close it is the next day');
  assert.equal(priceSession(T('2026-12-05T10:00:00Z')), '2026-12-04', 'Saturday stands for Friday');
  assert.equal(prevTradingDay('2026-12-07'), '2026-12-04');
  assert.equal(prevTradingDay('2026-12-04'), '2026-12-03');
});

test('Friday 4 December 2026, 10:35 in Muscat: gold dropped, the biggest one-day fall since 19 November', () => {
  const s = dayStory({ daily: REAL, usd: 3644.89, at: T('2026-12-04T06:35:00Z'), now: T('2026-12-04T06:35:10Z') });
  assert.equal(s.day, '2026-12-04');
  assert.equal(s.today, true);
  assert.deepEqual(s.ref, { d: '2026-12-03', c: 3743.03, yesterday: true });
  assert.equal(s.consecutive, true);
  near(s.move, -98.14);
  assert.equal(s.verdict, 'drop'); // -2.62%
  // falls of 98.14 or more: the last was 19 November (-100.55); ten trading days lie between
  assert.deepEqual(s.standout, { kind: 'big', up: false, since: '2026-11-19' });
  assert.deepEqual(s.days.map((x) => x.d), ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']);
  [-28.47, -15.64, 52.12, 81.08, -98.14].forEach((v, i) => near(s.days[i].change, v));
  assert.deepEqual(s.days.map((x) => x.c), [3625.47, 3609.83, 3661.95, 3743.03, 3644.89]);
});

test('the headline word follows the size of the move: under 0.1% steady, 1.5% or more a drop or a jump', () => {
  const verdict = (usd) => dayStory({ daily: REAL, usd, at: T('2026-12-04T06:35:00Z'), now: T('2026-12-04T06:35:10Z') }).verdict;
  const ref = 3743.03;
  assert.equal(verdict(ref * (1 - 0.0151)), 'drop');
  assert.equal(verdict(ref * (1 - 0.0149)), 'fall');
  assert.equal(verdict(ref * (1 - 0.0011)), 'fall');
  assert.equal(verdict(ref * (1 - 0.0009)), 'flat');
  assert.equal(verdict(ref), 'flat');
  assert.equal(verdict(ref * 1.0009), 'flat');
  assert.equal(verdict(ref * 1.0011), 'rise');
  assert.equal(verdict(ref * 1.0149), 'rise');
  assert.equal(verdict(ref * 1.0151), 'jump');
});

test('a fall smaller than one of the last ten trading days is not called the biggest', () => {
  // -80: the fall of 20 November (-86.44) was larger, and only nine trading days lie between
  const s = dayStory({ daily: REAL, usd: 3743.03 - 80, at: T('2026-12-04T06:35:00Z'), now: T('2026-12-04T06:35:10Z') });
  assert.equal(s.verdict, 'drop');
  assert.equal(s.standout, null);
});

test('at the weekend the story is Friday\'s: its close against Thursday\'s', () => {
  const daily = [...REAL, { d: '2026-12-04', c: 3644.89 }];
  const s = dayStory({ daily, usd: 3644.89, at: T('2026-12-04T12:00:00Z'), now: T('2026-12-05T08:00:00Z') });
  assert.equal(s.day, '2026-12-04');
  assert.equal(s.today, false);
  assert.deepEqual(s.ref, { d: '2026-12-03', c: 3743.03, yesterday: false });
  assert.equal(s.verdict, 'drop');
  assert.deepEqual(s.days.map((x) => x.d), ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']);
  near(s.days.at(-1).change, -98.14);
});

test('on Monday the price is compared with Friday, and the day counts as the next after it', () => {
  const daily = [...REAL, { d: '2026-12-04', c: 3644.89 }];
  const s = dayStory({ daily, usd: 3660, at: T('2026-12-07T06:00:00Z'), now: T('2026-12-07T06:00:05Z') });
  assert.equal(s.ref.d, '2026-12-04');
  assert.equal(s.ref.yesterday, false);
  assert.equal(s.consecutive, true);
  assert.equal(s.verdict, 'rise'); // +0.41%
  assert.deepEqual(s.days.map((x) => x.d), ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-07']);
});

test('while yesterday\'s close is not saved yet, nothing is said about "today"', () => {
  const daily = REAL.filter((x) => x.d <= '2026-12-02'); // Thursday's close has not arrived
  const s = dayStory({ daily, usd: 3740, at: T('2026-12-04T02:30:00Z'), now: T('2026-12-04T02:30:05Z') });
  assert.equal(s.ref.d, '2026-12-02');
  assert.equal(s.consecutive, false);
  assert.equal(s.verdict, null, 'a move over two days is not today\'s move');
  assert.equal(s.standout, null);
  // the strip shows saved days only: a tile for today would hold two days of change. Thursday 26 and Friday 27
  // November are left out: on a Friday, "Thu" and "Fri" would be read as yesterday and today
  assert.deepEqual(s.days.map((x) => x.d), ['2026-11-30', '2026-12-01', '2026-12-02']);
  near(s.move, 3740 - 3661.95);
});

test('closes that stopped days ago give no story', () => {
  const daily = REAL.filter((x) => x.d <= '2026-11-20');
  const s = dayStory({ daily, usd: 3644.89, at: T('2026-12-04T06:35:00Z'), now: T('2026-12-04T06:35:10Z') });
  assert.equal(s.ref, null);
  assert.equal(s.move, null);
  assert.equal(s.verdict, null);
  assert.equal(s.standout, null);
  assert.deepEqual(s.days, []);
});

test('without a price or closes there is no story', () => {
  assert.equal(dayStory({ daily: REAL, usd: null, at: T('2026-12-04T06:35:00Z'), now: T('2026-12-04T06:35:10Z') }), null);
  assert.equal(dayStory({ daily: [], usd: 3644.89, at: T('2026-12-04T06:35:00Z'), now: T('2026-12-04T06:35:10Z') }), null);
  assert.equal(dayStory({ daily: null, usd: 3644.89, at: T('2026-12-04T06:35:00Z'), now: T('2026-12-04T06:35:10Z') }), null);
});

test('three days the same way are a run, and the run is named before the size of the move', () => {
  // 40 weekdays to Thursday 3 December: 4000 and 4040 in turn, a rise to 4040 four days before the end, then
  // 3970, 3940 and 3910; today down 100
  const daily = weekdays(40, '2026-12-03', (i) => (i < 37 ? 4000 + ((i + 1) % 2) * 40 : 4000 - (i - 36) * 30));
  assert.equal(daily.at(-4).c, 4040);
  assert.deepEqual(daily.slice(-3).map((x) => x.c), [3970, 3940, 3910]);
  const s = dayStory({ daily, usd: 3810, at: T('2026-12-04T06:35:00Z'), now: T('2026-12-04T06:35:10Z') });
  assert.equal(s.verdict, 'drop');
  // lower than all 40 closes, but 40 closes are not a year: no "lowest in 12 months"; down four days running
  assert.deepEqual(s.standout, { kind: 'run', up: false, days: 4 });
});

test('a price not seen for twenty trading days or more is named with the day it was last seen', () => {
  // 30 weekdays at 4000, one of them 4200 (25 closes before the end); today 4150
  const daily = weekdays(30, '2026-12-03', (i) => (i === 5 ? 4200 : 4000 + (i % 2)));
  const s = dayStory({ daily, usd: 4150, at: T('2026-12-04T06:35:00Z'), now: T('2026-12-04T06:35:10Z') });
  assert.deepEqual(s.standout, { kind: 'high', since: daily[5].d });
  // only 19 closes since a higher one: not named; it falls to the size of the move (largest rise of the 30 days: no earlier rise as large)
  const near19 = weekdays(30, '2026-12-03', (i) => (i === 10 ? 4200 : 4000 + (i % 2)));
  const t = dayStory({ daily: near19, usd: 4150, at: T('2026-12-04T06:35:00Z'), now: T('2026-12-04T06:35:10Z') });
  assert.deepEqual(t.standout, { kind: 'big', up: true, since: near19[10].d });
});

test('"in 12 months" needs a year of closes behind it', () => {
  const year = weekdays(200, '2026-12-03', (i) => 4000 + (i % 2));
  const hi = dayStory({ daily: year, usd: 4100, at: T('2026-12-04T06:35:00Z'), now: T('2026-12-04T06:35:10Z') });
  assert.deepEqual(hi.standout, { kind: 'high', since: null });
  const lo = dayStory({ daily: year, usd: 3900, at: T('2026-12-04T06:35:00Z'), now: T('2026-12-04T06:35:10Z') });
  assert.deepEqual(lo.standout, { kind: 'low', since: null });
  // the same price over 100 closes: not a year, so the level is not named and neither is "the biggest in 12 months"
  const short = weekdays(100, '2026-12-03', (i) => 4000 + (i % 2));
  assert.equal(dayStory({ daily: short, usd: 4100, at: T('2026-12-04T06:35:00Z'), now: T('2026-12-04T06:35:10Z') }).standout, null);
});

test('a steady day has nothing that stands out by its size', () => {
  const year = weekdays(200, '2026-12-03', (i) => (i === 100 ? 4400 : 4000 + (i % 2) * 30));
  const s = dayStory({ daily: year, usd: year.at(-1).c - 1, at: T('2026-12-04T06:35:00Z'), now: T('2026-12-04T06:35:10Z') });
  assert.equal(s.verdict, 'flat');
  assert.equal(s.standout, null);
});

test('a week, a month and a year ago are the closes of the same day then, on this tab and on the Outlook', () => {
  // Friday 4 December 2026: a week ago is Friday 27 November, whatever the hour. The first version took the price
  // at the same hour a week earlier (Thursday's close in the morning, Friday's from the evening), so one price read
  // "more than a week ago" on Friday and "cheaper than a week ago" on Saturday (review, 2026-12-04)
  assert.deepEqual(closeBefore(REAL, '2026-12-04', 7), { d: '2026-11-27', c: 3653.94 });
  assert.deepEqual(compareRefs(REAL, '2026-12-04'), {
    week: { d: '2026-11-27', c: 3653.94 }, month: { d: '2026-11-04', c: 4060.36 }, year: { d: '2025-12-04', c: 4208.77 },
  });
  near(moveSince(REAL, 3644.89, '2026-12-04', 7), 3644.89 / 3653.94 - 1, 1e-12);
  // the week's figure is the sum of the five days of the strip
  const s = dayStory({ daily: REAL, usd: 3644.89, at: T('2026-12-04T06:35:00Z'), now: T('2026-12-04T06:35:10Z') });
  near(s.days.reduce((sum, x) => sum + x.change, 0), 3644.89 - 3653.94, 1e-9);
  // a day without a close (a weekend, a holiday) takes the last close before it: Sunday 6 December has Friday's
  assert.equal(closeBefore(REAL, '2026-12-13', 7).d, '2026-12-03');
  assert.equal(closeBefore(REAL, '2026-01-01', 7).d, '2025-12-24', '25 December 2025 has no close');
});

test('a comparison whose close is missing is left out', () => {
  const recent = REAL.filter((x) => x.d >= '2026-11-10');
  assert.deepEqual(compareRefs(recent, '2026-12-04'), { week: { d: '2026-11-27', c: 3653.94 }, month: null, year: null });
  const holed = REAL.filter((x) => x.d < '2026-11-20' || x.d > '2026-11-27'); // no close within five days of a week ago
  assert.equal(compareRefs(holed, '2026-12-04').week, null);
  assert.deepEqual(compareRefs(null, '2026-12-04'), { week: null, month: null, year: null });
  assert.equal(moveSince(REAL, null, '2026-12-04', 7), null);
});

test('the biggest move is judged in money, as the page shows it, not in percent', () => {
  // 200 weekdays: 5000, then one fall of 100 dollars (2% of 5000), then 50 dollars a day down to 3000, then 3000 and
  // 3020 in turn with one close of 2925 fourteen days before the end. Today falls 90 dollars from 3020 (3%).
  const year = weekdays(200, '2026-12-03', (i) => (i < 30 ? 5000 : i <= 68 ? 4900 - 50 * (i - 30) : i === 185 ? 2925 : 3000 + (i % 2) * 20));
  assert.deepEqual([year[29].c, year[30].c, year[68].c, year.at(-1).c], [5000, 4900, 3000, 3020]);
  const s = dayStory({ daily: year, usd: 2930, at: T('2026-12-04T06:35:00Z'), now: T('2026-12-04T06:35:10Z') });
  assert.equal(s.verdict, 'drop');
  // in rials a gram the reader sees a fall of 100 as larger than one of 90: "the biggest since" that day. In
  // percent today's fall would be the largest of the year
  assert.deepEqual(s.standout, { kind: 'big', up: false, since: year[30].d });
});

test('the drawing runs from the close it is compared with to the price shown, each day once', () => {
  const pts = chartPoints(REAL, { d: '2026-11-26', c: 3566.13 }, '2026-12-04', 3644.89);
  assert.deepEqual(pts.map((p) => p.d), ['2026-11-26', '2026-11-27', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']);
  assert.equal(pts[0].c, 3566.13);
  assert.equal(pts.at(-1).c, 3644.89);
  // at the weekend the price shown is Friday's saved close: it is not drawn twice
  const daily = [...REAL, { d: '2026-12-04', c: 3644.89 }];
  const wk = chartPoints(daily, { d: '2026-11-27', c: 3653.94 }, '2026-12-04', 3644.89);
  assert.deepEqual(wk.map((p) => p.d), ['2026-11-27', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']);
  assert.deepEqual(chartPoints(REAL, null, '2026-12-04', 3644.89), []);
});

test('the phone remembers the last price seen on each of the last two days it was opened', () => {
  let v = noteVisit([], '2026-12-01', 3609.5);
  assert.deepEqual(v, [{ d: '2026-12-01', usd: 3609.5 }]);
  v = noteVisit(v, '2026-12-01', 3612);
  assert.deepEqual(v, [{ d: '2026-12-01', usd: 3612 }], 'the same day keeps its latest price');
  v = noteVisit(v, '2026-12-04', 3644.89);
  assert.deepEqual(v, [{ d: '2026-12-01', usd: 3612 }, { d: '2026-12-04', usd: 3644.89 }]);
  v = noteVisit(v, '2026-12-07', 3660);
  assert.deepEqual(v, [{ d: '2026-12-04', usd: 3644.89 }, { d: '2026-12-07', usd: 3660 }]);
  assert.deepEqual(noteVisit(v, '2026-12-07', NaN), v, 'a missing price changes nothing');
  // a saved day later than today means the clock was wrong on one of the two days: that day is dropped, so the
  // line can never wait a year for a future date to arrive (review, 2026-12-04)
  assert.deepEqual(noteVisit(v, '2026-12-06', 3650), [{ d: '2026-12-04', usd: 3644.89 }, { d: '2026-12-06', usd: 3650 }]);
  assert.deepEqual(noteVisit([{ d: '2027-12-01', usd: 3000 }], '2026-12-06', 3650), [{ d: '2026-12-06', usd: 3650 }]);
});

test('the last visit is shown only when it was before the close the price is compared with', () => {
  const v = [{ d: '2026-12-01', usd: 3612 }, { d: '2026-12-04', usd: 3644.89 }];
  assert.deepEqual(lastVisit(v, '2026-12-04', '2026-12-03'), { d: '2026-12-01', usd: 3612 });
  // a visit yesterday would repeat "than yesterday"
  assert.equal(lastVisit([{ d: '2026-12-03', usd: 3700 }, { d: '2026-12-04', usd: 3644.89 }], '2026-12-04', '2026-12-03'), null);
  // on Monday a visit on Saturday saw Friday's close, which is what the price is compared with
  assert.equal(lastVisit([{ d: '2026-12-05', usd: 3644.89 }], '2026-12-07', '2026-12-04'), null);
  assert.equal(lastVisit([{ d: '2026-12-04', usd: 3644.89 }], '2026-12-04', '2026-12-03'), null, 'today alone is no earlier visit');
  assert.equal(lastVisit([{ d: '2025-11-01', usd: 4000 }], '2026-12-04', '2026-12-03'), null, 'over a year ago');
  assert.equal(lastVisit([], '2026-12-04', '2026-12-03'), null);
  assert.equal(lastVisit(v, '2026-12-04', null), null, 'nothing to compare with');
});

test('the strip never shows a day a week old or more, so no weekday name can be read as another day', () => {
  // after midnight in Muscat on Friday 4 December the price still belongs to Thursday's trading day
  const s = dayStory({ daily: REAL.filter((x) => x.d <= '2026-12-02'), usd: 3745, at: T('2026-12-03T20:30:00Z'), now: T('2026-12-03T20:30:05Z') });
  assert.equal(s.day, '2026-12-03');
  assert.equal(s.today, false);
  assert.deepEqual(s.days.map((x) => x.d), ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03'], 'Friday 27 November is a week before today');
});

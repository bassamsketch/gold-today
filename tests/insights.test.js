import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { recordHigh, pastFalls, higherOdds, moveSince, priceDay, yearRange, closeYearsAgo, bestPrice, historyWindow, recordX, fallUnderway } from '../app/js/insights.js';

test('the worst 10 years name the month they started, not the peak', () => {
  assert.equal(higherOdds(history.monthly, 10).worstMonth, '1980-07');
});

test('bestPrice uses the newer of the saved price and the last close, and says when it is old', () => {
  const daily = [{ d: '2026-11-24', c: 3600 }, { d: '2026-11-25', c: 3574 }];
  const now = Date.parse('2026-11-26T10:00:00Z');
  // a saved price from before the last close loses to the close (when New York closed that day: 22:00 UTC in winter)
  assert.deepEqual(bestPrice({ usd: 3700, updatedAt: Date.parse('2026-11-25T08:00:00Z') }, daily, now), { usd: 3574, at: Date.parse('2026-11-25T22:00:00Z'), old: true });
  // a fresh live price wins and is not old
  assert.deepEqual(bestPrice({ usd: 3580, updatedAt: now - 60e3 }, daily, now), { usd: 3580, at: now - 60e3, old: false });
  // no saved price at all: the close
  assert.equal(bestPrice({ usd: null, updatedAt: null }, daily, now).usd, 3574);
  assert.equal(bestPrice({ usd: null }, [], now), null);
});

test('historyWindow keeps 60 completed months before the current one', () => {
  const m = Array.from({ length: 70 }, (_, i) => ({ d: `${2021 + Math.floor((i + 1) / 12)}-${String(((i + 1) % 12) + 1).padStart(2, '0')}`, c: i }));
  // the data ends in 2026-11; in November the last entry is this month's running close and is left out
  assert.equal(m.at(-1).d, '2026-11');
  const nov = historyWindow(m, Date.parse('2026-11-26T10:00:00Z'));
  assert.equal(nov.length, 60);
  assert.equal(nov.at(-1).d, '2026-10');
  // on 1 December, before December's first close, November is complete and stays
  const dec = historyWindow(m, Date.parse('2026-12-01T06:00:00Z'));
  assert.equal(dec.at(-1).d, '2026-11');
});

test('recordX puts a daily record inside its own month, before that month-end point', () => {
  // points are month-end closes; 28 January sits just before the January point
  assert.ok(Math.abs(recordX('2021-11', { d: '2026-01-28', day: true }) - (50 - 1 + 28 / 31)) < 1e-9);
  assert.equal(recordX('2021-11', { d: '2026-01', day: false }), 50);
  assert.equal(recordX('2021-11', { d: '1980-01', day: false }), null);
});

const history = JSON.parse(readFileSync(new URL('../app/data/history.json', import.meta.url), 'utf8'));
const months = (start, values) => values.map((c, i) => {
  const [y, m] = start.split('-').map(Number);
  const n = y * 12 + (m - 1) + i;
  return { d: `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`, c };
});

test('recordHigh prefers a daily close above the monthly ones, and the live price above both', () => {
  const h = { daily: [{ d: '2026-01-28', c: 5418.55 }, { d: '2026-02-02', c: 5000 }], monthly: months('2026-01', [5100, 5278.51]) };
  assert.deepEqual(recordHigh(h, 3574), { usd: 5418.55, d: '2026-01-28', day: true, live: false });
  assert.deepEqual(recordHigh({ daily: [], monthly: months('1980-01', [675.31]) }, null), { usd: 675.31, d: '1980-01', day: false, live: false });
  assert.deepEqual(recordHigh(h, 5500), { usd: 5500, d: null, day: false, live: true });
  assert.equal(recordHigh(null, 3574), null);
});

test('pastFalls lists only completed falls of 20% or more', () => {
  // a 25% fall that regains the peak 7 months after it, then a 15% dip, then an unfinished 30% fall
  const m = months('1971-01', [100, 90, 80, 75, 80, 90, 95, 100, 110, 94, 110, 120, 84, 90]);
  const falls = pastFalls(m);
  assert.equal(falls.length, 1);
  assert.equal(falls[0].year, '1971');
  assert.ok(Math.abs(falls[0].depth - 0.25) < 1e-9);
  assert.equal(falls[0].months, 7);
});

test('pastFalls on the real data finds the five falls since 1971', () => {
  const falls = pastFalls(history.monthly);
  assert.deepEqual(falls.map((x) => x.year), ['1973', '1974', '1980', '2008', '2011']);
  assert.deepEqual(falls.map((x) => x.months), [6, 43, 316, 18, 106]);
  assert.equal(Math.round(falls[2].depth * 100), 62);
});

test('higherOdds counts how often the price was higher, the usual and the worst result', () => {
  const ten = higherOdds(history.monthly, 10);
  assert.equal(ten.tens, 8);
  assert.equal(ten.worstFrom, '1980');
  assert.equal(Math.round(ten.worst * 100), -44);
  assert.ok(ten.typical > 0);
  assert.equal(higherOdds(history.monthly, 1).tens, 6);
  // a steady rise is always higher
  const up = higherOdds(months('1971-01', Array.from({ length: 30 }, (_, i) => 100 + i)), 1);
  assert.equal(up.share, 1);
  assert.equal(higherOdds(months('1971-01', [1, 2, 3]), 5), null);
});

test('moveSince compares with the close of the same day a week or a month before (review, 2026-12-04)', () => {
  const daily = [{ d: '2026-11-17', c: 3800 }, { d: '2026-11-18', c: 3725.18 }, { d: '2026-11-19', c: 3624.63 }, { d: '2026-11-25', c: 3574 }];
  // a price of Thursday 26 November is compared with the close of Thursday 19 November, at any hour of the day
  assert.ok(Math.abs(moveSince(daily, 3574, '2026-11-26', 7) - (3574 / 3624.63 - 1)) < 1e-12);
  // and a price of Wednesday 25 with the close of Wednesday 18
  assert.ok(Math.abs(moveSince(daily, 3574, '2026-11-25', 7) - (3574 / 3725.18 - 1)) < 1e-12);
  assert.equal(moveSince(daily, 3574, '2026-11-25', 30), null);
  assert.equal(moveSince(daily, null, '2026-11-25', 7), null);
});

test('the day of the price shown is the last close\'s own day, or the trading day of a live price', () => {
  const daily = [{ d: '2026-12-02', c: 3661.95 }, { d: '2026-12-03', c: 3743.03 }];
  assert.equal(priceDay(daily, { usd: 3743.03, at: Date.parse('2026-12-03T22:00:00Z') }), '2026-12-03');
  assert.equal(priceDay(daily, { usd: 3644.89, at: Date.parse('2026-12-04T06:35:00Z') }), '2026-12-04');
  assert.equal(priceDay(daily, { usd: 3650, at: Date.parse('2026-12-05T10:00:00Z') }), '2026-12-04', 'a weekend time belongs to Friday');
  // in summer 21:00 UTC is the New York close itself: the close still belongs to its own day
  assert.equal(priceDay([{ d: '2026-07-08', c: 4000 }], { usd: 4000, at: Date.parse('2026-07-08T21:00:00Z') }), '2026-07-08');
  assert.equal(priceDay(null, { usd: 4000, at: Date.parse('2026-07-08T12:00:00Z') }), '2026-07-08');
});

test('yearRange finds the lowest and highest close of the last 365 days', () => {
  const daily = [{ d: '2025-11-01', c: 9999 }, { d: '2026-01-28', c: 5418.55 }, { d: '2026-11-20', c: 3538.19 }, { d: '2026-11-25', c: 3574 }];
  assert.deepEqual(yearRange(daily, new Date('2026-11-25T12:00:00Z')), { lo: { d: '2026-11-20', c: 3538.19 }, hi: { d: '2026-01-28', c: 5418.55 } });
  assert.equal(yearRange([], new Date()), null);
});

test('closeYearsAgo finds the same month some years back', () => {
  const m = months('2016-11', Array.from({ length: 121 }, (_, i) => 1000 + i));
  const now = Date.parse('2026-11-29T12:00:00Z');
  assert.deepEqual(closeYearsAgo(m, 5, now), { d: '2021-11', c: 1060 });
  assert.deepEqual(closeYearsAgo(m, 10, now), { d: '2016-11', c: 1000 });
  assert.equal(closeYearsAgo(m, 11, now), null);
});

test('"5 years ago" needs monthly data that reaches this month or the last one (review, 2026-11-29)', () => {
  const now = Date.parse('2026-11-29T12:00:00Z');
  const m = [{ d: '2021-08', c: 1800 }, { d: '2021-11', c: 1790 }, { d: '2026-08', c: 3400 }];
  assert.equal(closeYearsAgo(m, 5, now), null); // data that stopped in August gave August 2021 as "5 years ago"
  assert.deepEqual(closeYearsAgo([...m, { d: '2026-11', c: 3650 }], 5, now), { d: '2021-11', c: 1790 });
  // on the 1st, before the month's first close, last month's entry is the newest
  assert.deepEqual(closeYearsAgo([{ d: '2021-10', c: 1780 }, { d: '2026-10', c: 3875 }], 5, Date.parse('2026-11-01T06:00:00Z')), { d: '2021-10', c: 1780 });
});

test('a week or month move is not measured against a much older close (review, 2026-11-29)', () => {
  // closes that stopped four weeks ago read "+21.7% in the past week"
  assert.equal(moveSince([{ d: '2026-10-30', c: 3500 }, { d: '2026-10-31', c: 3000 }], 3650, '2026-11-27', 7), null);
  // Monday 23 Nov has no close here: the close of Friday 20 Nov, three days before it, stands in (a weekend, or
  // a holiday beside one, is fine)
  assert.ok(Math.abs(moveSince([{ d: '2026-11-20', c: 3500 }, { d: '2026-11-27', c: 3600 }], 3650, '2026-11-30', 7) - (3650 / 3500 - 1)) < 1e-12);
});

test('a 12-month high or low set by the price shown carries that price\'s own date (review, 2026-11-29)', () => {
  const daily = [{ d: '2026-01-28', c: 5418.55 }, { d: '2026-11-20', c: 3538.19 }];
  const sun = new Date('2026-11-29T10:00:00Z'), fri = Date.parse('2026-11-27T21:00:00Z');
  assert.deepEqual(yearRange(daily, sun, 3400, fri).lo, { d: '2026-11-27', c: 3400 }); // Friday's session, even after midnight in Muscat
});

test('the 12-month range counts the price of today, so today is never outside it (MG2)', () => {
  const daily = [{ d: '2026-01-28', c: 5418.55 }, { d: '2026-11-20', c: 3538.19 }];
  const now = new Date('2026-11-26T10:00:00Z');
  assert.deepEqual(yearRange(daily, now, 3400).lo, { d: '2026-11-26', c: 3400 });
  assert.deepEqual(yearRange(daily, now, 5600).hi, { d: '2026-11-26', c: 5600 });
  assert.deepEqual(yearRange(daily, now, 4000), yearRange(daily, now));
});

test('a fall of 20% or more stays under way until the record is regained (OL2)', () => {
  const h = { daily: [{ d: '2026-01-28', c: 5418.55 }, { d: '2026-11-20', c: 3538.19 }], monthly: [{ d: '2026-01', c: 5000 }] };
  assert.equal(fallUnderway(h, 4400, recordHigh(h, 4400)), true); // 19% below now, 35% below on 20 Nov
  const shallow = { daily: [{ d: '2026-01-28', c: 5418.55 }, { d: '2026-11-20', c: 4700 }], monthly: [] };
  assert.equal(fallUnderway(shallow, 4600, recordHigh(shallow, 4600)), false);
  assert.equal(fallUnderway(h, 5500, recordHigh(h, 5500)), false); // a new record
});

test('while the market is closed, every tab shows the saved close of the last trading day, not the feed (owner, 2026-11-29)', () => {
  // On Sunday 29 Nov 2026 the feed answered 3650 and 3668.5 in turn while trading was shut, so the price on every
  // tab moved by half a percent back and forth under the words "Friday's last price".
  const daily = [{ d: '2026-11-26', c: 3566.13 }, { d: '2026-11-27', c: 3653.94 }];
  const sun = Date.parse('2026-11-29T12:00:00Z'), close = Date.parse('2026-11-27T22:00:00Z');
  for (const usd of [3650, 3668.5]) {
    assert.deepEqual(bestPrice({ usd, updatedAt: sun - 30e3 }, daily, sun), { usd: 3653.94, at: close, old: true });
  }
  // Friday's close is not saved yet (the job runs hours late): the feed's price stands in
  const sat = Date.parse('2026-11-28T01:00:00Z');
  assert.equal(bestPrice({ usd: 3650, updatedAt: sat - 30e3 }, daily.slice(0, 1), sat).usd, 3650);
  // Monday, trading again: the live price is back
  const mon = Date.parse('2026-11-30T08:00:00Z');
  assert.equal(bestPrice({ usd: 3671, updatedAt: mon - 5e3 }, daily, mon).usd, 3671);
  // Sunday after the reopening (23:00 UTC in winter)
  const reopened = Date.parse('2026-11-29T23:30:00Z');
  assert.equal(bestPrice({ usd: 3662, updatedAt: reopened - 5e3 }, daily, reopened).usd, 3662);
});

test('a saved price that is not a real price, or is dated ahead of the clock, never counts as fresh (review, 2026-11-29)', () => {
  const daily = [{ d: '2026-11-25', c: 3574 }];
  const now = Date.parse('2026-11-26T10:00:00Z');
  assert.equal(bestPrice({ usd: 0, updatedAt: now - 60e3 }, daily, now).usd, 3574);
  assert.equal(bestPrice({ usd: -5, updatedAt: now - 60e3 }, daily, now).usd, 3574);
  assert.equal(bestPrice({ usd: 0, updatedAt: now }, [], now), null);
  // the phone's clock is a day behind, so a saved price seems to come from the future: its age is unknown
  assert.equal(bestPrice({ usd: 3580, updatedAt: now + 864e5 }, daily, now).old, true);
});

test('"10 in 10" is said only when every case was higher, and "0 in 10" only when none was (review, 2026-11-29)', () => {
  // 25 monthly closes: 13 one-year spans, one of them a loss (share 0.92 rounds to 9, share 0.96 would round to 10)
  const up = (n, from) => Array.from({ length: n }, (_, i) => ({ d: `${1990 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`, c: from + i }));
  const rising = up(50, 1000);
  assert.equal(higherOdds(rising, 1).tens, 10);
  const oneLoss = rising.map((x, i) => (i === 49 ? { ...x, c: 900 } : x)); // 38 spans, the last one a loss: share 0.97
  assert.equal(higherOdds(oneLoss, 1).share < 1, true);
  assert.equal(higherOdds(oneLoss, 1).tens, 9);
  const falling = up(50, 1000).map((x, i) => ({ ...x, c: 2000 - i }));
  const oneGain = falling.map((x, i) => (i === 49 ? { ...x, c: 5000 } : x));
  assert.equal(higherOdds(oneGain, 1).tens, 1);
});

// The phone keeps the first price it read while trading was shut. After the Sunday reopening that weekend quote
// was shown for a moment in place of the close the weekend had shown (final review, 2026-11-29).
test('after the reopening the Friday close stays until a price from open trading arrives', () => {
  const daily = [{ d: '2026-11-26', c: 3566.13 }, { d: '2026-11-27', c: 3653.94 }];
  const held = { usd: 3668.5, updatedAt: Date.parse('2026-11-29T12:00:00Z') };
  const reopened = Date.parse('2026-11-29T23:30:00Z'), monday = Date.parse('2026-11-30T05:00:00Z');
  assert.equal(bestPrice(held, daily, reopened).usd, 3653.94);
  assert.equal(bestPrice(held, daily, monday).usd, 3653.94);
  assert.equal(bestPrice(held, daily, monday).old, true);
  assert.equal(bestPrice({ usd: 3662, updatedAt: reopened - 5e3 }, daily, reopened).usd, 3662);
  // a price from Friday's last hour of trading is older than the close, which is that day's last price
  const lastHour = { usd: 3655.5, updatedAt: Date.parse('2026-11-27T21:40:00Z') };
  assert.equal(bestPrice(lastHour, daily, monday).usd, 3653.94);
  // without the Friday close saved, the weekend quote is all there is
  assert.equal(bestPrice(held, daily.slice(0, 1), monday).usd, 3668.5);
});

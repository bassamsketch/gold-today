import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sharedHorizon, bankView, sideOf, forecastRecord, fallNow, fallsSummary, keptOdds, risingOdds, earlierPrices, gap, scaleAt } from '../app/js/outlook.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-4, `${a} is not ${b}`);

test('the banks shown are those whose forecast is for the date most of them share', () => {
  assert.equal(sharedHorizon([{ horizon: '2027-12' }, { horizon: '2027-06' }, { horizon: '2027-12' }]), '2027-12');
  assert.equal(sharedHorizon([]), '');
  assert.equal(sharedHorizon([{ horizon: '2028-06' }, { horizon: '2027-12' }]), '2027-12'); // a tie goes to the nearer date
  const v = bankView({ targets: [{ institution: 'B', usd: 5250, horizon: '2027-12' }, { institution: 'A', usd: 4650, horizon: '2027-12' }, { institution: 'C', usd: 9000, horizon: '2027-06' }] }, Date.parse('2026-12-12'));
  assert.equal(v.horizon, '2027-12');
  assert.equal(v.n, 2);
  assert.deepEqual(v.list.map((x) => x.institution), ['A', 'B']); // lowest first; the bank with another date is left out
  assert.equal(bankView({ targets: [] }), null);
  assert.equal(bankView(null), null);
  assert.equal(bankView({ targets: [{ institution: 'X', usd: NaN, horizon: '2027-12' }] }), null); // a forecast without a price is not one
});

test('a range of forecasts is above, below or around today, by the figures as shown', () => {
  assert.equal(sideOf(57.5, 64.9, 46.3), 'up');
  assert.equal(sideOf(30.1, 40.2, 46.3), 'down');
  assert.equal(sideOf(40.2, 50.1, 46.3), 'both');
  assert.equal(sideOf(46.3, 46.3, 46.3), 'same');
  assert.equal(sideOf(46.3, 50.1, 46.3), 'up'); // the lowest forecast shows as today's price: none is below it
  assert.equal(sideOf(40.2, 46.3, 46.3), 'down');
});

test('earlier forecasts are set against what happened, oldest first, and the verdict says which way they missed', () => {
  const lbma = { winners: [{ year: 2025, forecast: 2925, actual: 3431.54 }, { year: 2024, forecast: 2170, actual: 2386.2 }], survey: { year: 2026, avg: 4741.97 } };
  // a close each week from 5 January 2026: 4400 and 4500 in turn, 4450 on average
  const daily = [{ d: '2025-12-31', c: 1 }, ...Array.from({ length: 52 }, (_, i) => ({ d: new Date(Date.UTC(2026, 0, 5 + i * 7)).toISOString().slice(0, 10), c: i % 2 ? 4500 : 4400 }))];
  const r = forecastRecord(lbma, daily, Date.parse('2026-12-04T08:00:00Z'));
  assert.deepEqual(r.rows.map((x) => [x.year, x.kind, x.partial]), [[2024, 'best', false], [2025, 'best', false], [2026, 'average', true]]);
  near(r.rows[0].miss, 2170 / 2386.2 - 1);   // 9.1% too low
  near(r.rows[1].miss, 2925 / 3431.54 - 1);  // 14.8% too low
  near(r.rows[2].miss, 4741.97 / 4450 - 1);  // 6.6% above the year so far
  assert.equal(r.verdict, 'both');
  // once the survey's year is over, it is no longer "so far"
  assert.equal(forecastRecord(lbma, daily, Date.parse('2027-01-05T08:00:00Z')).rows[2].partial, false);
  assert.equal(forecastRecord({ winners: lbma.winners }, daily, 0).verdict, 'low');
  assert.equal(forecastRecord({ survey: lbma.survey }, daily, 0).verdict, 'high');
  assert.equal(forecastRecord({}, daily, 0), null);
  // a year with only a few closes, or whose closes start after January, has no average to compare with
  assert.equal(forecastRecord({ survey: lbma.survey }, daily.slice(0, 15), 0), null);
  assert.equal(forecastRecord({ survey: lbma.survey }, daily.filter((x) => x.d >= '2026-03-01'), 0), null);
  assert.equal(forecastRecord({ survey: { year: 2025, avg: 3000 } }, daily, 0), null);
  assert.equal(forecastRecord(null, daily, 0), null);
  // a broken row is left out, and a forecast right to within half a percent takes no side
  const odd = forecastRecord({ winners: [{ year: 2023, forecast: NaN, actual: 1900 }, { year: 2022, forecast: 1803, actual: 1800 }] }, daily, 0);
  assert.deepEqual(odd.rows.map((x) => x.year), [2022]);
  assert.equal(odd.verdict, null);
});

test('the fall under way says how long ago the record was', () => {
  const history = { daily: [{ d: '2026-01-28', c: 5000 }, { d: '2026-06-01', c: 3200 }, { d: '2026-12-03', c: 3700 }], monthly: [] };
  const rec = { usd: 5000, d: '2026-01-28', day: true, live: false };
  const now = Date.parse('2026-12-04T08:00:00Z');
  // 28 January to 4 December is 310 days. The price reached 36% under the record in June, so the fall is under way
  // though today is 25% under
  assert.deepEqual(fallNow(history, 3740, rec, now), { months: 10 });
  // the price never reached 20% under the record, the record is today's price, or it has been regained: no fall
  assert.equal(fallNow({ daily: [{ d: '2026-01-28', c: 5000 }, { d: '2026-06-01', c: 4600 }], monthly: [] }, 4700, rec, now), null);
  assert.equal(fallNow(history, 5100, { usd: 5100, d: null, day: false, live: true }, now), null);
  assert.equal(fallNow(history, 5000, rec, now), null);
  assert.equal(fallNow(null, 3740, rec, now), null);
  // a record from the monthly closes counts its months from the middle of that month, and at least one
  const monthly = { daily: [], monthly: [{ d: '2026-10', c: 5000 }, { d: '2026-11', c: 3900 }] };
  assert.equal(fallNow(monthly, 3900, { usd: 5000, d: '2026-10', day: false, live: false }, Date.parse('2026-12-04T08:00:00Z')).months, 2);
  assert.equal(fallNow(monthly, 3900, { usd: 5000, d: '2026-10', day: false, live: false }, Date.parse('2026-10-20T08:00:00Z')).months, 1);
});

test('earlier falls are summed up by their shortest and longest wait and their depths', () => {
  const falls = [{ year: '1973', depth: 0.2101, months: 6 }, { year: '1980', depth: 0.6208, months: 316 }, { year: '2008', depth: 0.2143, months: 18 }];
  assert.deepEqual(fallsSummary(falls), { n: 3, shortest: 6, longest: 316, shallow: 0.2101, deep: 0.6208 });
  assert.equal(fallsSummary([]), null);
  assert.equal(fallsSummary(null), null);
});

test('gold kept for 1, 5 and 10 years: only the periods the data covers', () => {
  // 30 months, each higher than the last: a year later the price was always higher, and 5 years are not covered
  const monthly = Array.from({ length: 30 }, (_, i) => ({ d: `${1971 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`, c: 100 + i }));
  const rows = keptOdds(monthly);
  assert.deepEqual(rows.map((r) => [r.years, r.tens]), [[1, 10]]);
  assert.deepEqual(keptOdds([]), []);
});

test('"the longer it was kept" is said only when each longer period was higher more often, or as often', () => {
  assert.equal(risingOdds([{ tens: 6 }, { tens: 7 }, { tens: 8 }]), true);
  assert.equal(risingOdds([{ tens: 6 }, { tens: 6 }, { tens: 8 }]), true);
  assert.equal(risingOdds([{ tens: 6 }, { tens: 5 }, { tens: 8 }]), false);
  assert.equal(risingOdds([{ tens: 8 }, { tens: 8 }, { tens: 8 }]), false);
  assert.equal(risingOdds([{ tens: 6 }]), false);
  assert.equal(risingOdds([]), false);
});

test('earlier prices: the close of the same day a year ago, and the same month 5 and 10 years ago', () => {
  const history = {
    daily: [{ d: '2025-12-03', c: 4200 }, { d: '2025-12-04', c: 4208.77 }, { d: '2026-12-03', c: 3743.03 }],
    monthly: [{ d: '2016-12', c: 1157.36 }, { d: '2021-12', c: 1828.78 }, { d: '2026-11', c: 3625.47 }, { d: '2026-12', c: 3743.03 }],
  };
  const now = Date.parse('2026-12-04T08:00:00Z');
  assert.deepEqual(earlierPrices(history, '2026-12-04', now), [{ years: 1, d: '2025-12-04', c: 4208.77 }, { years: 5, d: '2021-12', c: 1828.78 }, { years: 10, d: '2016-12', c: 1157.36 }]);
  // closes that do not reach back a year, and months that are missing, are left out
  assert.deepEqual(earlierPrices({ daily: [{ d: '2026-12-03', c: 3743.03 }], monthly: [{ d: '2021-12', c: 1828.78 }, { d: '2026-12', c: 3743.03 }] }, '2026-12-04', now), [{ years: 5, d: '2021-12', c: 1828.78 }]);
  assert.deepEqual(earlierPrices(null, '2026-12-04', now), []);
});

test('a difference is taken between the two figures as shown, to their decimals', () => {
  assert.equal(gap(67.0, 46.3, 1), 20.7);   // not 20.700000000000003
  assert.equal(gap(46.3, 52.0, 1), -5.7);
  assert.equal(gap(568, 503, 0), 65);
  assert.equal(gap(64.9, 46.3, 1), 18.6);
  assert.equal(gap(9.43, 9.4, 2), 0.03);
});

test('a place on a scale stays inside its track, and one value alone sits in the middle', () => {
  assert.equal(scaleAt(46.3, 46.3, 64.9), 4);
  assert.equal(scaleAt(64.9, 46.3, 64.9), 96);
  near(scaleAt(55.6, 46.3, 64.9), 50);
  assert.equal(scaleAt(50, 50, 50), 50);
  assert.equal(scaleAt(10, 46.3, 64.9), 4);  // never off the track
  assert.equal(scaleAt(99, 46.3, 64.9), 96);
});

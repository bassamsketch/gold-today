// The profit calculator (owner, 2026-12-04): gold bought today and sold later at a price the reader chooses.
// Worked by hand first, at 3,640 dollars an ounce: a gram of 22 karat is 41.248 rials, of 24 karat 44.998.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planOutcome, breakEven, riseOdds, moveOdds, growth, paceOf, yearlyRate, sameMoneyBar, normalPrice } from '../app/js/plan.js';

const near = (a, b, tol = 1e-3) => assert.ok(Math.abs(a - b) < tol, `${a} is not ${b}`);
const NOW = 3640;
const piece = { grams: 20, karat: 22, paid: 1000 };

test('a piece sold later: the gold then, what a shop pays for it, and the profit against the price paid', () => {
  // at 5,250 dollars a gram of 22 karat is 59.492: the gold is 1,189.84, a shop keeps 2% to 6% of it (4% in the middle)
  const o = planOutcome(piece, NOW, 5250);
  assert.equal(o.value, 1190);
  assert.deepEqual(o.pay, [1118, 1166]);
  assert.equal(o.payMid, 1142);
  assert.equal(o.profit, 142);          // 1,142 less the 1,000 paid: the two figures as shown
  near(o.pct, 0.142);
  near(o.change, 5250 / 3640 - 1);
  // sold the same day at the same price, the making charge, the VAT and the shop's cut are all lost
  const same = planOutcome(piece, NOW, NOW);
  assert.equal(same.value, 825);
  assert.equal(same.payMid, 792);
  assert.equal(same.profit, -208);
  near(same.pct, -0.208);
});

test('a bar loses less on the way in and out: a cut of 1% to 3%, and 24 karat jewellery is cut as jewellery', () => {
  // 20 g of 24 karat is 899.95 rials of gold
  const bar = planOutcome({ grams: 20, karat: 24, paid: 940, bar: true }, NOW, NOW);
  assert.deepEqual(bar.pay, [873, 891]);
  assert.equal(bar.payMid, 882);
  assert.equal(bar.profit, -58);
  const chain = planOutcome({ grams: 20, karat: 24, paid: 940 }, NOW, NOW);
  assert.deepEqual(chain.pay, [846, 882]);
});

test('small pieces are counted to a tenth of a rial, as the buying helper does', () => {
  // 2 g of 21 karat: 78.75 rials of gold
  const o = planOutcome({ grams: 2, karat: 21, paid: 95 }, NOW, NOW);
  assert.equal(o.value, 78.7);
  assert.equal(o.payMid, 75.6);
  assert.equal(o.profit, -19.4);
});

test('impossible input gives no answer', () => {
  assert.equal(planOutcome({ grams: 0, karat: 22, paid: 1000 }, NOW, 5000), null);
  assert.equal(planOutcome({ grams: 20, karat: 23, paid: 1000 }, NOW, 5000), null);
  assert.equal(planOutcome({ grams: 20, karat: 22, paid: 0 }, NOW, 5000), null);
  assert.equal(planOutcome({ grams: 20, karat: 22, paid: 0.4 }, NOW, 5000), null); // shows as 0 rials: no share of nothing
  assert.equal(breakEven({ grams: 20, karat: 22, paid: 0.4 }, NOW), null);
  assert.equal(planOutcome({ grams: 20, karat: 22, paid: 2e6 }, NOW, 5000), null);
  assert.equal(planOutcome(piece, NOW, NaN), null);
  assert.equal(planOutcome(piece, null, 5000), null);
  assert.equal(planOutcome(piece, NOW, 0), null);
});

test('the price gold must reach before the piece sells for what it cost', () => {
  // 1,000 rials back from 20 g after a 4% cut needs 52.083 rials a gram, 26.3% above today's 41.248
  const be = breakEven(piece, NOW);
  near(be.rise, 0.2627);
  near(be.usd, NOW * 1.2627, 1);
  // at that price the shop pays what was paid
  assert.equal(planOutcome(piece, NOW, be.usd).payMid, 1000);
  // a bar bought at a normal price needs far less: 940 back from 20 g after a 2% cut is 47.96 a gram, 6.6% up
  near(breakEven({ grams: 20, karat: 24, paid: 940, bar: true }, NOW).rise, 0.0658);
  // a price under what a shop pays today is already past it
  assert.ok(breakEven({ grams: 20, karat: 22, paid: 700 }, NOW).rise < 0);
  assert.equal(breakEven({ grams: 20, karat: 22, paid: 0 }, NOW), null);
});

test('how often gold rose at least that much in that many years, over every month since 1971', () => {
  // a year at 100, then two years at 150: of the 24 periods of one year, 12 rose 50% and 12 did not move
  const monthly = Array.from({ length: 36 }, (_, i) => ({ d: `${1971 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`, c: i < 12 ? 100 : 150 }));
  assert.deepEqual(riseOdds(monthly, 1, 0.2), { share: 0.5, tens: 5, periods: 24 });
  assert.equal(riseOdds(monthly, 1, 0.5).tens, 5);   // a rise of exactly that much counts
  assert.equal(riseOdds(monthly, 1, 0.6).tens, 0);   // never
  assert.equal(riseOdds(monthly, 1, 0).tens, 10);    // every period ended at least where it began
  assert.equal(riseOdds(monthly, 1, -0.1).tens, 10);
  // "10 in 10" only when it happened every time, and "0 in 10" only when it never did
  const once = monthly.map((m, i) => (i === 12 ? { ...m, c: 151 } : m)); // one period of 24 rose 51%
  assert.equal(riseOdds(once, 1, 0.505).tens, 1);
  assert.equal(riseOdds(monthly.map((m, i) => (i === 35 ? { ...m, c: 99 } : m)), 1, 0).tens, 9);
  // the data must cover the period
  assert.equal(riseOdds(monthly, 3, 0.2), null);
  assert.equal(riseOdds([], 1, 0.2), null);
  assert.equal(riseOdds(monthly, 1, NaN), null);
});

test('the yearly rate that turns the price paid into the price a shop pays', () => {
  near(yearlyRate(1000, 1142, 3), 0.04525, 1e-4);
  near(yearlyRate(1000, 792, 2), -0.11006, 1e-4);
  near(yearlyRate(1000, 1100, 1), 0.1);
  assert.equal(yearlyRate(0, 1100, 1), null);
  assert.equal(yearlyRate(1000, 1100, 0), null);
});

test('the same money in a 24 karat bar: how many grams it buys at a normal premium', () => {
  // 1,000 rials at 44.998 a gram: bars of 20 g to 100 g cost 3% to 6% over their gold, 4.5% in the middle
  const bar = sameMoneyBar(1000, NOW);
  near(bar.grams, 1000 / (44.9975 * 1.045), 0.01);
  near(bar.premium, 0.045);
  // 150 rials buys about 3 g, where small bars cost 6% to 14% over their gold
  near(sameMoneyBar(150, NOW).premium, 0.10);
  assert.equal(sameMoneyBar(0, NOW), null);
  assert.equal(sameMoneyBar(1000, null), null);
  // and what that bar brings later: 21.27 g at 64.9 a gram is 1,380, less a 2% cut
  const later = planOutcome({ grams: bar.grams, karat: 24, paid: 1000, bar: true }, NOW, 5250);
  assert.equal(later.payMid, 1353);
  assert.equal(later.profit, 353);
});

test('without a price typed, the middle of the normal shop price stands in', () => {
  // 20 g of 22 karat: the gold plus 4 to 10 rials a gram, plus 5% VAT, is 950 to 1,076
  assert.equal(normalPrice({ grams: 20, karat: 22 }, NOW), 1013);
  // a bar of 20 g: 3% to 6% over 899.95 of gold is 927 to 954
  assert.equal(normalPrice({ grams: 20, karat: 24, bar: true }, NOW), 941);
  assert.equal(normalPrice({ grams: 0, karat: 22 }, NOW), null);
});

test('a move is counted the way it is said: a rise, a fall, or a price that held', () => {
  // a year at 150, then two years at 100: of the 24 periods of one year, 12 fell a third and 12 did not move
  const monthly = Array.from({ length: 36 }, (_, i) => ({ d: `${1971 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`, c: i < 12 ? 150 : 100 }));
  assert.deepEqual(moveOdds(monthly, 1, -0.2), { kind: 'fall', share: 0.5, tens: 5 }); // a fall of 20% or more
  assert.equal(moveOdds(monthly, 1, -0.4).tens, 0);                                    // never that far
  assert.deepEqual(moveOdds(monthly, 1, 0), { kind: 'hold', share: 0.5, tens: 5 });   // the same price or higher
  assert.deepEqual(moveOdds(monthly, 1, 0.2), { kind: 'rise', share: 0, tens: 0 });
  // a change that shows as 0% is said as "held", though it is a hair above or below
  assert.equal(moveOdds(monthly, 1, 0.004).kind, 'hold');
  assert.equal(moveOdds(monthly, 1, -0.004).kind, 'hold');
  assert.equal(moveOdds(monthly, 3, 0.1), null);
  assert.equal(moveOdds(monthly, 1, NaN), null);
});

test('a rise a year and the change it makes over the years are two readings of one path', () => {
  near(growth(0.10, 3), 0.331);        // 10% a year for 3 years is 33.1%
  near(growth(0.10, 1), 0.10);
  near(growth(-0.05, 2), -0.0975);
  near(paceOf(0.331, 3), 0.10);
  near(paceOf(0.4423, 1), 0.4423);
  near(paceOf(-0.0975, 2), -0.05);
  assert.equal(growth(0.1, 0), null);
  assert.equal(paceOf(-1.2, 3), null);  // a price cannot fall by more than all of it
  assert.equal(growth(NaN, 3), null);
});

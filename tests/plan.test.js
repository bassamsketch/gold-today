// The profit calculator (owner, 2026-12-04): gold bought today and sold later at a price the reader chooses.
// Worked by hand first, at 3,640 dollars an ounce: a gram of 22 karat is 41.248 rials, of 24 karat 44.998.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gramPrice } from '../app/js/price.js';
import { planOutcome, breakEven, normalPrice, guessMove, coverGram } from '../app/js/plan.js';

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

test('without a price typed, the middle of the normal shop price stands in', () => {
  // 20 g of 22 karat: the gold plus 4 to 10 rials a gram, plus 5% VAT, is 950 to 1,076
  assert.equal(normalPrice({ grams: 20, karat: 22 }, NOW), 1013);
  // a bar of 20 g: 3% to 6% over 899.95 of gold is 927 to 954
  assert.equal(normalPrice({ grams: 20, karat: 24, bar: true }, NOW), 941);
  assert.equal(normalPrice({ grams: 0, karat: 22 }, NOW), null);
});

test('a guess is placed against today\'s price in whole percent, and a hair of difference is no difference', () => {
  assert.equal(guessMove(60, 41.2), 46);    // 45.6% above
  assert.equal(guessMove(39, 41.2), -5);    // 5.3% below
  assert.equal(guessMove(41, 41.2), 0);     // half a percent under: about today's price
  assert.equal(guessMove(41.2, 41.2), 0);
  assert.equal(guessMove(0, 41.2), null);
  assert.equal(guessMove(60, 0), null);
  assert.equal(guessMove(NaN, 41.2), null);
});

test('the price that gets the money back is the lowest tenth of a rial at which the answer is no longer a loss', () => {
  // 20 g of 22 karat for 1,028: a shop pays 96% of the gold, so 53.54 rials a gram covers it exactly. At 53.5 the
  // answer shows a loss of 1 rial, so the price said is 53.6
  const plan = { grams: 20, karat: 22, paid: 1028 };
  assert.equal(coverGram(plan, 3640), 53.6);
  // whatever the piece, the answer at the price said is not a loss, and a tenth of a rial lower it is
  for (const p of [plan, { grams: 2, karat: 21, paid: 94.9 }, { grams: 250, karat: 18, paid: 10484 }, { grams: 20, karat: 24, paid: 941, bar: true }, { grams: 5.5, karat: 22, paid: 300 }, { grams: 100, karat: 24, paid: 5000 }, { grams: 20, karat: 22, paid: 700 }]) {
    const price = coverGram(p, 3640), unit = gramPrice(1, p.karat);
    assert.equal(price, Math.round(price * 10) / 10);
    assert.ok(planOutcome(p, 3640, price / unit).profit >= 0, JSON.stringify(p));
    assert.ok(planOutcome(p, 3640, (price - 0.1) / unit).profit < 0, JSON.stringify(p));
  }
  // a piece of a tenth of a gram: many prices show the same amounts, and the lowest of them is the one said (review, 2026-12-04)
  const tiny = { grams: 0.1, karat: 22, paid: 5 }, at = coverGram(tiny, 4230), per = gramPrice(1, 22);
  assert.ok(planOutcome(tiny, 4230, at / per).profit >= 0);
  assert.ok(planOutcome(tiny, 4230, (at - 0.1) / per).profit < 0, `a tenth under ${at} is not a loss`);
  assert.equal(coverGram({ grams: 0, karat: 22, paid: 1028 }, 3640), null);
  assert.equal(coverGram(plan, 0), null);
});

test('the outcome names the share of the gold a shop keeps, the middle of its range for the karat', () => {
  assert.equal(planOutcome({ grams: 20, karat: 22, paid: 1028 }, 3640, 3640).cut, 0.04);
  assert.equal(planOutcome({ grams: 20, karat: 21, paid: 1028 }, 3640, 3640).cut, 0.04);
  assert.equal(planOutcome({ grams: 20, karat: 18, paid: 900 }, 3640, 3640).cut, 0.06);
  assert.equal(planOutcome({ grams: 20, karat: 24, paid: 1089 }, 3640, 3640).cut, 0.04); // 24 karat jewellery
  assert.equal(planOutcome({ grams: 20, karat: 24, paid: 941, bar: true }, 3640, 3640).cut, 0.02);
});

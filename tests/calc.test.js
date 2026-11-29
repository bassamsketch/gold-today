import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseNumber, pieceCost, offerCheck, priceCheck, jewelleryVsBar, examplePrice, exampleOffer, ambiguousComma } from '../app/js/calc.js';
import { gramPrice } from '../app/js/price.js';

const near = (a, b, tol = 0.05) => Math.abs(a - b) <= tol;
const pct = (x) => Math.round(x * 100);

test('priceCheck splits a shop price into gold, the extra, and what a shop pays back', () => {
  const r = priceCheck({ grams: 20, karat: 22, price: 950 }, 3574);
  assert.ok(near(r.gold, 810.0), r.gold);
  assert.ok(near(r.extra, 140.0), r.extra);
  assert.equal(pct(r.extraPct), 17);
  assert.deepEqual(r.band.map(pct), [13, 21]); // making 3 to 6 rials a gram, VAT 5% on the whole price
  assert.equal(r.position, 'within');
  assert.ok(near(r.back, 777.6), r.back);
  assert.equal(r.per100, 82);
  assert.ok(near(r.target, 49.48, 0.01), r.target);
  assert.equal(r.bar, false);
});

test('priceCheck places a price below, within or above the usual band, or under the gold value', () => {
  const at = (price) => priceCheck({ grams: 20, karat: 22, price }, 3574);
  assert.equal(at(880).position, 'below');
  assert.equal(at(1100).position, 'above');
  const under = at(800);
  assert.equal(under.position, 'under');
  assert.equal(under.band, null);
  assert.equal(under.target, null);
  assert.ok(near(under.back, 777.6));
});

test('priceCheck treats karat 24 as a bar only when the switch says so', () => {
  const bar = priceCheck({ grams: 10, karat: 24, price: 465, bar: true }, 3574);
  assert.equal(bar.bar, true);
  assert.deepEqual(bar.band.map(pct), [2, 14]); // premiums 2% to 9%, plus VAT if the shop charges it
  assert.ok(near(bar.back, bar.gold * 0.99, 1e-9));
  const piece = priceCheck({ grams: 10, karat: 24, price: 465, bar: false }, 3574);
  assert.equal(piece.bar, false);
  assert.equal(pct(piece.band[0]), 12);
  assert.equal(priceCheck({ grams: 10, karat: 22, price: 465, bar: true }, 3574).bar, false);
});

test('priceCheck refuses impossible input', () => {
  for (const input of [{ grams: 0, karat: 22, price: 900 }, { grams: 20, karat: 22, price: 0 }, { grams: 20, karat: 22, price: 2e6 }, { grams: 20, karat: 23, price: 900 }, { grams: NaN, karat: 22, price: 900 }]) {
    assert.equal(priceCheck(input, 3574), null, JSON.stringify(input));
  }
  assert.equal(priceCheck({ grams: 20, karat: 22, price: 950 }, null), null);
});

test('priceCheck judges the whole rials the box shows: the extra against the usual extra for the piece (owner, 2026-11-26)', () => {
  const at = (price) => priceCheck({ grams: 20, karat: 22, price }, 3574);
  const { gold, band, usual } = at(950);
  assert.deepEqual(usual, [Math.round(gold * band[0]), Math.round(gold * band[1])]);
  assert.equal(at(gold + usual[0]).position, 'within');
  assert.equal(at(gold + usual[0] - 1).position, 'below');
  assert.equal(at(gold + usual[1]).position, 'within');
  assert.equal(at(gold + usual[1] + 1).position, 'above');
  assert.equal(at(gold - 0.3).under, 'vat'); // shows as the gold's own value, so not "below the gold"
  assert.equal(at(gold - 2).position, 'under');
  assert.equal(at(gold - 2).under, 'gold');
});

// The buying check called every price from the gold's own value up to the usual extra "A good price", even one
// that the 5% VAT alone would exceed (independent review, 2026-11-29).
test('a jewellery price that 5% VAT alone would exceed is unusual, not good', () => {
  const at = (price) => priceCheck({ grams: 20, karat: 22, price }, 3650);
  const gold = 20 * gramPrice(3650, 22), vat = Math.round(gold * 0.05);
  for (const price of [gold + 1, gold * 1.024, gold + vat - 1]) {
    const r = at(price);
    assert.equal(r.position, 'under', String(price));
    assert.equal(r.under, 'vat');
    assert.equal(r.vat, vat);
    assert.equal(r.per100, null);
  }
  assert.equal(at(gold + vat).position, 'below'); // from the VAT up to the usual extra: a good price
  // a bar or coin can sell without VAT, so only a price under the gold itself is unusual
  const bar = priceCheck({ grams: 20, karat: 24, price: 20 * gramPrice(3650, 24) * 1.005, bar: true }, 3650);
  assert.equal(bar.position, 'below');
});

test('a small piece is judged to a tenth of a rial, so whole-rial rounding cannot hide the answer', () => {
  const gold = 0.1 * gramPrice(3650, 18); // about 3.4 rials
  const r = priceCheck({ grams: 0.1, karat: 18, price: gold * 0.9 }, 3650);
  assert.equal(r.dp, 1);
  assert.equal(r.shown, -0.3);
  assert.equal(r.position, 'under'); // it read "A normal price"
  assert.equal(priceCheck({ grams: 20, karat: 22, price: 950 }, 3650).dp, 0);
  const o = offerCheck({ grams: 0.1, karat: 22, offer: 0.1 * gramPrice(3650, 22) * 0.9 }, 3650);
  assert.equal(o.dp, 1);
  assert.equal(o.verdict, 'low'); // 10% under the gold value read "A good offer"
  assert.deepEqual(o.usual, [0.1, 0.2]);
});

test('the offer check uses the same deduction as My gold: about 1% for 24 karat, 2% to 6% for jewellery', () => {
  const value = 10 * gramPrice(3650, 24);
  const at = (f) => offerCheck({ grams: 10, karat: 24, offer: value * f }, 3650);
  assert.deepEqual(at(0.97).usual, [Math.round(value * 0.005), Math.round(value * 0.015)]);
  assert.equal(at(0.97).verdict, 'low'); // 3% under read "A fair offer", while My gold says shops pay 98.5% to 99.5%
  assert.equal(at(0.99).verdict, 'usual');
  assert.equal(at(0.997).verdict, 'close');
  assert.deepEqual(at(0.97).cut, [0.5, 1.5]); // in percent, for the details line
  const jewel = offerCheck({ grams: 10, karat: 22, offer: 10 * gramPrice(3650, 22) * 0.97 }, 3650);
  assert.equal(jewel.verdict, 'usual');
  assert.deepEqual(jewel.cut, [2, 6]);
});

test('with both separators the last one is the decimal point, and a thousands mark sits before three digits', () => {
  assert.equal(parseNumber('1.234,5'), 1234.5); // was read as 1.2345
  assert.equal(parseNumber('3.500,00'), 3500);
  assert.equal(parseNumber('1,234.5'), 1234.5);
  assert.equal(parseNumber('1.200.000,5'), 1200000.5);
  assert.equal(parseNumber('1,2.5'), null);
  assert.equal(parseNumber('1٬5'), null); // was read as 15
  assert.equal(parseNumber('١٬٢٠٠٫٥'), 1200.5);
});

test('priceCheck has no per-100 figure when the price is under the gold value', () => {
  assert.equal(priceCheck({ grams: 20, karat: 22, price: 500 }, 3574).per100, null);
});

test('pieceCost can leave VAT out, for a bar or coin', () => {
  const withVat = pieceCost({ grams: 10, karat: 24, rate: 44, making: 1, mode: 'perGram' }, 3574);
  const noVat = pieceCost({ grams: 10, karat: 24, rate: 44, making: 1, mode: 'perGram', vat: 0 }, 3574);
  assert.ok(near(withVat.total, 450 * 1.05, 1e-9));
  assert.ok(near(noVat.total, 450, 1e-9));
  assert.equal(noVat.vat, 0);
});

test('jewelleryVsBar gives what a shop pays back per 100 paid', () => {
  assert.deepEqual(jewelleryVsBar(3574), { bar: [90, 94], plain: 85, detailed: 80 });
  assert.equal(jewelleryVsBar(null), null);
});

test('parseNumber reads Arabic digits and both decimal styles', () => {
  assert.equal(parseNumber('٣٫٥'), 3.5);
  assert.equal(parseNumber('3,5'), 3.5);
  assert.equal(parseNumber('1,200,000'), 1200000);
  assert.equal(parseNumber('1,200.5'), 1200.5);
  assert.equal(parseNumber('۱۲'), 12);
  assert.equal(parseNumber(' 12 '), 12);
  assert.equal(parseNumber('abc'), null);
  assert.equal(parseNumber(''), null);
});

test('pieceCost adds making charge and 5% VAT', () => {
  const r = pieceCost({ grams: 10, karat: 21, rate: null, making: 2, mode: 'perGram' }, 3470);
  assert.ok(Math.abs(r.gold - 375.34) < 0.01);
  assert.equal(r.making, 20);
  assert.ok(Math.abs(r.vat - 19.767) < 0.01);
  assert.ok(Math.abs(r.total - 415.107) < 0.01);
});

test('pieceCost uses the shop rate and percent making when given', () => {
  const r = pieceCost({ grams: 10, karat: 22, rate: 40, making: 10, mode: 'percent' }, 3470);
  assert.equal(r.gold, 400);
  assert.equal(r.making, 40);
  assert.ok(Math.abs(r.total - 462) < 1e-9);
});

test('offerCheck verdicts', () => {
  const v = (o) => offerCheck({ grams: 10, karat: 22, offer: o }, 3470).verdict;
  assert.deepEqual([400, 390, 380, 360].map(v), ['above', 'close', 'usual', 'low']);
});

// The owner's case (2026-11-29): 38 g of 24 karat is worth about 1,715 rials at $3,650 an ounce, and an offer of
// 3,000 rials was called "An excellent offer". Every offer above the gold value was, up to 999,999 rials.
test('an offer well above the gold value is unusual, never excellent', () => {
  const at = (offer) => offerCheck({ grams: 38, karat: 24, offer }, 3650);
  assert.equal(at(3000).verdict, 'over');
  assert.equal(at(999999).verdict, 'over');
  assert.equal(at(3000).dir, 'above'); // the money line still says how far above
  // "excellent" only up to what shops usually take off at least (2%), on the other side of the gold value
  const value = 38 * gramPrice(3650, 24), lo = Math.round(value * 0.02);
  assert.equal(at(value + lo).verdict, 'above');
  assert.equal(at(value + lo + 1).verdict, 'over');
});

test('the offer verdicts rise in order and then stop at unusual, for every karat and weight', () => {
  const order = ['low', 'usual', 'close', 'above', 'over'];
  for (const karat of [24, 22, 21, 18]) {
    for (const grams of [0.1, 1, 7.5, 38, 250, 5000]) {
      const value = grams * gramPrice(3650, karat);
      let last = 0;
      for (let f = 0.02; f <= 30; f *= 1.07) {
        const offer = Math.min(value * f, 1000000); // the largest amount the box accepts
        const rank = order.indexOf(offerCheck({ grams, karat, offer }, 3650).verdict);
        assert.ok(rank >= last, `${grams} g of ${karat} karat at ${f.toFixed(2)} times the value`);
        last = rank;
      }
      assert.equal(order[last], 'over', `${grams} g of ${karat} karat`);
    }
  }
});

test('extreme inputs return null instead of NaN', () => {
  assert.equal(pieceCost({ grams: 0, karat: 22, rate: null, making: 0, mode: 'perGram' }, 3470), null);
  assert.equal(pieceCost({ grams: 10, karat: 22, rate: null, making: -1, mode: 'perGram' }, 3470), null);
  assert.equal(offerCheck({ grams: 10, karat: 22, offer: 0 }, 3470), null);
  assert.equal(offerCheck({ grams: null, karat: 22, offer: 100 }, 3470), null);
  assert.ok(pieceCost({ grams: 5000, karat: 24, rate: null, making: 100, mode: 'percent' }, 3470).total > 0);
});

test('a comma with three digits after it is ambiguous (thousands or baisa), so it is not guessed (BS5)', () => {
  assert.equal(parseNumber('950,500'), null);
  assert.equal(parseNumber('1,200'), null);
  assert.equal(parseNumber('950،500'), null); // the Arabic comma
  assert.equal(parseNumber('٣،٥'), 3.5);
  assert.equal(parseNumber('950,5'), 950.5);
  assert.equal(parseNumber('١٬٢٠٠'), 1200); // the Arabic thousands separator is never a decimal point
  assert.equal(parseNumber('1,200.500'), 1200.5);
});

test('the offer verdict follows the whole rials the page shows, so it never contradicts them (BS3, owner 2026-11-26)', () => {
  const value = 20 * gramPrice(3574, 22);
  const lo = Math.round(value * 0.02), hi = Math.round(value * 0.06);
  const at = (offer) => offerCheck({ grams: 20, karat: 22, offer }, 3574);
  assert.deepEqual(at(value - 10).usual, [lo, hi]); // what shops usually take off this piece, in rials
  assert.equal(at(value - lo).verdict, 'close');
  assert.equal(at(value - hi).verdict, 'usual');
  assert.equal(at(value - hi - 1).verdict, 'low');
  assert.equal(at(value + 0.3).verdict, 'close'); // shows as the same amount, not "above"
  assert.equal(at(value + 5).verdict, 'above');
});

test('weights start at 0.1 gram and offers stop at 1,000,000 rials, as the messages say (BS7)', () => {
  assert.equal(offerCheck({ grams: 0.05, karat: 22, offer: 10 }, 3574), null);
  assert.equal(offerCheck({ grams: 10, karat: 22, offer: 99999999999 }, 3574), null);
  assert.equal(priceCheck({ grams: 0.05, karat: 22, price: 10 }, 3574), null);
});

test('the offer check gives the difference in rials and its direction (U3)', () => {
  const value = 20 * gramPrice(3574, 22);
  const at = (offer) => offerCheck({ grams: 20, karat: 22, offer }, 3574);
  assert.equal(at(value - 29.3).dir, 'below');
  assert.ok(Math.abs(at(value - 29.3).diff - 29.3) < 1e-9);
  assert.equal(at(value + 4).dir, 'above');
  assert.equal(at(value - 0.2).dir, 'same'); // under half a rial shows as no difference
});

test('a price of more than twice the gold value is marked, so the tip can ask for the numbers to be checked', () => {
  const gold = 10 * gramPrice(3650, 22);
  assert.equal(priceCheck({ grams: 10, karat: 22, price: 100000 }, 3650).far, true); // read only "A high price"
  assert.equal(priceCheck({ grams: 10, karat: 22, price: gold * 2.1 }, 3650).far, true);
  assert.equal(priceCheck({ grams: 10, karat: 22, price: gold * 1.5 }, 3650).far, false);
  assert.equal(priceCheck({ grams: 10, karat: 22, price: gold * 1.5 }, 3650).position, 'above');
});

// The examples used fixed amounts (950 and 780 rials for 20 g), which sat on the edge of a band: the selling
// example read "A fair offer" at one price and "A low offer" a moment later (browser QA, 2026-11-29).
test('the examples follow the price, so they always show the ordinary case', () => {
  for (const usd of [1200, 2500, 3650, 3668.5, 5400, 9000]) {
    const p = examplePrice(usd), o = exampleOffer(usd);
    assert.equal(priceCheck(p, usd).position, 'within', `price example at ${usd}`);
    assert.equal(offerCheck(o, usd).verdict, 'usual', `offer example at ${usd}`);
    assert.equal(p.price, Math.round(p.price));
    assert.equal(o.offer, Math.round(o.offer));
  }
  assert.deepEqual([examplePrice(3650).grams, examplePrice(3650).karat], [20, 22]);
  assert.deepEqual(examplePrice(null), { grams: 20, karat: 22, price: 950 }); // without a price, the old figures
  assert.deepEqual(exampleOffer(null), { grams: 20, karat: 22, offer: 780 });
});

test('a number with a comma before three digits is ambiguous, and says so', () => {
  assert.equal(ambiguousComma('1,200'), true);
  assert.equal(ambiguousComma('950،500'), true);
  assert.equal(ambiguousComma(' ١٬٢٠٠ '), false);
  assert.equal(ambiguousComma('12,5'), false);
  assert.equal(ambiguousComma('1,200,000'), false);
  assert.equal(ambiguousComma('abc'), false);
});

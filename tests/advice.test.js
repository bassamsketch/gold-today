import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buyAdvice, sellAdvice, examplePrice, exampleOffer } from '../app/js/calc.js';
import { gramPrice } from '../app/js/price.js';

// The owner, 2026-11-29: a label ("excellent", then "unusual") is no use at a shop counter. The checks must say
// what the gold itself costs, what the shop adds for making, the VAT, what a normal price is, and how far the
// shop's price is from it, for any numbers typed.
const USD = 3653.94; // Friday 27 Nov 2026: 45.17 rials a gram of 24 karat, 41.41 of 22 karat

test('with only a weight and a karat, the buying check already says what the gold costs and what a normal price is', () => {
  const g = buyAdvice({ grams: 38, karat: 22 }, USD);
  assert.equal(g.gold, 1573);
  // making of 3 to 6 rials a gram, then 5% VAT on gold and making together
  assert.deepEqual(g.fair, [Math.round((38 * (gramPrice(USD, 22) + 3)) * 1.05), Math.round((38 * (gramPrice(USD, 22) + 6)) * 1.05)]);
  assert.deepEqual(g.fair, [1772, 1891]);
  assert.equal(g.position, undefined);
  // a small bar or coin: 2% to 9% over the gold, plus VAT when the shop charges it
  const bar = buyAdvice({ grams: 38, karat: 24, bar: true }, USD);
  assert.equal(bar.gold, 1716);
  assert.deepEqual(bar.fair, [1751, 1964]);
  assert.equal(bar.bar, true);
  assert.equal(buyAdvice({ grams: 38, karat: 22, bar: true }, USD).bar, false); // only 24 karat can be a bar
});

test('a jewellery price is split into the gold, the making with the shop\'s profit, and the VAT inside it', () => {
  const r = buyAdvice({ grams: 38, karat: 22, price: 1855 }, USD);
  assert.equal(r.paid, 1855);
  assert.equal(r.gold, 1573);
  assert.equal(r.vat, 88); // 1855 - 1855 / 1.05
  assert.equal(r.making, 194); // what is left above the gold
  assert.equal(r.gold + r.making + r.vat, r.paid); // the rows add up to the price
  assert.equal(r.perGram, 5.1);
  assert.equal(r.position, 'within');
  assert.equal(r.gap, 1855 - 1772); // the lowest normal price is this much less
});

test('the price is placed against the normal range, with the distance in rials', () => {
  const at = (price) => buyAdvice({ grams: 38, karat: 22, price }, USD);
  assert.deepEqual([at(1700).position, at(1700).gap], ['below', 72]);
  assert.deepEqual([at(1772).position, at(1772).gap], ['within', 0]);
  assert.deepEqual([at(1891).position, at(1891).gap], ['within', 119]);
  assert.deepEqual([at(1950).position, at(1950).gap], ['above', 59]);
  assert.equal(at(3000).position, 'far'); // more than twice the normal top extra
  assert.equal(at(3000).gap, 3000 - 1891);
  assert.ok(at(3000).perGram > 12);
});

// The owner's screenshot: 38 g of 24 karat as jewellery at 1,800 rials read "An unusual price", two rials short of
// gold plus VAT. The world price and a shop's own gold rate differ a little, so "less than the gold costs" needs a
// real shortfall (1.5% of the gold), and a price near gold plus VAT is simply a low price.
test('a price near the gold plus VAT is a low price, not an error; only a real shortfall is "less than the gold"', () => {
  const r = buyAdvice({ grams: 38, karat: 24, price: 1800, bar: false }, USD);
  assert.equal(r.position, 'atcost'); // the shop adds nothing: neither an error nor "a good price" with rows that do not add up
  assert.equal(r.gold, 1716);
  assert.equal(r.vat, 86);
  assert.equal(r.making, -2);
  assert.equal(r.gap, r.fair[0] - 1800);
  assert.equal(buyAdvice({ grams: 38, karat: 24, price: 1780, bar: false }, USD).position, 'atcost'); // 1.2% short
  assert.equal(buyAdvice({ grams: 38, karat: 24, price: 1810, bar: false }, USD).position, 'below'); // 8 rials of making
  assert.equal(buyAdvice({ grams: 38, karat: 24, price: 1700, bar: false }, USD).position, 'under');
  // as a bar the same 1,800 rials is a normal price
  const bar = buyAdvice({ grams: 38, karat: 24, price: 1800, bar: true }, USD);
  assert.equal(bar.position, 'within');
  assert.equal(bar.vat, 0);
  assert.equal(bar.making, 84);
  assert.equal(bar.pct, 4.9);
  assert.equal(buyAdvice({ grams: 38, karat: 24, price: 1700, bar: true }, USD).position, 'atcost'); // 1% under the gold
  assert.equal(buyAdvice({ grams: 38, karat: 24, price: 1716, bar: true }, USD).position, 'atcost'); // exactly the gold
  assert.equal(buyAdvice({ grams: 38, karat: 24, price: 1730, bar: true }, USD).position, 'below');
  assert.equal(buyAdvice({ grams: 38, karat: 24, price: 1600, bar: true }, USD).position, 'under');
});

test('the buying verdicts rise in order for every karat and weight, and never go back', () => {
  const order = ['under', 'atcost', 'below', 'within', 'above', 'far'];
  for (const karat of [24, 22, 21, 18]) {
    for (const bar of [false, true]) {
      for (const grams of [0.1, 1, 7.5, 38, 250, 5000]) {
        const gold = grams * gramPrice(USD, karat);
        let last = 0;
        for (let f = 0.5; f <= 4; f *= 1.01) {
          const r = buyAdvice({ grams, karat, bar, price: Math.min(gold * f, 1000000) }, USD);
          const rank = order.indexOf(r.position);
          assert.ok(rank >= last, `${grams} g of ${karat} karat ${bar ? 'bar' : 'piece'} at ${f.toFixed(2)} times the gold`);
          assert.ok(r.gap >= 0, 'the distance is never negative');
          // the rows of the receipt add up to the price in every case, also when the making is negative
          assert.equal(Math.round((r.gold + r.making + r.vat) * 10) / 10, r.paid, `${grams} g of ${karat} karat at ${f.toFixed(2)}`);
          assert.equal(r.making <= 0, rank <= 1, 'a price with nothing for the shop is never called good or normal');
          last = rank;
        }
      }
    }
  }
});

test('what a shop would pay back today, and the loss, are part of the answer', () => {
  const r = buyAdvice({ grams: 38, karat: 22, price: 1855 }, USD);
  assert.equal(r.back, Math.round(38 * gramPrice(USD, 22) * 0.96));
  assert.equal(r.back, 1510);
});

test('with only a weight and a karat, the selling check says what the gold is worth and what shops usually pay', () => {
  const g = sellAdvice({ grams: 38, karat: 22 }, USD);
  assert.equal(g.value, 1573);
  assert.deepEqual(g.fair, [1573 - 94, 1573 - 31]); // shops keep 2% to 6%
  assert.deepEqual(g.cut, [2, 6]);
  const bar = sellAdvice({ grams: 38, karat: 24 }, USD);
  assert.deepEqual(bar.fair, [1691, 1708]); // shops keep about 1% of 24 karat (0.5% to 1.5%)
  assert.equal(g.verdict, undefined);
});

test('an offer is placed against what shops usually pay, with what the shop keeps and the distance in rials', () => {
  const at = (offer) => sellAdvice({ grams: 38, karat: 22, offer }, USD);
  assert.deepEqual([at(1300).verdict, at(1300).gap], ['vlow', 1479 - 1300]);
  assert.deepEqual([at(1450).verdict, at(1450).gap, at(1450).keeps], ['low', 29, 123]);
  assert.deepEqual([at(1479).verdict, at(1479).gap], ['usual', 1542 - 1479]);
  assert.deepEqual([at(1542).verdict, at(1542).gap], ['usual', 0]);
  assert.deepEqual([at(1560).verdict, at(1560).gap, at(1560).keeps], ['good', 18, 13]);
  assert.equal(at(1590).verdict, 'good'); // 1% over the gold: the price may just have moved
  assert.equal(at(1590).keeps, -17);
  // far over the gold's value: no shop pays it, so a number is wrong or it is a price for buying
  assert.equal(at(1700).verdict, 'over');
  assert.equal(at(3000).verdict, 'over');
  assert.equal(Math.round(at(1450).pct * 10) / 10, 7.8);
});

test('the selling verdicts rise in order and stop at "more than the gold is worth"', () => {
  const order = ['vlow', 'low', 'usual', 'good', 'over'];
  for (const karat of [24, 22, 21, 18]) {
    for (const grams of [0.1, 1, 7.5, 38, 250, 5000]) {
      const value = grams * gramPrice(USD, karat);
      let last = 0;
      for (let f = 0.3; f <= 4; f *= 1.01) {
        const r = sellAdvice({ grams, karat, offer: Math.min(value * f, 1000000) }, USD);
        const rank = order.indexOf(r.verdict);
        assert.ok(rank >= last, `${grams} g of ${karat} karat at ${f.toFixed(2)} times the value`);
        assert.ok(r.gap >= 0);
        last = rank;
      }
      assert.equal(order[last], 'over');
    }
  }
});

test('impossible input gives no answer, and small pieces are said to a tenth of a rial', () => {
  assert.equal(buyAdvice({ grams: 0, karat: 22 }, USD), null);
  assert.equal(buyAdvice({ grams: 10, karat: 23 }, USD), null);
  assert.equal(buyAdvice({ grams: 10, karat: 22 }, null), null);
  assert.equal(buyAdvice({ grams: 10, karat: 22, price: 0 }, USD), null);
  assert.equal(buyAdvice({ grams: 10, karat: 22, price: 2e6 }, USD), null);
  assert.equal(sellAdvice({ grams: 10, karat: 22, offer: -5 }, USD), null);
  assert.equal(sellAdvice({ grams: 5001, karat: 22 }, USD), null);
  const small = buyAdvice({ grams: 0.5, karat: 22, price: 24 }, USD);
  assert.equal(small.dp, 1);
  assert.equal(small.gold, 20.7);
  assert.equal(Math.round((small.gold + small.making + small.vat) * 10) / 10, small.paid);
});

test('the examples sit inside the normal range of the new checks', () => {
  for (const usd of [1200, 2500, 3650, USD, 5400, 9000]) {
    assert.equal(buyAdvice(examplePrice(usd), usd).position, 'within', `buying example at ${usd}`);
    assert.equal(sellAdvice(exampleOffer(usd), usd).verdict, 'usual', `selling example at ${usd}`);
  }
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buyAdvice, sellAdvice, examplePrice, exampleOffer } from '../app/js/calc.js';
import { gramPrice } from '../app/js/price.js';

// The owner, 2026-11-29: a label ("excellent", then "unusual") is no use at a shop counter. The checks must say
// what the gold itself costs, what the shop adds for making, the VAT, what a normal price is, and how far the
// shop's price is from it, for any numbers typed.
//
// The normal ranges come from what Oman's jewellers and price guides published in November 2026
// (docs/research-oman-prices-2026-11-29.md): shops post their own gram rate above the world price (Joyalukkas and
// Gulf News, 29 Nov: 43.85 for 22 karat against 41.41), making charges of 4 to 10 rials a gram, bars with no VAT
// and a premium that falls with size, and buy-back cuts that differ by karat.
const USD = 3653.94; // Friday 27 Nov 2026: 45.17 rials a gram of 24 karat, 41.41 of 22 karat

test('with only a weight and a karat, the buying check already says what the gold costs and what a normal price is', () => {
  const g = buyAdvice({ grams: 38, karat: 22 }, USD);
  assert.equal(g.gold, 1573);
  // over the world price a shop adds 4 to 10 rials a gram (its own gram rate and the making), then 5% VAT on all of it
  assert.deepEqual(g.fair, [Math.round((38 * (gramPrice(USD, 22) + 4)) * 1.05), Math.round((38 * (gramPrice(USD, 22) + 10)) * 1.05)]);
  assert.deepEqual(g.fair, [1812, 2051]);
  assert.deepEqual(g.typical, [4, 10]);
  assert.equal(g.position, undefined);
  assert.equal(buyAdvice({ grams: 38, karat: 22, bar: true }, USD).bar, false); // only 24 karat can be a bar
});

// The rates Joyalukkas Oman and Gulf News posted on 29 Nov 2026, with a making charge of 2 to 7 rials a gram and
// 5% VAT on the whole price. The earlier range (3 to 6 rials over the world price) called a making charge of 4
// "high", and a first correction (4 to 8) still did so from 6 (independent review).
test('a piece at the gram rate Oman shops really post, with an ordinary making charge, is a normal price', () => {
  for (const making of [2, 3, 4, 5, 6, 7]) {
    const quote = (43.85 + making) * 38 * 1.05;
    assert.equal(buyAdvice({ grams: 38, karat: 22, price: quote }, USD).position, 'within', `22 karat, making ${making}`);
  }
  // 18 karat was posted at 34.85 against 33.88 from the world price
  assert.equal(buyAdvice({ grams: 20, karat: 18, price: (34.85 + 5) * 20 * 1.05 }, USD).position, 'within');
  assert.equal(buyAdvice({ grams: 20, karat: 21, price: (40.10 + 5) * 20 * 1.05 }, USD).position, 'within');
  // a making charge of 12 rials a gram is above the range
  assert.equal(buyAdvice({ grams: 38, karat: 22, price: (43.85 + 12) * 38 * 1.05 }, USD).position, 'above');
});

test('a bar or coin carries no VAT, and its normal premium falls with its size', () => {
  const at = (grams) => buyAdvice({ grams, karat: 24, bar: true }, USD);
  assert.deepEqual(at(1).band, [6, 14]);
  assert.deepEqual(at(1).fair, [47.9, 51.5]);
  assert.deepEqual(at(10).band, [4, 9]);
  assert.deepEqual(at(10).fair, [470, 492]);
  assert.deepEqual(at(38).band, [3, 6]);
  assert.deepEqual(at(38).fair, [1768, 1819]);
  assert.deepEqual(at(250).band, [2, 4]);
  assert.deepEqual(at(250).fair, [11518, 11744]);
  assert.equal(at(38).gold, 1716);
  assert.equal(at(38).bar, true);
  // the 24 karat rate Joyalukkas posted (46.75, 3.5% over the world price) is a normal price for a 38 gram bar
  const r = buyAdvice({ grams: 38, karat: 24, bar: true, price: 46.75 * 38 }, USD);
  assert.equal(r.position, 'within');
  assert.equal(r.vat, 0);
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
  assert.equal(r.gap, 1855 - 1812); // the lowest normal price is this much less
  assert.equal(r.upper, false); // in the lower half of the normal range
  assert.equal(buyAdvice({ grams: 38, karat: 22, price: 2000 }, USD).upper, true);
});

test('the price is placed against the normal range, with the distance in rials', () => {
  const at = (price) => buyAdvice({ grams: 38, karat: 22, price }, USD);
  assert.deepEqual([at(1700).position, at(1700).gap], ['below', 112]);
  assert.deepEqual([at(1812).position, at(1812).gap], ['within', 0]);
  assert.deepEqual([at(2051).position, at(2051).gap], ['within', 239]);
  assert.deepEqual([at(2100).position, at(2100).gap], ['above', 49]);
  assert.equal(at(2500).position, 'above');
  assert.equal(at(3000).position, 'far'); // more than twice the normal top extra
  assert.equal(at(3000).gap, 3000 - 2051);
  assert.ok(at(3000).perGram > 16);
});

// The owner's screenshot: 38 g of 24 karat as jewellery at 1,800 rials read "An unusual price", two rials short of
// gold plus VAT. The world price and a shop's own gold rate differ a little, so "less than the gold costs" needs a
// real shortfall (1.5% of the gold), and a price at the gold's cost says so, with rows that add up.
test('a price at the gold plus VAT says the shop adds nothing; only a real shortfall is "less than the gold"', () => {
  const r = buyAdvice({ grams: 38, karat: 24, price: 1800, bar: false }, USD);
  assert.equal(r.position, 'atcost');
  assert.equal(r.gold, 1716);
  assert.equal(r.vat, 86);
  assert.equal(r.making, -2);
  assert.deepEqual(r.fair, [1962, 2201]);
  assert.equal(r.gap, 162);
  assert.equal(buyAdvice({ grams: 38, karat: 24, price: 1780, bar: false }, USD).position, 'atcost'); // 1.2% short
  assert.equal(buyAdvice({ grams: 38, karat: 24, price: 1810, bar: false }, USD).position, 'below'); // 8 rials of making
  assert.equal(buyAdvice({ grams: 38, karat: 24, price: 1700, bar: false }, USD).position, 'under');
  // as a bar the same 1,800 rials is a normal price
  const bar = buyAdvice({ grams: 38, karat: 24, price: 1800, bar: true }, USD);
  assert.equal(bar.position, 'within');
  assert.equal(bar.vat, 0);
  assert.equal(bar.making, 84);
  assert.equal(bar.pct, 4.9);
  assert.equal(bar.gap, 32);
  assert.equal(buyAdvice({ grams: 38, karat: 24, price: 1700, bar: true }, USD).position, 'atcost'); // 1% under the gold
  assert.equal(buyAdvice({ grams: 38, karat: 24, price: 1716, bar: true }, USD).position, 'atcost'); // exactly the gold
  assert.equal(buyAdvice({ grams: 38, karat: 24, price: 1730, bar: true }, USD).position, 'below');
  assert.equal(buyAdvice({ grams: 38, karat: 24, price: 1600, bar: true }, USD).position, 'under');
});

test('the buying verdicts rise in order for every karat and weight, and the rows always add up', () => {
  const order = ['under', 'atcost', 'below', 'within', 'above', 'far'];
  for (const karat of [24, 22, 21, 18]) {
    for (const bar of [false, true]) {
      for (const grams of [0.1, 1, 4.9, 5, 7.5, 20, 38, 100, 250, 5000]) {
        const gold = grams * gramPrice(USD, karat);
        let last = 0;
        for (let f = 0.5; f <= 4; f *= 1.01) {
          const r = buyAdvice({ grams, karat, bar, price: Math.min(gold * f, 1000000) }, USD);
          const rank = order.indexOf(r.position);
          const where = `${grams} g of ${karat} karat ${bar ? 'bar' : 'piece'} at ${f.toFixed(2)} times the gold`;
          assert.ok(rank >= last, where);
          assert.ok(r.gap >= 0, 'the distance is never negative');
          assert.equal(Math.round((r.gold + r.making + r.vat) * 10) / 10, r.paid, where);
          assert.equal(r.making <= 0, rank <= 1, 'a price with nothing for the shop is never called good or normal');
          assert.ok(r.fair[0] <= r.fair[1]);
          last = rank;
        }
      }
    }
  }
});

test('what a shop would pay back today is part of the answer, by karat', () => {
  assert.equal(buyAdvice({ grams: 38, karat: 22, price: 1855 }, USD).back, 1510); // 4% under the gold, the middle for jewellery
  assert.equal(buyAdvice({ grams: 38, karat: 24, bar: true, price: 1800 }, USD).back, 1682); // 2% for a bar
});

test('with only a weight and a karat, the selling check says what the gold is worth and what shops usually pay', () => {
  const g = sellAdvice({ grams: 38, karat: 22 }, USD);
  assert.equal(g.value, 1573);
  assert.deepEqual(g.fair, [1479, 1542]); // shops keep 2% to 6% of 22 and 21 karat
  assert.deepEqual(g.cut, [2, 6]);
  assert.deepEqual(sellAdvice({ grams: 38, karat: 21 }, USD).cut, [2, 6]);
  const bar = sellAdvice({ grams: 38, karat: 24 }, USD);
  assert.deepEqual(bar.fair, [1665, 1699]); // 1% to 3% of 24 karat
  assert.deepEqual(bar.cut, [1, 3]);
  const k18 = sellAdvice({ grams: 38, karat: 18 }, USD);
  assert.equal(k18.value, 1287);
  assert.deepEqual(k18.fair, [1171, 1249]); // 3% to 9% of 18 karat
  assert.deepEqual(k18.cut, [3, 9]);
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

test('the examples sit inside the normal range of the checks at any gold price', () => {
  for (const usd of [1200, 2500, 3650, USD, 5400, 9000]) {
    assert.equal(buyAdvice(examplePrice(usd), usd).position, 'within', `buying example at ${usd}`);
    assert.equal(sellAdvice(exampleOffer(usd), usd).verdict, 'usual', `selling example at ${usd}`);
    assert.equal(examplePrice(usd).price, Math.round(examplePrice(usd).price));
  }
  assert.deepEqual([examplePrice(3650).grams, examplePrice(3650).karat], [20, 22]);
  assert.deepEqual(examplePrice(null), { grams: 20, karat: 22, price: 950 }); // without a price, fixed figures
  assert.deepEqual(exampleOffer(null), { grams: 20, karat: 22, offer: 780 });
});

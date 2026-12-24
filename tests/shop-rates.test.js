import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseShopRates, shopRatesFile } from '../scripts/update-shop-rates.mjs';
import { shopFor } from '../app/js/shoprates.js';
import { buyAdvice } from '../app/js/calc.js';
import { gramPrice } from '../app/js/price.js';

// Oman's shops post their own gram rate, above the world price. Gulf News publishes it each day for four karats
// (the same figures as Joyalukkas Oman's own page on 29 Nov 2026). A daily job reads it, so the app's normal
// price range follows what shops really post (owner, 2026-11-29: "Yes, add it").
const page = (date, rows) => `<h3>Oman Gold Rates (OMR/g)</h3><div class="Xjj85"><span>${date}</span><span class="EVnJS">LIVE</span></div>
<table class="_2-CfH"><thead><tr><th>Type</th><th>Morning</th><th>Afternoon</th><th>Evening</th><th>Yesterday</th></tr></thead><tbody>${
  rows.map(([k, ...cells]) => `<tr><td>${k} Carat</td>${cells.map((c) => `<td><span>${c}</span></td>`).join('')}</tr>`).join('')}</tbody></table>
<h3>Oman Historical Gold Rate Chart (OMR/g)</h3><span>${date}</span><span class="yiLI1">43.85</span>`;
const today = [[24, '46.75', '46.75', '46.75', '46.60'], [22, '43.85', '43.85', '43.85', '43.70'], [21, '40.10', '40.10', '40.10', '39.95'], [18, '34.85', '34.85', '34.85', '34.70']];
const USD = 3653.94;

test('the posted rates of the day are read for all four karats, with their date', () => {
  assert.deepEqual(parseShopRates(page('29th Nov 2026', today)), { asOf: '2026-11-29', slot: 'evening', perGram: { 24: 46.75, 22: 43.85, 21: 40.1, 18: 34.85 } });
  assert.equal(parseShopRates(page('1st Dec 2026', today)).asOf, '2026-12-01');
  assert.equal(parseShopRates(page('3rd Jan 2027', today)).asOf, '2027-01-03');
});

test('the latest rate of the day is taken, and yesterday\'s when today has none yet', () => {
  const rows = (cells) => today.map(([k, ...c]) => [k, ...cells(c)]);
  // the evening rate is not posted yet: the afternoon one stands
  const noon = parseShopRates(page('29th Nov 2026', rows(([m, , , y]) => [m, (Number(m) + 0.15).toFixed(2), '-', y])));
  assert.equal(noon.perGram[22], 44);
  assert.equal(noon.perGram[24], 46.9);
  assert.equal(noon.asOf, '2026-11-29');
  assert.equal(noon.slot, 'afternoon');
  // early morning, nothing posted yet today: yesterday's rate, dated yesterday
  const early = parseShopRates(page('30th Nov 2026', rows(([, , , y]) => ['-', '-', '', y])));
  assert.deepEqual(early, { asOf: '2026-11-29', slot: null, perGram: { 24: 46.6, 22: 43.7, 21: 39.95, 18: 34.7 } });
  // the first day of a month falls back to the last day of the month before
  assert.equal(parseShopRates(page('1st Dec 2026', rows(([, , , y]) => ['-', '-', '-', y]))).asOf, '2026-11-30');
});

test('a page that cannot be read gives nothing, never a guess', () => {
  assert.equal(parseShopRates(''), null);
  assert.equal(parseShopRates('<html>Sign in to Wi-Fi</html>'), null);
  assert.equal(parseShopRates(page('29th Nov 2026', today.slice(0, 3))), null); // a karat is missing
  assert.equal(parseShopRates(page('soon', today)), null);
  assert.equal(parseShopRates(page('29th Nov 2026', today.map(([k]) => [k, '-', '-', '-', '-']))), null);
  // rates must fall with the karat
  assert.equal(parseShopRates(page('29th Nov 2026', [[24, '40.00', '40.00', '40.00', '40.00'], ...today.slice(1)])), null);
});

test('the file keeps the posted rates and how far each sits above the world price', () => {
  const now = Date.parse('2026-11-29T15:00:00Z');
  const f = shopRatesFile(parseShopRates(page('29th Nov 2026', today)), USD, null, now);
  assert.equal(f.asOf, '2026-11-29');
  assert.equal(f.source, 'Gulf News');
  assert.equal(f.slot, 'evening');
  assert.ok(f.url.startsWith('https://gulfnews.com/'));
  assert.deepEqual(f.perGram, { 24: 46.75, 22: 43.85, 21: 40.1, 18: 34.85 });
  // 43.85 against 41.41 from the world price: 5.9% above; 21 karat 1.5%
  assert.deepEqual(f.ratio, { 24: 1.035, 22: 1.059, 21: 1.0146, 18: 1.0287 });
  assert.equal(f.usd, USD);
});

test('a rate that cannot be a shop rate, or an old page, leaves the file as it was', () => {
  const now = Date.parse('2026-11-29T15:00:00Z');
  const parsed = parseShopRates(page('29th Nov 2026', today));
  assert.equal(shopRatesFile({ ...parsed, perGram: { ...parsed.perGram, 22: 438.5 } }, USD, null, now), null); // ten times too much
  assert.equal(shopRatesFile({ ...parsed, perGram: { ...parsed.perGram, 22: 40.5 } }, USD, null, now), null); // under the world price
  assert.equal(shopRatesFile({ ...parsed, asOf: '2026-11-20' }, USD, null, now), null); // nine days old
  assert.equal(shopRatesFile({ ...parsed, asOf: '2026-12-05' }, USD, null, now), null); // a date that has not come
  assert.equal(shopRatesFile(parsed, null, null, now), null); // no world price to compare with
  assert.equal(shopRatesFile(null, USD, null, now), null);
});

// A shop sets its board a few times a day and the world price moves between, so one day's gap is noisy. The
// shop's margin itself changes slowly: each day's figure is averaged with the one kept before.
test('the gap above the world price is smoothed from day to day', () => {
  const now = Date.parse('2026-11-30T15:00:00Z');
  const before = { asOf: '2026-11-29', ratio: { 24: 1.035, 22: 1.059, 21: 1.0146, 18: 1.0287 } };
  const parsed = { asOf: '2026-11-30', perGram: { 24: 46.75, 22: 44.26, 21: 40.1, 18: 34.85 } }; // 22 karat: 6.9% above
  const f = shopRatesFile(parsed, USD, before, now);
  assert.equal(f.ratio[22], 1.064); // half way between 1.059 and 1.0689
  assert.equal(f.ratio[24], 1.035);
  // a figure kept from long ago is not mixed in
  assert.equal(shopRatesFile(parsed, USD, { ...before, asOf: '2026-10-01' }, now).ratio[22], 1.0689);
});

test('the app uses the posted rates only while they are recent and believable', () => {
  const now = Date.parse('2026-11-30T08:00:00Z');
  const file = { asOf: '2026-11-29', source: 'Gulf News', url: 'https://gulfnews.com/gold-forex/oman-gold-prices', usd: USD, perGram: { 24: 46.75, 22: 43.85, 21: 40.1, 18: 34.85 }, ratio: { 24: 1.035, 22: 1.059, 21: 1.0146, 18: 1.0287 } };
  assert.deepEqual(shopFor(file, 22, now), { ratio: 1.059, posted: 43.85, asOf: '2026-11-29', slot: null, source: 'Gulf News' });
  assert.equal(shopFor({ ...file, slot: 'morning' }, 22, now).slot, 'morning');
  assert.equal(shopFor({ ...file, slot: 'midnight' }, 22, now).slot, null); // a word the page cannot say
  assert.equal(shopFor(file, 21, now).ratio, 1.0146);
  assert.equal(shopFor(file, 22, Date.parse('2026-12-08T08:00:00Z')), null); // nine days old: the fixed range stands in
  assert.equal(shopFor({ ...file, asOf: '2026-12-25' }, 22, now), null); // dated ahead
  assert.equal(shopFor({ ...file, ratio: { ...file.ratio, 22: 1.4 } }, 22, now), null);
  assert.equal(shopFor({ ...file, ratio: { ...file.ratio, 22: 0.9 } }, 22, now), null);
  assert.equal(shopFor({ ...file, perGram: {} }, 22, now), null);
  assert.equal(shopFor(null, 22, now), null);
  assert.equal(shopFor('<html>', 22, now), null);
});

test('with the posted rate, the normal price is that rate plus a making charge of 2 to 8 rials a gram, plus VAT', () => {
  const shop = { ratio: 1.059, posted: 43.85, asOf: '2026-11-29', source: 'Gulf News' };
  const g = buyAdvice({ grams: 38, karat: 22, shop }, USD);
  const posted = gramPrice(USD, 22) * 1.059;
  assert.deepEqual(g.fair, [Math.round(38 * (posted + 2) * 1.05), Math.round(38 * (posted + 8) * 1.05)]);
  assert.deepEqual(g.fair, [1829, 2069]);
  assert.deepEqual(g.makingRange, [2, 8]);
  // a quote at the posted rate with a making charge of 5: normal, and the making works out to 5.0 a gram
  const r = buyAdvice({ grams: 38, karat: 22, shop, price: (43.85 + 5) * 38 * 1.05 }, USD);
  assert.equal(r.position, 'within');
  assert.equal(r.perGram, 7.4); // over the world price
  // the shop's own receipt: 38 g at the posted 43.85, then the making charge, 5 rials a gram
  assert.deepEqual(r.atShop, { gold: 1666, making: 190, perGram: 5 });
  // the page names the posted rate, so the sum uses it and not today's estimate of the shops' board
  const moved = buyAdvice({ grams: 38, karat: 22, shop: { ...shop, posted: 44.85 }, price: (43.85 + 5) * 38 * 1.05 }, USD);
  assert.equal(moved.atShop.perGram, 4);
  // a price under the posted rate leaves a minus amount, and the parts still add up to the price
  for (const price of [1700, 1749.5, 1949, 2400, 9000]) {
    for (const grams of [38, 1.7]) {
      const q = buyAdvice({ grams, karat: 22, shop, price }, USD);
      const cents = (x) => Math.round(x * 10);
      assert.equal(cents(q.atShop.gold) + cents(q.atShop.making) + cents(q.vat), cents(q.paid), `${grams} g at ${price}`);
      assert.equal(cents(q.gold) + cents(q.making) + cents(q.vat), cents(q.paid), `${grams} g at ${price}, world price`);
    }
  }
  assert.ok(buyAdvice({ grams: 38, karat: 22, shop, price: 1700 }, USD).atShop.making < 0);
  // 21 karat sits only 1.5% above the world price, so the same making charges give a lower normal range
  const k21 = { ratio: 1.0146, posted: 40.1, asOf: '2026-11-29', source: 'Gulf News' };
  for (const making of [2, 3, 5, 8]) {
    assert.equal(buyAdvice({ grams: 20, karat: 21, shop: k21, price: (40.10 + making) * 20 * 1.05 }, USD).position, 'within', `21 karat, making ${making}`);
  }
  assert.equal(buyAdvice({ grams: 20, karat: 21, shop: k21, price: (40.10 + 10) * 20 * 1.05 }, USD).position, 'above');
  // without posted rates the fixed range stands in: 4 to 10 rials a gram over the world price
  assert.deepEqual(buyAdvice({ grams: 38, karat: 22 }, USD).fair, [1812, 2051]);
  assert.equal(buyAdvice({ grams: 38, karat: 22, price: 1949 }, USD).atShop, null);
  // a bar's range does not use the jewellery rate, and its receipt stays at the world price
  assert.equal(buyAdvice({ grams: 38, karat: 24, bar: true, price: 1800, shop: { ratio: 1.035, posted: 46.75, asOf: '2026-11-29', source: 'Gulf News' } }, USD).atShop, null);
  assert.deepEqual(buyAdvice({ grams: 38, karat: 24, bar: true, shop: { ratio: 1.035, posted: 46.75, asOf: '2026-11-29', source: 'Gulf News' } }, USD).fair, [1768, 1819]);
});

test('the data file in the app is a believable set of posted rates', () => {
  const file = JSON.parse(readFileSync(new URL('../app/data/shoprates.json', import.meta.url), 'utf8'));
  assert.match(file.asOf, /^\d{4}-\d{2}-\d{2}$/);
  for (const k of [24, 22, 21, 18]) {
    assert.ok(file.perGram[k] > 10 && file.perGram[k] < 500, `posted rate for ${k}`);
    assert.ok(file.ratio[k] >= 0.99 && file.ratio[k] <= 1.12, `gap for ${k}`);
  }
  assert.ok(file.perGram[24] > file.perGram[22] && file.perGram[22] > file.perGram[21] && file.perGram[21] > file.perGram[18]);
  assert.ok(typeof file.source === 'string' && file.url.startsWith('https://'));
});

// From the independent review of the job (2026-11-29).
test('a cell that is not a plain number is not read, and all karats take the same board time', () => {
  // "46,75" was read as 46 by a lenient number reader and passed every check
  const commas = today.map(([k, ...c]) => [k, ...c.map((x) => x.replace('.', ','))]);
  assert.equal(parseShopRates(page('29th Nov 2026', commas)), null);
  assert.equal(parseShopRates(page('29th Nov 2026', today.map(([k, ...c]) => [k, ...c.map((x) => `OMR ${x}`)]))), null);
  // the evening rate is posted for three karats only: every karat takes the afternoon rate, not a mix
  const partial = today.map(([k, m, , , y]) => [k, m, (Number(m) + 0.2).toFixed(2), k === 22 ? '-' : (Number(m) + 0.5).toFixed(2), y]);
  assert.deepEqual(parseShopRates(page('29th Nov 2026', partial)).perGram, { 24: 46.95, 22: 44.05, 21: 40.3, 18: 35.05 });
});

test('a kept figure that is out of bounds, or dated after the new one, is not mixed into the smoothing', () => {
  const now = Date.parse('2026-11-30T15:00:00Z');
  const parsed = { asOf: '2026-11-30', perGram: { 24: 46.75, 22: 43.85, 21: 40.1, 18: 34.85 } };
  const raw = { 24: 1.035, 22: 1.059, 21: 1.0146, 18: 1.0287 };
  assert.deepEqual(shopRatesFile(parsed, USD, { asOf: '2026-11-29', ratio: { 24: 5, 22: 0, 21: -3, 18: 1.5 } }, now).ratio, raw);
  assert.deepEqual(shopRatesFile(parsed, USD, { asOf: '2026-12-10', ratio: { 24: 1.1, 22: 1.1, 21: 1.1, 18: 1.1 } }, now).ratio, raw);
  assert.deepEqual(shopRatesFile(parsed, USD, { asOf: '2026-11-29', ratio: { 22: 'x' } }, now).ratio, raw);
});

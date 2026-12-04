// The profit calculator (owner, 2026-12-04): gold bought today and sold later at a price the reader chooses.
// It answers with money, as the shopping helper does: what the gold would be worth then, what a shop would pay for
// it, and that against the price paid today. A piece of jewellery starts behind, because the making charge, the
// VAT and the shop's cut on the way out do not come back: `coverGram` is the price of a gram that ends the loss.
// Pure sums over the app's own ranges (config.js). Nothing here forecasts: the price later is the reader's.
import { gramPrice } from './price.js';
import { cutOf } from './gold.js';
import { buyAdvice } from './calc.js';
import { KARATS, DEDUCTION, MAX_PRICE } from './config.js';

const okGrams = (g) => Number.isFinite(g) && g >= 0.1 && g <= 5000;
const okPaid = (v) => Number.isFinite(v) && v >= 1 && v <= MAX_PRICE; // from 1 rial: less shows as nothing paid
const priced = (usd) => Number.isFinite(usd) && usd > 0;
const roundTo = (x, dp) => Math.round(x * 10 ** dp) / 10 ** dp + 0; // + 0 turns -0 into 0
// whole rials, and a tenth of a rial for a piece whose gold is worth under 100 rials (as calc.js)
const dpOf = (gold) => (gold < 100 ? 1 : 0);
// what a shop keeps when it buys: of a bar or coin as 24 karat, of 24 karat jewellery as jewellery (as calc.js)
const cutFor = (karat, bar) => (bar || karat !== 24 ? cutOf(karat) : DEDUCTION);
const usable = (p) => p && okGrams(p.grams) && KARATS.includes(p.karat);

/**
 * What a purchase would bring if it were sold when gold costs `usdThen` dollars an ounce:
 * `value` the gold itself then, `pay` the lowest and highest a shop would usually pay for it (the gold less the
 * shop's cut for the karat), `payMid` the middle of the two, `cut` the share of the gold a shop keeps at that
 * middle (0.04 is 4%), `profit` that middle less the price paid (negative
 * for a loss), `pct` the profit as a share of the price paid, and `change` the move of the gold price from today.
 * Amounts are rounded as the page shows them, and the profit is the difference of the two shown figures.
 * `bar` marks a 24 karat bar or coin. Null for impossible input.
 */
export function planOutcome(plan, usdNow, usdThen) {
  if (!usable(plan) || !okPaid(plan.paid) || !priced(usdNow) || !priced(usdThen)) return null;
  const { grams, karat } = plan, bar = karat === 24 && plan.bar === true;
  const dp = dpOf(grams * gramPrice(usdNow, karat)), r = (x) => roundTo(x, dp);
  const raw = grams * gramPrice(usdThen, karat), cut = cutFor(karat, bar);
  const paid = r(plan.paid), payMid = r(raw * (1 - (cut.low + cut.high) / 2));
  const profit = r(payMid - paid);
  return { dp, paid, cut: roundTo((cut.low + cut.high) / 2, 4), value: r(raw), pay: [r(raw * (1 - cut.high)), r(raw * (1 - cut.low))], payMid, profit, pct: profit / paid, change: usdThen / usdNow - 1 };
}

/**
 * The gold price at which the purchase sells for what it cost: `usd` dollars an ounce, and `rise`, how far that
 * is above today's price (0.26 is 26%; negative when the price paid is already under what a shop pays today).
 * The shop's cut is taken at its middle. Null for impossible input.
 */
export function breakEven(plan, usdNow) {
  if (!usable(plan) || !okPaid(plan.paid) || !priced(usdNow)) return null;
  const bar = plan.karat === 24 && plan.bar === true, cut = cutFor(plan.karat, bar);
  const back = plan.grams * gramPrice(usdNow, plan.karat) * (1 - (cut.low + cut.high) / 2); // what a shop pays today
  const rise = plan.paid / back - 1;
  return { usd: usdNow * (1 + rise), rise };
}

/** The middle of the normal shop price for a weight and a karat (calc.js, buyAdvice), when no price is typed. */
export function normalPrice({ grams, karat, bar = false, shop = null }, usdNow) {
  const guide = buyAdvice({ grams, karat, bar, shop }, usdNow);
  return guide ? roundTo((guide.fair[0] + guide.fair[1]) / 2, guide.dp) : null;
}

/**
 * How far a guessed price of a gram is from today's, in whole percent as the page says it: 46 is 46% above, -5 is
 * 5% below, and 0 is a guess within half a percent of today's price. Null for impossible input.
 */
export function guessMove(guess, today) {
  if (!(guess > 0) || !(today > 0)) return null;
  return Math.round((guess / today - 1) * 100) + 0; // + 0 turns -0 into 0
}

/**
 * The price of a gram that gets the money back, as the page says it: the lowest price, to a tenth of a rial, at
 * which the answer for the purchase is no longer a loss. It is found on the answer itself, so a reader who tries
 * the price said never sees a loss there, and sees one a tenth of a rial lower. Null for impossible input.
 */
export function coverGram(plan, usdNow) {
  const be = breakEven(plan, usdNow);
  if (!be) return null;
  const unit = gramPrice(1, plan.karat); // rials a gram for each dollar an ounce
  const lossAt = (tenths) => !(planOutcome(plan, usdNow, tenths / 10 / unit)?.profit >= 0);
  // the first tenth at or over the exact price is never a loss; shown amounts are rounded, so a few tenths under
  // it can show the same, and the lowest of them is the one to say
  let tenths = Math.max(1, Math.ceil(be.usd * unit * 10 - 1e-9));
  while (lossAt(tenths)) tenths++; // only a rounding hair away
  while (tenths > 1 && !lossAt(tenths - 1)) tenths--;
  return tenths / 10;
}

// The profit calculator (owner, 2026-12-04): gold bought today and sold later at a price the reader chooses.
// It answers with money, as the shopping helper does: what the gold would be worth then, what a shop would pay for
// it, and that against the price paid today. A piece of jewellery starts behind, because the making charge, the
// VAT and the shop's cut on the way out do not come back: `breakEven` says how far gold must rise first.
// Pure sums over the app's own ranges (config.js). Nothing here forecasts: the price later is the reader's.
import { gramPrice } from './price.js';
import { cutOf } from './gold.js';
import { buyAdvice } from './calc.js';
import { KARATS, DEDUCTION, BAR_PREMIUMS, MAX_PRICE } from './config.js';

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
 * shop's cut for the karat), `payMid` the middle of the two, `profit` that middle less the price paid (negative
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
  return { dp, paid, value: r(raw), pay: [r(raw * (1 - cut.high)), r(raw * (1 - cut.low))], payMid, profit, pct: profit / paid, change: usdThen / usdNow - 1 };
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

/**
 * How often gold rose by `rise` or more (0.26 is 26%) over `years` years, counting from every month since 1971:
 * the share of those periods, the same in tenths (`tens`: "10 in 10" only when it happened every time and
 * "0 in 10" only when it never did), and how many periods were counted. Null when the data does not cover it.
 */
export function riseOdds(monthly, years, rise) {
  const m = (monthly || []).filter((x) => x.d >= '1971-01'), span = Math.round(years * 12);
  if (!Number.isFinite(rise) || !(span > 0) || m.length <= span) return null;
  let hit = 0;
  const periods = m.length - span;
  for (let i = 0; i < periods; i++) if (m[i + span].c / m[i].c - 1 >= rise - 1e-9) hit++;
  const share = hit / periods;
  const tens = Math.min(Math.max(Math.round(share * 10), share > 0 ? 1 : 0), share < 1 ? 9 : 10);
  return { share, tens, periods };
}

/** The rate a year that turns `paid` into `pay` over `years` years: 0.045 is 4.5% a year. Null for impossible input. */
export function yearlyRate(paid, pay, years) {
  if (!(paid > 0) || !(pay > 0) || !(years > 0)) return null;
  return (pay / paid) ** (1 / years) - 1;
}

/**
 * The 24 karat bar that `money` rials buys today at a normal premium: its `grams`, and the `premium` over its
 * gold (the middle of the range for a bar of that size; small bars cost more a gram). Null without a price.
 */
export function sameMoneyBar(money, usdNow) {
  if (!okPaid(money) || !priced(usdNow)) return null;
  const rate = gramPrice(usdNow, 24);
  // larger bars cost less over their gold, so the first size the money does not outgrow is the one it buys; just
  // under a size's lower limit the larger size's premium stands, a fair estimate
  let last = null;
  for (const [under, lo, hi] of BAR_PREMIUMS) {
    const premium = (lo + hi) / 2, grams = money / (rate * (1 + premium));
    last = { grams, premium };
    if (grams < under) return last;
  }
  return last;
}

/** The middle of the normal shop price for a weight and a karat (calc.js, buyAdvice), when no price is typed. */
export function normalPrice({ grams, karat, bar = false, shop = null }, usdNow) {
  const guide = buyAdvice({ grams, karat, bar, shop }, usdNow);
  return guide ? roundTo((guide.fair[0] + guide.fair[1]) / 2, guide.dp) : null;
}

const tensOf = (share) => Math.min(Math.max(Math.round(share * 10), share > 0 ? 1 : 0), share < 1 ? 9 : 10);

/**
 * How often gold made a move like `change` (0.33 is a rise of 33%, -0.2 a fall of 20%) over `years` years, said the
 * way the page says it: `kind` 'rise' counts the periods that rose that much or more, 'fall' those that fell that
 * much or more, and 'hold', for a change that shows as 0%, those that ended at the same price or higher.
 * `share` and `tens` as riseOdds. Null when the data does not cover the period.
 */
export function moveOdds(monthly, years, change) {
  const up = riseOdds(monthly, years, change);
  if (!up) return null;
  const pct = Math.round(change * 100);
  if (pct === 0) { const hold = riseOdds(monthly, years, 0); return { kind: 'hold', share: hold.share, tens: hold.tens }; }
  if (pct > 0) return { kind: 'rise', share: up.share, tens: up.tens };
  // a fall of that much or more: the periods that ended at or under it
  const m = monthly.filter((x) => x.d >= '1971-01'), span = Math.round(years * 12);
  let hit = 0;
  for (let i = 0; i + span < m.length; i++) if (m[i + span].c / m[i].c - 1 <= change + 1e-9) hit++;
  const share = hit / (m.length - span);
  return { kind: 'fall', share, tens: tensOf(share) };
}

/** The change a steady `rate` a year makes over `years` years: 10% a year for 3 years is 0.331. Null for impossible input. */
export function growth(rate, years) {
  if (!Number.isFinite(rate) || rate <= -1 || !(years > 0)) return null;
  return (1 + rate) ** years - 1;
}

/** The steady rate a year that makes `change` over `years` years. Null for impossible input. */
export function paceOf(change, years) {
  if (!Number.isFinite(change) || change <= -1 || !(years > 0)) return null;
  return (1 + change) ** (1 / years) - 1;
}

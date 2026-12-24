import { gramPrice } from './price.js';
import { cutOf } from './gold.js';
import { VAT, KARATS, DEDUCTION, MAKING_TYPICAL, MAKING_CHARGE, BAR_PREMIUMS, MAX_PRICE } from './config.js';

// Western digits, a dot for ٫ and a plain comma for the Arabic one, without spaces
const normalise = (input) => String(input ?? '')
  .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
  .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
  .replace(/٫/g, '.')
  .replace(/،/g, ',') // the Arabic comma, as typed on an Arabic keyboard
  .replace(/\s+/g, '');

/** Whether the text is a number like 1,200 or 950,500: thousands or a decimal? It is never guessed (BS5). */
export const ambiguousComma = (input) => /^-?\d{1,3},\d{3}$/.test(normalise(input));

/** Reads numbers typed with Arabic-Indic or Persian digits, ٫/٬ separators, or a comma decimal. */
export function parseNumber(input) {
  if (input == null) return null;
  let s = normalise(input);
  if (!s) return null;
  if (s.includes('٬')) { // 1٬200 or 1٬200.5: the mark sits before three digits, or the number is not read
    if (!/^-?\d{1,3}(٬\d{3})+([.,]\d+)?$/.test(s)) return null;
    s = s.replace(/٬/g, '');
  }
  if (s.includes(',') && s.includes('.')) {
    // 1,234.5 or 1.234,5: the last mark is the decimal point, the other one groups thousands
    const dec = s.lastIndexOf(',') > s.lastIndexOf('.') ? ',' : '.', group = dec === ',' ? '.' : ',';
    const [whole, frac, ...more] = s.split(dec);
    if (more.length || !new RegExp(`^-?\\d{1,3}(\\${group}\\d{3})+$`).test(whole)) return null;
    s = `${whole.split(group).join('')}.${frac}`;
  } else if (/^-?\d{1,3}(,\d{3}){2,}$/.test(s)) s = s.replace(/,/g, ''); // 1,200,000
  else if (/^-?\d{1,3},\d{3}$/.test(s)) return null; // 950,500: thousands or baisa? never guessed (BS5)
  else s = s.replace(',', '.');
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const okGrams = (g) => Number.isFinite(g) && g >= 0.1 && g <= 5000; // as the weight message says (BS7)
// Amounts are said in whole rials, and to a tenth of a rial for a piece worth under 100 rials: there, whole rials
// are too coarse and called a price 10% under the gold "normal" (review, 2026-11-29). Verdicts use the same figures.
const dpOf = (gold) => (gold < 100 ? 1 : 0);
const roundTo = (x, dp) => Math.round(x * 10 ** dp) / 10 ** dp + 0; // + 0 turns -0 into 0

const EXAMPLE = { grams: 20, karat: 22 };
const priced = (usd) => Number.isFinite(usd) && usd > 0;
const okAmount = (v) => Number.isFinite(v) && v >= 1 && v <= MAX_PRICE;
const middle = (cut) => (cut.low + cut.high) / 2;
// The world price and a shop's own gold rate differ a little, and the price moves through the day. A price counts
// as "less than the gold costs" only when it is short by more than this share of the gold.
const TOLERANCE = 0.015;
// the lowest and highest normal premium of a bar or coin of this weight, as fractions of its gold
const barBand = (grams) => BAR_PREMIUMS.find(([under]) => grams < under).slice(1);

/**
 * The buying helper (owner, 2026-11-29): what a piece really costs, for use at the shop counter.
 * With a weight and a karat alone it gives the gold's own worth today at the world price (`gold`), the normal shop
 * price range (`fair`) and what a shop would pay back today (`back`). For jewellery the range is the gold plus
 * what shops add (their own gram rate above the world price and the making charge), plus 5% VAT on all of it:
 * with `shop` (the posted rate for this karat, from shoprates.js) that is the posted rate's gap plus a making
 * charge of `makingRange` rials a gram. Without it the fixed range `typical` stands in. For a bar or coin it is the
 * gold plus a premium that falls with size (`band`, percent), with no VAT.
 * With the shop's full price it also splits that price: the gold, the VAT inside it (jewellery), and the rest,
 * which is the making charge with the shop's profit (`making`, `perGram`; for a bar the shop's extra and `pct`).
 * With `shop`, `atShop` splits it as the shop itself does at the counter: the gold at the posted gram rate, and the
 * making charge, in all and a gram.
 * `position` places the price: 'under' the gold's cost, 'atcost' (the shop adds nothing), 'below', 'within' or
 * 'above' the normal range, or 'far' above it. `gap` is the distance in rials: to the range from outside it, or
 * down to its lowest price from inside, where `upper` says the price is in the upper half.
 * Every figure is rounded as the page shows it, so the rows add up to the price and the verdict never contradicts
 * them. Karat 24 counts as a bar or coin only when `bar` is true. Null for impossible input or without a price.
 */
export function buyAdvice({ grams, karat, price = null, bar = false, shop = null }, usdPerOz) {
  if (!okGrams(grams) || !KARATS.includes(karat) || !priced(usdPerOz)) return null;
  const rate = gramPrice(usdPerOz, karat), raw = grams * rate, dp = dpOf(raw), r = (x) => roundTo(x, dp);
  const isBar = karat === 24 && bar === true;
  const gold = r(raw), band = isBar ? barBand(grams) : null;
  // What shops add over the world price, in rials a gram. When the shops' posted gram rate is known (`shop`, from
  // shoprates.js), it is that rate's gap above the world price plus the making charge they name. Otherwise a
  // fixed range stands in.
  const premium = shop && !isBar ? Math.max(rate * (shop.ratio - 1), 0) : null;
  const over = premium == null ? [MAKING_TYPICAL.low, MAKING_TYPICAL.high] : [premium + MAKING_CHARGE.low, premium + MAKING_CHARGE.high];
  const fair = isBar
    ? [r(raw * (1 + band[0])), r(raw * (1 + band[1]))]
    : [r((raw + grams * over[0]) * (1 + VAT)), r((raw + grams * over[1]) * (1 + VAT))];
  // on a sale a shop keeps the middle of its usual cut: of a bar as 24 karat, of 24 karat jewellery as jewellery
  const back = r(raw * (1 - middle(cutOf(karat, isBar))));
  const guide = {
    gold, fair, back, dp, bar: isBar, rate,
    typical: [MAKING_TYPICAL.low, MAKING_TYPICAL.high], band: band && band.map((b) => roundTo(b * 100, 1)),
    makingRange: premium == null ? null : [MAKING_CHARGE.low, MAKING_CHARGE.high],
  };
  if (price == null) return guide;
  if (!okAmount(price)) return null;
  const paid = r(price);
  const vat = isBar ? 0 : r(paid - paid / (1 + VAT)); // jewellery carries 5% VAT inside its price; a bar carries none
  const making = r(paid - vat - gold);
  // nothing left for the shop: 'atcost' within the tolerance, 'under' beyond it. Neither is "a good price", and
  // the negative amount is shown as its own row, so the receipt still adds up (review, 2026-11-29)
  const position = making < -r(raw * TOLERANCE) ? 'under'
    : making <= 0 ? 'atcost'
      : paid < fair[0] ? 'below'
        : paid <= fair[1] ? 'within'
          : paid - gold > 2 * (fair[1] - gold) ? 'far' : 'above';
  const gap = { under: 0, atcost: fair[0] - paid, below: fair[0] - paid, within: paid - fair[0], above: paid - fair[1], far: paid - fair[1] }[position];
  // inside the range, which half: the lower half is nearer the lowest normal price
  const upper = position === 'within' && paid > (fair[0] + fair[1]) / 2;
  // The same price in the shop's own terms. The making charge is negative when the price is under the posted rate;
  // with the VAT the parts add up to the price. The page names the posted rate, so the sum uses that rate itself,
  // while the range above uses the shops' gap on today's world price
  const shopGold = premium == null ? null : r(grams * shop.posted);
  const shopMaking = premium == null ? null : r(paid - vat - shopGold);
  const atShop = premium == null ? null : { gold: shopGold, making: shopMaking, perGram: roundTo(shopMaking / grams, 1) };
  return { ...guide, paid, vat, making, perGram: roundTo(making / grams, 1), atShop, pct: roundTo((making / gold) * 100, 1), position, upper, gap: r(gap) };
}

/**
 * The selling helper: what a shop's offer for gold is worth. With a weight and a karat alone it gives the gold's
 * value today and what shops usually pay for it (`fair`), from the cut for that karat (`cut`, percent).
 * With the offer it also gives what the shop keeps (`keeps`, `pct`; negative when the offer is above the value)
 * and a verdict: 'vlow' (the shop keeps more than twice the usual most), 'low', 'usual', 'good', or 'over' when
 * the offer is more than 2% above the gold's value, which no shop pays. `gap` is the distance in rials to the
 * usual range from outside it, or up to its highest offer from inside. Null for impossible input.
 */
export function sellAdvice({ grams, karat, bar = true, offer = null }, usdPerOz) {
  if (!okGrams(grams) || !KARATS.includes(karat) || !priced(usdPerOz)) return null;
  const raw = grams * gramPrice(usdPerOz, karat), dp = dpOf(raw), r = (x) => roundTo(x, dp), cut = cutOf(karat, bar);
  const value = r(raw);
  const fair = [r(raw * (1 - cut.high)), r(raw * (1 - cut.low))];
  const guide = { value, fair, dp, bar: karat === 24 && bar, cut: [roundTo(cut.low * 100, 1), roundTo(cut.high * 100, 1)] };
  if (offer == null) return guide;
  if (!okAmount(offer)) return null;
  const paid = r(offer), keeps = r(value - paid);
  const verdict = keeps < -r(raw * DEDUCTION.low) ? 'over'
    : paid > fair[1] ? 'good'
      : paid >= fair[0] ? 'usual'
        : keeps > 2 * (value - fair[0]) ? 'vlow' : 'low';
  const gap = { over: 0, good: paid - fair[1], usual: fair[1] - paid, low: fair[0] - paid, vlow: fair[0] - paid }[verdict];
  return { ...guide, paid, keeps, pct: (keeps / value) * 100, verdict, gap: r(gap) };
}

/** The buying example: 20 g of 22 karat at a price in the middle of the normal range, in whole rials. */
export function examplePrice(usdPerOz) {
  if (!priced(usdPerOz)) return { ...EXAMPLE, price: 950 };
  const rate = gramPrice(usdPerOz, EXAMPLE.karat), mid = (MAKING_TYPICAL.low + MAKING_TYPICAL.high) / 2;
  return { ...EXAMPLE, price: Math.round(EXAMPLE.grams * (rate + mid) * (1 + VAT)) };
}

/** The selling example: 20 g of 22 karat at the middle of what shops usually keep (4%), in whole rials. */
export function exampleOffer(usdPerOz) {
  if (!priced(usdPerOz)) return { ...EXAMPLE, offer: 780 };
  return { ...EXAMPLE, offer: Math.round(EXAMPLE.grams * gramPrice(usdPerOz, EXAMPLE.karat) * (1 - middle(DEDUCTION))) };
}

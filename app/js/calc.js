import { gramPrice } from './price.js';
import { cutOf } from './gold.js';
import { VAT, KARATS, DEDUCTION, MAKING_TYPICAL, JEWEL_DEDUCTION, BAR, MAX_PRICE } from './config.js';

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

/** Fair price of a new piece: gold at the shop's rate (or today's), making charge, then 5% VAT on both. */
export function pieceCost({ grams, karat, rate, making, mode, vat: vatRate = VAT }, usdPerOz) {
  if (!okGrams(grams) || !KARATS.includes(karat)) return null;
  const r = rate == null ? gramPrice(usdPerOz, karat) : rate;
  const m = making == null ? 0 : making;
  if (!Number.isFinite(r) || r <= 0 || !Number.isFinite(m) || m < 0) return null;
  const gold = grams * r;
  const makingTotal = mode === 'percent' ? gold * (m / 100) : grams * m;
  const vat = vatRate * (gold + makingTotal);
  return { gold, making: makingTotal, vat, total: gold + makingTotal + vat };
}

/**
 * A shop's full price (with VAT) split into today's gold value and the extra on top, placed against the usual band,
 * with what a shop would pay back today and the gram price gold must reach for a sale to return the price (design 6.1).
 * Karat 24 counts as a bar or coin only when `bar` is true. Null for impossible input or without a price.
 */
export function priceCheck({ grams, karat, price, bar = false }, usdPerOz) {
  if (!okGrams(grams) || !KARATS.includes(karat) || !Number.isFinite(price) || price <= 0 || price > MAX_PRICE) return null;
  if (!Number.isFinite(usdPerOz) || usdPerOz <= 0) return null;
  const rate = gramPrice(usdPerOz, karat), gold = grams * rate, extra = price - gold;
  const isBar = karat === 24 && bar === true;
  const deduction = isBar ? BAR.deduction : JEWEL_DEDUCTION;
  const back = gold * (1 - deduction);
  // the verdict follows the rials the box shows: the extra against the usual extra for this piece (owner, 2026-11-26)
  const dp = dpOf(gold), shown = roundTo(extra, dp);
  // more than twice the gold value: precious stones, or a slip in the numbers, so the tip asks to check them
  const far = shown > roundTo(gold, dp);
  const base = { rate, gold, extra, shown, dp, far, extraPct: extra / gold, back, per100: Math.round((back / price) * 100), bar: isBar };
  const unusual = (under, vat = null) => ({ ...base, band: null, usual: null, position: 'under', under, vat, target: null, per100: null });
  if (shown < 0) return unusual('gold');
  // jewellery carries 5% VAT on the whole price, so a price that the VAT alone would exceed leaves nothing for the
  // gold's own value: a wrong weight, karat or price, not a good price (review, 2026-11-29). A bar can sell without VAT.
  const vat = roundTo(gold * VAT, dp);
  if (!isBar && shown < vat) return unusual('vat', vat);
  const withMaking = (mk) => ((rate + mk) * (1 + VAT)) / rate - 1;
  const band = isBar ? [BAR.premiumLow, (1 + BAR.premiumHigh) * (1 + VAT) - 1] : [withMaking(MAKING_TYPICAL.low), withMaking(MAKING_TYPICAL.high)];
  const usual = [roundTo(gold * band[0], dp), roundTo(gold * band[1], dp)];
  const position = shown < usual[0] ? 'below' : shown > usual[1] ? 'above' : 'within';
  return { ...base, band, usual, position, target: price / (grams * (1 - deduction)) };
}

const EXAMPLE = { grams: 20, karat: 22 };
const priced = (usd) => Number.isFinite(usd) && usd > 0;

/** The buying example: 20 g of 22 karat at a price in the middle of the usual extra, in whole rials. */
export function examplePrice(usdPerOz) {
  if (!priced(usdPerOz)) return { ...EXAMPLE, price: 950 };
  const rate = gramPrice(usdPerOz, EXAMPLE.karat), mid = (MAKING_TYPICAL.low + MAKING_TYPICAL.high) / 2;
  return { ...EXAMPLE, price: Math.round(EXAMPLE.grams * (rate + mid) * (1 + VAT)) };
}

/** The selling example: 20 g of 22 karat at the middle of what shops usually take off (4%), in whole rials. */
export function exampleOffer(usdPerOz) {
  if (!priced(usdPerOz)) return { ...EXAMPLE, offer: 780 };
  return { ...EXAMPLE, offer: Math.round(EXAMPLE.grams * gramPrice(usdPerOz, EXAMPLE.karat) * (1 - JEWEL_DEDUCTION)) };
}

/** For every 100 paid today, what a shop would pay back the same day: a small bar (with and without VAT) and plain and detailed 22 karat pieces. */
export function jewelleryVsBar(usdPerOz) {
  if (!Number.isFinite(usdPerOz) || usdPerOz <= 0) return null;
  const rate = gramPrice(usdPerOz, 22), keep = 1 - JEWEL_DEDUCTION;
  const piece = (mk) => Math.round(((keep * rate) / ((rate + mk) * (1 + VAT))) * 100);
  const barBack = (vat) => Math.round(((1 - BAR.deduction) / ((1 + BAR.premium) * (1 + vat))) * 100);
  return { bar: [barBack(VAT), barBack(0)], plain: piece(MAKING_TYPICAL.low), detailed: piece(MAKING_TYPICAL.high) };
}

/**
 * How a shop's offer to buy gold compares with today's gold value. Bands match the 2-6% deduction My gold uses (QA20).
 * A shop pays less than the gold's value, so an offer above it is rare. Up to 2% above can happen when the price has
 * just moved, and is 'above'. Further above is 'over': a number is probably wrong, or it is a price for buying a
 * piece, which is always above the gold value (owner, 2026-11-29: 3,000 rials for 1,715 of gold read "excellent").
 */
export function offerCheck({ grams, karat, offer }, usdPerOz) {
  if (!okGrams(grams) || !KARATS.includes(karat) || !Number.isFinite(offer) || offer <= 0 || offer > MAX_PRICE) return null;
  if (!Number.isFinite(usdPerOz) || usdPerOz <= 0) return null;
  const value = grams * gramPrice(usdPerOz, karat);
  // said in rials (U3): how far the offer is from the gold value, on which side, and what shops usually take off
  // this piece: 2-6% for jewellery, about 1% for 24 karat, as My gold counts it (review, 2026-11-29). The verdict
  // follows the rials shown, so it never contradicts them (BS3).
  const dp = dpOf(value), cut = cutOf(karat);
  const diff = Math.abs(value - offer), shown = roundTo(diff, dp);
  const usual = [roundTo(value * cut.low, dp), roundTo(value * cut.high, dp)];
  const dir = shown === 0 ? 'same' : offer < value ? 'below' : 'above';
  const overAt = roundTo(value * DEDUCTION.low, dp);
  const verdict = dir === 'above' ? (shown <= overAt ? 'above' : 'over') : shown <= usual[0] ? 'close' : shown <= usual[1] ? 'usual' : 'low';
  return { value, diff, dir, verdict, usual, dp, cut: [cut.low * 100, cut.high * 100], bar: karat === 24 };
}

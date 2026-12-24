// Constants from docs/design.md (sections 3, 7 and Global Constraints).
export const OZ_G = 31.1034768;        // grams in one troy ounce
export const OMR_PER_USD = 0.3845;     // fixed peg: 1 OMR = 2.6008 USD
export const CURRENCIES = ['OMR', 'AED', 'USD', 'EUR', 'LBP']; // display only; shopping stays in rials (design 9)
export const PEGS = { USD: 1, OMR: OMR_PER_USD, AED: 3.6725 }; // per US dollar, fixed
export const TOLA_G = 11.6638;         // grams in one tola
export const KARATS = [24, 22, 21, 18];
export const DEFAULT_KARAT = 22;
export const MAX_PIECES = 20;          // in My gold
// The ranges below are estimates from what Oman's jewellers and price guides published in November 2026
// (docs/research-oman-prices-2026-11-29.md). They are not rules, and shops differ.
export const DEDUCTION = { low: 0.02, high: 0.06 }; // what shops keep when they buy 22 and 21 karat jewellery back
export const CUTS = { 24: { low: 0.01, high: 0.03 }, 18: { low: 0.03, high: 0.09 } }; // and of the other karats
export const VAT = 0.05;               // VAT on jewellery in Oman, on the full price (VAT Law 121/2020)
// What a shop adds over the world price of the gold in a piece, in rials a gram, before VAT: its own gram rate
// (0.6 to 2.4 rials above the world price on 29 Nov 2026) and the making charge together, from plain pieces to
// fine work. The range is the one an Oman price guide gives over the raw price. With 8 as the top, a 22 karat
// piece with a making charge of 6 read "A high price" (independent review).
export const MAKING_TYPICAL = { low: 4, high: 10 };
// The making charge a shop names, in rials a gram, from plain pieces to fine work. Used when the shops' posted
// gram rate is known (app/data/shoprates.json): the normal price is then that rate plus this charge, plus VAT.
// With the 22 karat rate of 29 Nov 2026 it gives nearly the same range as MAKING_TYPICAL.
export const MAKING_CHARGE = { low: 2, high: 8 };
// What a bar or coin costs over its gold, by weight: [for bars under this many grams, lowest, highest]. Small bars
// cost more a gram. Bars and coins of 99% purity or more carry no VAT in Oman.
export const BAR_PREMIUMS = [[5, 0.06, 0.14], [20, 0.04, 0.09], [100, 0.03, 0.06], [Infinity, 0.02, 0.04]];
export const MAX_PRICE = 1000000;      // the price check refuses larger prices, in rials
export const USD_RANGE = [100, 100000]; // dollars an ounce: a number outside this is not a gold price
export const FEED_URL = 'https://api.gold-api.com/price/XAU';
export const POLL_MS = 10000;
export const BACKOFF_MS = 60000;
export const MAX_FAILS = 3;
export const STAMPS = { 24: '999.9', 22: '916', 21: '875', 18: '750' };

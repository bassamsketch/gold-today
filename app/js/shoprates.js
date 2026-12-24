// The gram rates Oman's gold shops post (app/data/shoprates.json, written daily by scripts/update-shop-rates.mjs).
// Shops post their own rate above the world price: the first page shows it beside that price, and the normal price of
// a piece follows it.
import { KARATS } from './config.js';

/** A posted rate is a shop rate only between 1% under and 12% over the world price for that karat. */
export const SHOP_RATIO = [0.99, 1.12];
const DAY = 864e5, MAX_AGE_DAYS = 7;
const YMD = /^\d{4}-\d{2}-\d{2}$/;
const SLOTS = ['morning', 'afternoon', 'evening'];

/**
 * What shops post for one karat: { ratio, posted, asOf, slot, source }, where `ratio` is the posted rate over the
 * world price (1.059 means 5.9% above) and `slot` the part of the day it was posted in: 'morning', 'afternoon',
 * 'evening', or null when that is not known. Null when the file is missing or malformed, more than a week old,
 * dated ahead of today in Muscat, or outside SHOP_RATIO: the app then uses its fixed range.
 */
export function shopFor(file, karat, now = Date.now()) {
  if (!file || typeof file !== 'object' || !YMD.test(file.asOf || '') || !KARATS.includes(karat)) return null;
  const today = new Date(+now + 4 * 3600e3).toISOString().slice(0, 10);
  const age = (Date.parse(today) - Date.parse(file.asOf)) / DAY;
  if (!(age >= 0 && age <= MAX_AGE_DAYS)) return null;
  const ratio = file.ratio?.[karat], posted = file.perGram?.[karat];
  if (!Number.isFinite(ratio) || ratio < SHOP_RATIO[0] || ratio > SHOP_RATIO[1] || !Number.isFinite(posted) || posted <= 0) return null;
  return { ratio, posted, asOf: file.asOf, slot: SLOTS.includes(file.slot) ? file.slot : null, source: typeof file.source === 'string' ? file.source : '' };
}

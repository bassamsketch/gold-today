import { validatePiece } from './gold.js';
import { KARATS, DEFAULT_KARAT, CURRENCIES, USD_RANGE } from './config.js';

const KEY = 'goldToday';

export const defaults = () => ({ v: 1, lang: 'ar', karat: DEFAULT_KARAT, currency: 'OMR', pieces: [], last: null, tips: {}, visits: [] });

const realPrice = (usd) => Number.isFinite(usd) && usd >= USD_RANGE[0] && usd <= USD_RANGE[1];
// the prices seen on the last two days the app was opened, oldest first (story.js, noteVisit)
const visitsOf = (list) => (Array.isArray(list) ? list : [])
  .filter((x) => x && typeof x.d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.d) && realPrice(x.usd))
  .map((x) => ({ d: x.d, usd: x.usd }))
  .sort((a, b) => (a.d < b.d ? -1 : 1))
  .slice(-2);

/** Read saved state; each broken or unknown field falls back to its default on its own. */
export function load(storage) {
  const d = defaults();
  let raw;
  try {
    raw = JSON.parse(storage.getItem(KEY));
  } catch {
    return d;
  }
  if (!raw || typeof raw !== 'object') return d;
  const last = raw.last;
  return {
    v: 1,
    lang: raw.lang === 'en' || raw.lang === 'ar' ? raw.lang : d.lang,
    karat: KARATS.includes(raw.karat) ? raw.karat : d.karat,
    currency: CURRENCIES.includes(raw.currency) ? raw.currency : d.currency,
    pieces: Array.isArray(raw.pieces) ? raw.pieces.map(validatePiece).filter(Boolean).slice(0, 20) : [],
    last: last && realPrice(last.usd) && Number.isFinite(last.updatedAt) ? { usd: last.usd, updatedAt: last.updatedAt } : null,
    tips: raw.tips && typeof raw.tips === 'object' && !Array.isArray(raw.tips) ? raw.tips : {},
    visits: visitsOf(raw.visits),
  };
}

/** Save state. False when storage is full, blocked or missing: the app keeps working in memory and can say so. */
export function save(state, storage) {
  try {
    storage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

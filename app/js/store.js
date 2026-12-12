import { validatePiece } from './gold.js';
import { KARATS, DEFAULT_KARAT, CURRENCIES, USD_RANGE } from './config.js';

const KEY = 'goldToday';
export const PIECES = 'goldToday.pieces.v2';
const clean = (list) => Array.isArray(list) ? list.map(validatePiece).filter(Boolean).slice(0, 20) : [];

function readPieces(storage) {
  const data = storage.getItem(PIECES);
  if (data == null) return null;
  const list = JSON.parse(data);
  if (!Array.isArray(list)) throw new Error('Unreadable piece list');
  return clean(list);
}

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
  // Preferences and quotes must never be able to roll back another tab's collection.
  try { d.pieces = readPieces(storage); } catch { d.pieces = []; }
  let raw;
  try {
    raw = JSON.parse(storage.getItem(KEY));
  } catch {
    return { ...d, pieces: d.pieces ?? [] };
  }
  if (!raw || typeof raw !== 'object') return { ...d, pieces: d.pieces ?? [] };
  const last = raw.last;
  return {
    v: 1,
    lang: raw.lang === 'en' || raw.lang === 'ar' ? raw.lang : d.lang,
    karat: KARATS.includes(raw.karat) ? raw.karat : d.karat,
    currency: CURRENCIES.includes(raw.currency) ? raw.currency : d.currency,
    pieces: d.pieces ?? clean(raw.pieces),
    last: last && realPrice(last.usd) && Number.isFinite(last.updatedAt) ? { usd: last.usd, updatedAt: last.updatedAt } : null,
    tips: raw.tips && typeof raw.tips === 'object' && !Array.isArray(raw.tips) ? raw.tips : {},
    visits: visitsOf(raw.visits),
  };
}

/** Save state. False when storage is full, blocked or missing: the app keeps working in memory and can say so. */
export function save(state, storage) {
  try {
    // Leave legacy pieces intact until the first successful collection write.
    const { pieces, ...prefs } = state;
    if (storage.getItem?.(PIECES) == null) {
      let legacy;
      try { legacy = JSON.parse(storage.getItem?.(KEY))?.pieces; } catch { /* recover invalid preferences */ }
      prefs.pieces = Array.isArray(legacy) ? legacy : pieces;
    }
    storage.setItem(KEY, JSON.stringify(prefs));
    return true;
  } catch {
    return false;
  }
}

// Merge just the requested change into the latest list, comparing an edit with the row as opened.
export function changePiece(storage, current, original, next) {
  let list;
  try { list = readPieces(storage) ?? current; }
  catch { storage = null; list = current; }
  const pieces = list.slice();
  const i = pieces.findIndex((p) => p.id === (original || next).id);
  if (original) {
    if (i < 0 || JSON.stringify(original) !== JSON.stringify(pieces[i])) return { pieces, conflict: true };
    if (next) pieces[i] = next;
    else pieces.splice(i, 1);
  } else {
    if (i >= 0 || pieces.length >= 20) return { pieces, conflict: true };
    pieces.push(next);
  }
  try {
    storage.setItem(PIECES, JSON.stringify(pieces));
    return { pieces, saved: true };
  } catch {
    return { pieces, saved: false };
  }
}

import { validatePiece } from './gold.js';
import { KARATS, DEFAULT_KARAT, CURRENCIES, USD_RANGE, MAX_PIECES } from './config.js';

const KEY = 'goldToday';
export const PIECES = 'goldToday.pieces.v2';
const clean = (list) => Array.isArray(list) ? list.map(validatePiece).filter(Boolean).slice(0, MAX_PIECES) : [];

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

// The latest saved list, which another tab may have changed since; without a storage that can be read, the list in
// memory, and nothing is then written over the unreadable one.
function latest(storage, current) {
  try { return { list: readPieces(storage) ?? current, storage }; }
  catch { return { list: current, storage: null }; }
}

function write(storage, pieces) {
  try {
    storage.setItem(PIECES, JSON.stringify(pieces));
    return true;
  } catch {
    return false;
  }
}

// Merge just the requested change into the latest list, comparing an edit with the row as opened.
export function changePiece(phone, current, original, next) {
  const { list, storage } = latest(phone, current);
  const pieces = list.slice();
  const i = pieces.findIndex((p) => p.id === (original || next).id);
  if (original) {
    if (i < 0 || JSON.stringify(original) !== JSON.stringify(pieces[i])) return { pieces, conflict: true };
    if (next) pieces[i] = next;
    else pieces.splice(i, 1);
  } else {
    if (i >= 0 || pieces.length >= MAX_PIECES) return { pieces, conflict: true };
    pieces.push(next);
  }
  return { pieces, saved: write(storage, pieces) };
}

const FIELDS = ['name', 'grams', 'karat', 'bar', 'boughtPrice', 'boughtYm'];
const same = (a, b) => FIELDS.every((k) => (a[k] ?? null) === (b[k] ?? null));

/**
 * What a backup adds to a list. `add`: its pieces the list does not hold yet, as many as there is room for. `same`: how
 * many the list holds already. `left`: how many find no room. A piece is known by its id, also when it was edited after
 * the backup: the list's own version stays. Else by everything about it, when it was typed again on a new phone. A piece
 * in the list stands for one piece of the backup, so two equal bangles stay two.
 */
export function addedBy(list, incoming) {
  const held = list.slice();
  const missing = (matches) => (p) => {
    const i = held.findIndex((x) => matches(x, p));
    if (i >= 0) held.splice(i, 1);
    return i < 0;
  };
  const fresh = incoming.filter(missing((x, p) => x.id === p.id)).filter(missing(same));
  const add = fresh.slice(0, Math.max(0, MAX_PIECES - list.length));
  return { add, same: incoming.length - fresh.length, left: fresh.length - add.length };
}

/** Add a backup's pieces to the latest list; `added` is how many were new and had room. */
export function addPieces(phone, current, incoming) {
  const { list, storage } = latest(phone, current);
  const { add } = addedBy(list, incoming);
  const pieces = [...list, ...add];
  return { pieces, saved: write(storage, pieces), added: add.length };
}

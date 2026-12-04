// The news lines the first page shows under its strip of days: the latest line (data/why.json) and the lines of
// the days before it (data/news.json), which a daily job keeps (scripts/archive-news.mjs). Pure functions.
const FIELDS = ['date', 'ar', 'en', 'source', 'url'];
const KEEP = 30;
const text = (s) => typeof s === 'string' && s.trim() !== '';

function realDay(ymd) {
  if (typeof ymd !== 'string' || ymd.length !== 10) return false;
  const t = Date.parse(`${ymd}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === ymd; // not 2026-13-45 or 31 November
}

/** A line that can be shown: a real date, both languages, a source and a secure link. */
export function validLine(w) {
  return Boolean(w) && realDay(w.date) && text(w.ar) && text(w.en) && text(w.source) && text(w.url) && w.url.startsWith('https://');
}

const pick = (w) => Object.fromEntries(FIELDS.map((k) => [k, w[k]]));
const same = (a, b) => FIELDS.every((k) => a[k] === b[k]);

/**
 * The archive with the line `why` in it: in date order, one line a day (a day's later line replaces it), the last
 * thirty. The list given is returned as it is when the line is broken or already there.
 */
export function mergeNews(lines, why, keep = KEEP) {
  if (!validLine(why)) return lines;
  const old = (Array.isArray(lines) ? lines : []).filter(validLine);
  if (old.some((x) => x.date === why.date && same(x, why)) && old.length === lines?.length) return lines;
  return [...old.filter((x) => x.date !== why.date), pick(why)].sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-keep);
}

/** Each day's line by its date, from the archive file and the latest line, which wins for its own day. */
export function newsByDay(news, why) {
  const by = {};
  for (const w of Array.isArray(news?.lines) ? news.lines : []) if (validLine(w)) by[w.date] = pick(w);
  if (validLine(why)) by[why.date] = pick(why);
  return by;
}

// Words a one-line report uses for the day's direction. The line's English text is read: both languages say the same.
const UP = ['rose', 'rises', 'rise', 'climbed', 'climbs', 'gained', 'gains', 'rallied', 'rallies', 'rally', 'surged', 'surges', 'jumped', 'jumps', 'advanced', 'rebounded', 'recovered', 'soared', 'firmed', 'higher', 'up'];
const DOWN = ['fell', 'falls', 'fall', 'slipped', 'slips', 'dropped', 'drops', 'declined', 'declines', 'retreated', 'retreats', 'retreat', 'tumbled', 'slid', 'slides', 'sank', 'eased', 'lost', 'plunged', 'dipped', 'dips', 'slumped', 'weakened', 'lower', 'down'];

/** 'up' or 'down' from the first word of the line that names a direction; null when no word does. */
export function lineDirection(en) {
  if (typeof en !== 'string') return null;
  for (const word of en.toLowerCase().split(/[^a-z]+/)) {
    if (UP.includes(word)) return 'up';
    if (DOWN.includes(word)) return 'down';
  }
  return null;
}

/**
 * Whether a day's line may stand under that day's change (in any unit): a line that says gold fell is not shown
 * under a day that ended higher. The app's line of 25 November 2026 did that (found 2026-12-04): reports measure
 * the day from another hour than the app's 21:00 UTC close, and a small move can change sign between the two.
 */
export function lineAgrees(w, change) {
  const dir = lineDirection(w?.en);
  return !dir || !Number.isFinite(change) || change === 0 || (dir === 'up') === (change > 0);
}

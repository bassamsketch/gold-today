// GitHub Action step: keep the news line of each day in app/data/news.json, so the first page can say why gold
// moved on each of the last days (owner, 2026-12-04). The news job writes one line a day into app/data/why.json
// and replaces the line of the day before. This step runs when that file is pushed and in the daily run, and adds
// the line to the archive. A broken line leaves the file as it was. So does an archive that cannot be read: its
// lines must not be replaced by one line. The script always exits 0.
//
// It also adds the lines committed to why.json in the last ten days whose day the archive lacks: the news routine
// writes a missed day and then the next day in quick succession, and the run for the first push may be cancelled
// or may start after the second has replaced its line (2026-12-17). Only missing days are filled from history, so
// a line corrected by hand in news.json stays as corrected; the current why.json is merged as before and wins for
// its own day. The workflow checks out main with enough history for this; without it only the current line is
// added.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mergeNews } from '../app/js/news.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const git = (args) => { const r = spawnSync('git', args, { cwd: root, encoding: 'utf8' }); return r.status === 0 ? r.stdout : null; };
const parse = (text) => { try { return JSON.parse(text); } catch { return null; } };
const read = (url) => { try { return parse(readFileSync(url, 'utf8')); } catch { return null; } };

/** The committed versions of why.json from the last ten days, oldest first. */
function committedLines() {
  const shas = (git(['log', '--since=10.days', '--format=%H', '--', 'app/data/why.json']) ?? '').split('\n').filter(Boolean).reverse();
  return shas.map((sha) => parse(git(['show', `${sha}:app/data/why.json`]) ?? '')).filter(Boolean);
}

const file = new URL('../app/data/news.json', import.meta.url);
const saved = existsSync(file) ? read(file) : { lines: [] };
if (!Array.isArray(saved?.lines)) console.log('news archive cannot be read; left as it was');
else {
  const have = new Set(saved.lines.map((x) => x?.date));
  const missing = new Map();
  for (const w of committedLines()) if (w && typeof w.date === 'string' && !have.has(w.date)) missing.set(w.date, w); // newest wins
  let next = saved.lines;
  for (const w of missing.values()) next = mergeNews(next, w);
  next = mergeNews(next, read(new URL('../app/data/why.json', import.meta.url)));
  if (JSON.stringify(next) === JSON.stringify(saved.lines)) console.log('news archive left as it was');
  else {
    writeFileSync(file, `${JSON.stringify({ lines: next }, null, 2)}\n`);
    console.log(`news archive: ${next.length} lines, the latest of ${next.at(-1).date}`);
  }
}

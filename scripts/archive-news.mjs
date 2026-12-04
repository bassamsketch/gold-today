// GitHub Action step: keep the news line of each day in app/data/news.json, so the first page can say why gold
// moved on each of the last days (owner, 2026-12-04). The news job writes one line a day into app/data/why.json
// and replaces the line of the day before. This step runs when that file is pushed and in the daily run, and adds
// the line to the archive. A broken line leaves the file as it was. So does an archive that cannot be read: its
// lines must not be replaced by one line. The script always exits 0.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mergeNews } from '../app/js/news.js';

const read = (url) => { try { return JSON.parse(readFileSync(url, 'utf8')); } catch { return null; } };
const file = new URL('../app/data/news.json', import.meta.url);
const saved = existsSync(file) ? read(file) : { lines: [] };
if (!Array.isArray(saved?.lines)) console.log('news archive cannot be read; left as it was');
else {
  const next = mergeNews(saved.lines, read(new URL('../app/data/why.json', import.meta.url)));
  if (next === saved.lines) console.log('news archive left as it was');
  else {
    writeFileSync(file, `${JSON.stringify({ lines: next }, null, 2)}\n`);
    console.log(`news archive: ${next.length} lines, the latest of ${next.at(-1).date}`);
  }
}

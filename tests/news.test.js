// The news lines of past days: the archive the first page reads beside the latest line (owner, 2026-12-04).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validLine, mergeNews, newsByDay, lineDirection, lineAgrees } from '../app/js/news.js';

const line = (date, extra = {}) => ({ date, ar: 'ارتفع الذهب.', en: 'Gold rose.', source: 'Kitco News', url: 'https://www.kitco.com/news/x', ...extra });

test('a news line needs a real date, both languages, a source and a secure link', () => {
  assert.equal(validLine(line('2026-12-02')), true);
  assert.equal(validLine(line('2026-13-45')), false);
  assert.equal(validLine(line('2026-11-31')), false);
  assert.equal(validLine(line('2 December')), false);
  assert.equal(validLine(line('2026-12-02', { ar: ' ' })), false);
  assert.equal(validLine(line('2026-12-02', { en: 5 })), false);
  assert.equal(validLine(line('2026-12-02', { source: '' })), false);
  assert.equal(validLine(line('2026-12-02', { url: 'http://www.kitco.com/news/x' })), false);
  assert.equal(validLine(null), false);
});

test('the latest line joins the archive in date order, once', () => {
  const old = [line('2026-11-30'), line('2026-12-02')];
  assert.deepEqual(mergeNews(old, line('2026-12-03')).map((x) => x.date), ['2026-11-30', '2026-12-02', '2026-12-03']);
  assert.deepEqual(mergeNews(old, line('2026-12-01')).map((x) => x.date), ['2026-11-30', '2026-12-01', '2026-12-02']);
  assert.equal(old.length, 2, 'the list given is left as it was');
  // the same day again replaces its line
  const again = mergeNews(old, line('2026-12-02', { en: 'Gold rose toward $3,700.' }));
  assert.deepEqual(again.map((x) => x.date), ['2026-11-30', '2026-12-02']);
  assert.equal(again[1].en, 'Gold rose toward $3,700.');
  // only the five fields are kept
  assert.deepEqual(Object.keys(mergeNews([], line('2026-12-03', { extra: 1 }))[0]), ['date', 'ar', 'en', 'source', 'url']);
});

test('a broken line or a broken archive changes nothing', () => {
  const old = [line('2026-11-30')];
  assert.equal(mergeNews(old, line('2026-13-45')), old);
  assert.equal(mergeNews(old, null), old);
  assert.equal(mergeNews(old, line('2026-11-30')), old, 'the same line again');
  assert.deepEqual(mergeNews(null, line('2026-12-03')).map((x) => x.date), ['2026-12-03']);
  assert.deepEqual(mergeNews([{ date: 'x' }, line('2026-11-30')], line('2026-12-03')).map((x) => x.date), ['2026-11-30', '2026-12-03']);
});

test('the archive keeps the last thirty lines', () => {
  let list = [];
  for (let i = 1; i <= 31; i++) list = mergeNews(list, line(`2026-10-${String(i).padStart(2, '0')}`));
  list = mergeNews(list, line('2026-11-02'));
  assert.equal(list.length, 30);
  assert.equal(list[0].date, '2026-10-03');
  assert.equal(list.at(-1).date, '2026-11-02');
});

test('the page reads each day\'s line from the archive, and the latest line wins for its own day', () => {
  const news = { lines: [line('2026-11-30'), line('2026-12-02', { en: 'Archived.' }), { date: 'bad' }] };
  const by = newsByDay(news, line('2026-12-02', { en: 'Latest.' }));
  assert.deepEqual(Object.keys(by).sort(), ['2026-11-30', '2026-12-02']);
  assert.equal(by['2026-12-02'].en, 'Latest.');
  assert.deepEqual(Object.keys(newsByDay(null, line('2026-12-03'))), ['2026-12-03']);
  assert.deepEqual(newsByDay(null, null), {});
  assert.deepEqual(newsByDay({ lines: 'x' }, { date: '2026-12-03' }), {});
});

test('the saved archive is valid, in date order, one line a day', () => {
  const { lines } = JSON.parse(readFileSync(new URL('../app/data/news.json', import.meta.url), 'utf8'));
  assert.ok(lines.length >= 1 && lines.length <= 30);
  for (const l of lines) assert.equal(validLine(l), true, l.date);
  for (let i = 1; i < lines.length; i++) assert.ok(lines[i - 1].date < lines[i].date, `order at ${lines[i].date}`);
});

test('a line that says gold fell is not shown under a day that ended higher', () => {
  // the app's own line of 25 November 2026 said "Gold fell", and that day's close was 17.63 dollars higher
  const fell = line('2026-11-25', { en: 'Gold fell as the dollar strengthened and markets expect a US interest rate rise after strong economic data.' });
  assert.equal(lineDirection(fell.en), 'down');
  assert.equal(lineAgrees(fell, 17.63), false);
  assert.equal(lineAgrees(fell, -17.63), true);
  const rose = line('2026-12-02', { en: 'Gold rose toward $3,700 after US private-sector hiring data came in weak.' });
  assert.equal(lineDirection(rose.en), 'up');
  assert.equal(lineAgrees(rose, 52.12), true);
  assert.equal(lineAgrees(rose, -52.12), false);
  assert.equal(lineAgrees(rose, 0), true, 'no change contradicts nothing');
});

test('the direction is read from the first word that names one, and a line that names none always agrees', () => {
  assert.equal(lineDirection('Gold slipped below $3,650 as expectations of further tightening persisted.'), 'down');
  assert.equal(lineDirection('Gold rose about 2% as investors returned to buying and hiring in US services came in weak.'), 'up');
  assert.equal(lineDirection('Gold climbed after it fell earlier in the day.'), 'up');
  assert.equal(lineDirection('Gold prices retreated from higher levels amid profit-booking.'), 'down');
  assert.equal(lineDirection('Gold was little changed ahead of the US jobs report.'), null);
  assert.equal(lineDirection('Goldman raised its forecast.'), null, 'whole words only: "raised" is not "rose"');
  assert.equal(lineDirection(undefined), null);
  assert.equal(lineAgrees(line('2026-12-04', { en: 'Gold was little changed.' }), -98.14), true);
});

test('the archive step adds every line committed lately, so two quick pushes lose neither day', async () => {
  const { mkdtempSync, mkdirSync, copyFileSync, writeFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { spawnSync } = await import('node:child_process');
  const dir = mkdtempSync(join(tmpdir(), 'archive-'));
  const run = (bin, args) => {
    const r = spawnSync(bin, args, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  mkdirSync(join(dir, 'scripts')); mkdirSync(join(dir, 'app/js'), { recursive: true }); mkdirSync(join(dir, 'app/data'));
  copyFileSync(new URL('../scripts/archive-news.mjs', import.meta.url), join(dir, 'scripts/archive-news.mjs'));
  copyFileSync(new URL('../app/js/news.js', import.meta.url), join(dir, 'app/js/news.js'));
  const write = (name, obj) => writeFileSync(join(dir, 'app/data', name), `${JSON.stringify(obj, null, 2)}\n`);
  run('git', ['init', '-q']);
  write('news.json', { lines: [line('2026-12-14')] });
  write('why.json', line('2026-12-14'));
  run('git', ['add', '-A']); run('git', ['commit', '-qm', 'a']);
  // the routine writes a missed day, then the next one, before any archive run
  write('why.json', line('2026-12-15'));
  run('git', ['commit', '-qam', 'b']);
  write('why.json', line('2026-12-16', { en: 'Gold fell.', ar: 'تراجع الذهب.' }));
  run('git', ['commit', '-qam', 'c']);
  run('node', ['scripts/archive-news.mjs']);
  const saved = JSON.parse(readFileSync(join(dir, 'app/data/news.json'), 'utf8'));
  assert.deepEqual(saved.lines.map((x) => x.date), ['2026-12-14', '2026-12-15', '2026-12-16']);
  assert.equal(saved.lines.at(-1).en, 'Gold fell.');
  // a line corrected by hand in the archive is not put back from the committed why.json
  write('news.json', { lines: saved.lines.map((x) => (x.date === '2026-12-15' ? { ...x, en: 'Gold rose, corrected.' } : x)) });
  run('git', ['commit', '-qam', 'd']);
  run('node', ['scripts/archive-news.mjs']);
  const again = JSON.parse(readFileSync(join(dir, 'app/data/news.json'), 'utf8'));
  assert.equal(again.lines.find((x) => x.date === '2026-12-15').en, 'Gold rose, corrected.');
  assert.equal(run('git', ['status', '--porcelain']), '', 'an unchanged archive is not rewritten');
  rmSync(dir, { recursive: true, force: true });
});

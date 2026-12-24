import { test } from 'node:test';
import assert from 'node:assert/strict';
import { packList, readBackup } from '../app/js/backup.js';
import { addedBy, addPieces, load, PIECES } from '../app/js/store.js';
import { validatePiece } from '../app/js/gold.js';
import { pieceLine } from '../app/js/views/mygold.js';
import { t } from '../app/js/i18n.js';

// The list lives on one phone only, and an iPhone's home-screen app starts with an empty one (owner, 2026-12-24:
// "yes do it all and fix and enhance it all"). A backup is one message; its link holds the list after the '#'.
const list = [
  { name: 'أساور العرس 💍', grams: 50, karat: 21, boughtPrice: 1200, boughtYm: '2019-03' },
  { name: '', grams: 38.255, karat: 22, boughtPrice: 1900.5, boughtYm: '2026' },
  { name: 'Bar "A" <b>, 50%', grams: 10, karat: 24, bar: true },
  { name: 'Ring', grams: 4, karat: 24, bar: false },
  { name: '', grams: 0.1, karat: 18 },
  { name: 'from before the bar question', grams: 5, karat: 24 },
].map(validatePiece);
const plain = (pieces) => pieces.map(({ id, ...p }) => p);
const url = 'https://bassamsketch.github.io/gold-today/';

test('a backup brings every piece back as it was', () => {
  const { pieces, cut } = readBackup(url + packList(list));
  assert.deepEqual(pieces, list);
  assert.equal(cut, false);
  assert.equal(pieces[5].bar, undefined); // the unanswered question stays unanswered
});

test('the link holds only letters that no chat or mail program changes', () => {
  assert.match(packList(list), /^#list=1\.[A-Za-z0-9_-]+\.[0-9a-z]{7}$/);
  const full = Array.from({ length: 20 }, () => ({ ...list[0], name: 'ق'.repeat(40) }));
  assert.ok((url + packList(full)).length < 4000, 'twenty pieces with the longest names');
  assert.equal(readBackup(packList(full)).pieces.length, 20);
});

test('the whole message is read, with anything around the link', () => {
  const link = url + packList(list);
  for (const text of [`My gold\n• ring\n\n${link}`, `[24/12, 10:15] Me: ${link}\n[24/12, 10:16] Me: ok`, `«${link}»`, link.replace('#', '%23')]) {
    assert.deepEqual(plain(readBackup(text).pieces), plain(list), text.slice(0, 30));
  }
  // a mail program broke the link over lines, or left marks in it
  const broken = link.replace(/(.{60})/g, '$1\r\n');
  assert.deepEqual(plain(readBackup(broken).pieces), plain(list));
  assert.deepEqual(plain(readBackup(`${link.slice(0, 80)}\u200b${link.slice(80)}`).pieces), plain(list));
  // two backups in one chat: the last one
  assert.deepEqual(plain(readBackup(`${url}${packList(list.slice(0, 1))}\n${link}`).pieces), plain(list));
});

test('a link that is not whole, or was changed, is never read as a list', () => {
  const link = packList(list);
  for (const n of [1, 3, 8, 9, 40]) assert.deepEqual(readBackup(link.slice(0, -n)), { pieces: null, cut: true }, `${n} letters short`);
  const at = 30, other = link[at] === 'A' ? 'B' : 'A';
  assert.deepEqual(readBackup(link.slice(0, at) + other + link.slice(at + 1)), { pieces: null, cut: true });
  for (const text of ['', null, undefined, 'hello', url, 'أساور 50 جرام']) assert.deepEqual(readBackup(text), { pieces: null, cut: false });
});

test('a piece from a link passes the checks of one typed by hand', () => {
  // a link made by hand, with the right check letters
  const made = (rows) => {
    const body = Buffer.from(JSON.stringify(rows)).toString('base64url');
    let h = 0x811c9dc5;
    for (const c of body) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
    return `#list=1.${body}.${h.toString(36).padStart(7, '0')}`;
  };
  assert.deepEqual(readBackup(made([['a1', 'x', 1, 22]])).pieces, [{ id: 'a1', name: 'x', grams: 1, karat: 22, boughtPrice: null, boughtYm: null }]);
  assert.equal(readBackup(made([['a', 'x', -1, 22], ['b', 'x', 1, 23], ['c', 'x', 9e9, 22], ['d', 'x', 'many', 22], []])).pieces, null);
  // two pieces never share an id, and what is no id is replaced by one
  const ids = readBackup(made([['a', 'x', 1, 22], ['a', 'x', 1, 22], [7, 'x', 1, 22], ['', 'x', 1, 22], ['n'.repeat(41), 'x', 1, 22]])).pieces.map((p) => p.id);
  assert.equal(new Set(ids).size, 5);
  assert.ok(ids.every((id) => typeof id === 'string' && id.length > 0 && id.length <= 40));
  assert.equal(readBackup(made('a text')).pieces, null);
  assert.equal(readBackup(made({ a: 1 })).pieces, null);
  assert.equal(readBackup(made([1, 2])).pieces, null);
  const [p] = readBackup(made([['a', 'n'.repeat(90), 5, 21, null, 5e9, '2999-01']])).pieces;
  assert.equal(p.name.length, 40);
  assert.equal(p.boughtPrice, null); // over the price check's own ceiling
  assert.equal(p.boughtYm, null); // a month that has not come
  assert.equal(readBackup(made(Array.from({ length: 50 }, (_, i) => [`p${i}`, 'x', 1, 22]))).pieces.length, 20);
});

test('restoring adds only what the list does not hold, and never more than it has room for', () => {
  const copy = readBackup(packList(list)).pieces;
  assert.deepEqual(addedBy([], copy), { add: copy, same: 0, left: 0 });
  assert.deepEqual(addedBy(list, copy), { add: [], same: 6, left: 0 });
  const some = addedBy([list[1]], copy);
  assert.equal(some.same, 1);
  assert.deepEqual(plain(some.add), plain(list.filter((p) => p !== list[1])));
  // a piece edited since the backup is known by its id: the list's own version stays, and it is not added twice
  const edited = list.map((p, i) => (i === 0 ? { ...p, grams: 48.5, name: 'أساور' } : p));
  assert.deepEqual(addedBy(edited, copy), { add: [], same: 6, left: 0 });
  // the one that was removed comes back, beside the edited one
  assert.deepEqual(addedBy(edited.slice(0, 5), copy), { add: [list[5]], same: 5, left: 0 });
  // typed again by hand on a new phone: the same piece under another id
  assert.deepEqual(addedBy([{ ...list[2], id: 'typed' }], copy).same, 1);
  // a pair of equal bangles stays a pair
  const pair = readBackup(packList([list[0], { ...list[0], id: 'twin' }])).pieces;
  assert.equal(addedBy([list[0]], pair).add.length, 1);
  assert.equal(addedBy([], pair).add.length, 2);
  // 18 pieces already: two of the six find room
  const many = Array.from({ length: 18 }, (_, i) => validatePiece({ name: `p${i}`, grams: 1 + i, karat: 22 }));
  const full = addedBy(many, copy);
  assert.deepEqual([full.add.length, full.same, full.left], [2, 0, 4]);
});

test('a restored list is written over the latest copy on the phone, and a list that cannot be read is left alone', () => {
  const map = new Map([[PIECES, JSON.stringify([list[0]])]]);
  const storage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
  // another tab saved a piece this one has not seen: it stays
  const result = addPieces(storage, [], readBackup(packList(list)).pieces);
  assert.equal(result.saved, true);
  assert.equal(result.added, 5);
  assert.deepEqual(plain(load(storage).pieces), plain(list));
  map.set(PIECES, '{');
  const kept = addPieces(storage, [list[0]], readBackup(packList(list)).pieces);
  assert.equal(kept.saved, false);
  assert.equal(kept.pieces.length, 6);
  assert.equal(map.get(PIECES), '{');
  assert.equal(addPieces(null, [], list).saved, false);
});

test('the messages count the pieces in both languages', () => {
  assert.equal(t('en', 'restoreAdd', 1), 'Add 1 piece');
  assert.equal(t('en', 'restoreAdd', 3), 'Add 3 pieces');
  assert.deepEqual([1, 2, 3, 11].map((n) => t('ar', 'restoreAdd', n)), ['إضافة قطعة واحدة', 'إضافة قطعتين', 'إضافة 3 قطع', 'إضافة 11 قطعة']);
  assert.deepEqual([1, 2, 3, 11].map((n) => t('ar', 'restored', n)), ['أُضيفت قطعة واحدة من النسخة الاحتياطية.', 'أُضيفت قطعتان من النسخة الاحتياطية.', 'أُضيفت 3 قطع من النسخة الاحتياطية.', 'أُضيفت 11 قطعة من النسخة الاحتياطية.']);
  assert.equal(t('ar', 'restoreLeft', 1), 'تتسع القائمة لـ 20 قطعة، ولا مكان فيها لقطعة واحدة من النسخة.');
  assert.equal(t('ar', 'restoreLeft', 4), 'تتسع القائمة لـ 20 قطعة، ولا مكان فيها لـ 4 قطع من النسخة.');
  assert.equal(t('en', 'restoreLeft', 1), 'The list holds 20 pieces, so 1 from the backup does not fit.');
  assert.equal(t('en', 'restoreSame', 2), '2 of them are already in the list and will not be added again.');
});

test('a piece reads in one line, and a name in the other language keeps its place', () => {
  const app = (lang) => ({ state: { lang }, t: (key, ...args) => t(lang, key, ...args) });
  assert.equal(pieceLine(app('ar'), list[0], true), 'أساور العرس 💍: 50 جراماً، عيار 21، سعر الشراء 1,200 ريال (مارس 2019)');
  assert.equal(pieceLine(app('en'), list[0], false), '\u2068أساور العرس 💍\u2069: 50 grams, 21 karat');
  assert.equal(pieceLine(app('en'), list[3], false), 'Ring: 4 grams, 24 karat, Jewellery');
  assert.equal(pieceLine(app('ar'), list[1], false), 'قطعة ذهب: 38.255 جرام، عيار 22');
});

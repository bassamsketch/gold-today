import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lastClose, compareClose } from '../app/js/history.js';

test('lastClose uses the session date and hides stale data', () => {
  const daily = [{ d: '2026-11-23', c: 3600 }, { d: '2026-11-24', c: 3556.37 }, { d: '2026-11-25', c: 3520 }];
  assert.equal(lastClose(daily, new Date('2026-11-25T10:00:00Z')).d, '2026-11-24');
  assert.equal(lastClose(daily, new Date('2026-11-25T22:00:00Z')).d, '2026-11-25');
  assert.equal(lastClose([{ d: '2026-11-19', c: 3700 }], new Date('2026-11-25T10:00:00Z')), null);
});

test('lastClose accepts Friday as yesterday on Monday', () => {
  assert.equal(lastClose([{ d: '2026-11-27', c: 3500 }], new Date('2026-11-30T10:00:00Z')).d, '2026-11-27');
});

test('the change line compares with the close before the price, and says when that was', () => {
  const muscat = (s) => Date.parse(s) - 4 * 3600e3;
  const daily = [{ d: '2026-11-26', c: 3500 }, { d: '2026-11-27', c: 3450 }, { d: '2026-11-30', c: 3470 }];
  // Saturday: Friday's last price against Thursday's close, which was not yesterday
  assert.deepEqual(compareClose(daily, Date.parse('2026-11-27T20:59:00Z'), muscat('2026-11-28T10:00:00Z')), { d: '2026-11-26', c: 3500, yesterday: false });
  // winter: Friday trades until 22:00 UTC, so its last price at 21:59 is still Friday's, against Thursday (TD2)
  assert.deepEqual(compareClose(daily, Date.parse('2026-11-27T21:59:00Z'), muscat('2026-11-29T10:00:00Z')), { d: '2026-11-26', c: 3500, yesterday: false });
  // the feed keeps moving its time on during the weekend (04:59 UTC on Saturday 28 Nov, price frozen at Friday's),
  // so a weekend time still means Friday's last price, against Thursday, not against Friday's own close
  assert.deepEqual(compareClose(daily.slice(0, 2), Date.parse('2026-11-28T04:59:21Z'), muscat('2026-11-28T10:00:00Z')), { d: '2026-11-26', c: 3500, yesterday: false });
  assert.deepEqual(compareClose(daily.slice(0, 2), Date.parse('2026-11-29T22:30:00Z'), muscat('2026-11-29T22:30:00Z')), { d: '2026-11-26', c: 3500, yesterday: false }); // Sunday before the 23:00 reopening
  // Monday: the live price against Friday's close
  assert.deepEqual(compareClose(daily.slice(0, 2), muscat('2026-11-30T10:00:00Z'), muscat('2026-11-30T10:00:00Z')), { d: '2026-11-27', c: 3450, yesterday: false });
  assert.deepEqual(compareClose(daily.slice(0, 2), Date.parse('2026-11-29T23:05:00Z'), Date.parse('2026-11-29T23:05:00Z')), { d: '2026-11-27', c: 3450, yesterday: false }); // Sunday after the reopening
  // Tuesday: against Monday's close, yesterday
  assert.deepEqual(compareClose(daily, muscat('2026-12-01T10:00:00Z'), muscat('2026-12-01T10:00:00Z')), { d: '2026-11-30', c: 3470, yesterday: true });
  assert.equal(compareClose([], Date.now(), Date.now()), null);
});



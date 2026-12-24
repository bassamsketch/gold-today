// The daily check that tells the owner when a feed has stopped (scripts/data-status.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alarms, statusOf } from '../scripts/data-status.mjs';

const now = Date.parse('2026-12-24T05:23:00Z');
const good = { rates: '2026-12-24', shoprates: '2026-12-24', news: '2026-12-22', forecasts: '2026-12-01' };

test('no alarm while every feed is arriving', () => {
  assert.deepEqual(alarms(good, now), []);
  // Monday 4 January: a holiday Friday and a weekend are not a stopped feed
  assert.deepEqual(alarms({ rates: '2027-01-01', shoprates: '2027-01-02', news: '2026-12-30', forecasts: '2027-01-01' }, Date.parse('2027-01-04T05:23:00Z')), []);
});

test('each stopped feed is named in one sentence', () => {
  assert.deepEqual(alarms({ ...good, news: '2026-12-17' }, now), ['The daily news line has not been updated since 2026-12-17.']); // 18, 21, 22, 23 December have none
  assert.deepEqual(alarms({ ...good, news: '2026-12-18' }, now), []); // three trading days: one more to go
  assert.deepEqual(alarms({ ...good, shoprates: '2026-12-18' }, now), ["The Oman shops' gram rates have not been updated since 2026-12-18."]);
  assert.deepEqual(alarms({ ...good, forecasts: '2026-11-10' }, now), ['The bank forecasts have not been updated since 2026-11-10.']);
  assert.match(alarms({ ...good, rates: undefined }, now)[0], /cannot be read/);
});

test('the warning in the daily job allows a weekend and a holiday', () => {
  assert.equal(statusOf('2026-12-24', now), 'ok');
  assert.equal(statusOf('2026-12-21', now), 'ok');
  assert.equal(statusOf('2026-12-20', now), 'update overdue');
  assert.equal(statusOf('2026-12-25', now), 'future date');
  assert.equal(statusOf('soon', now), 'missing date');
});

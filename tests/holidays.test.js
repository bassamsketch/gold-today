// Christmas Day 2026 and New Year's Day 2027 are Fridays: gold does not trade from Thursday night to Monday dawn in Muscat.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isTradingDay, isMarketClosed, closedDay, reopenDay, closedSince, liveStatus } from '../app/js/time.js';
import { prevTradingDay, priceSession, lastClose, daysMissed } from '../app/js/history.js';
import { bestPrice } from '../app/js/insights.js';
import { dayStory } from '../app/js/story.js';
import { missingCloseDays } from '../scripts/append-close.mjs';
import { aboutGold } from '../scripts/gold-news.mjs';

const T = (iso) => Date.parse(iso), at = (iso) => new Date(iso);
const daily = [{ d: '2026-12-17', c: 3704.61 }, { d: '2026-12-18', c: 3647.18 }, { d: '2026-12-21', c: 3617.63 }, { d: '2026-12-22', c: 3599.94 }, { d: '2026-12-23', c: 3619.81 }, { d: '2026-12-24', c: 3625 }];

test('gold trades on weekdays except New Year, Good Friday and Christmas', () => {
  for (const d of ['2026-12-25', '2027-01-01', '2027-03-26', '2026-12-26', '2026-12-27']) assert.equal(isTradingDay(d), false, d);
  for (const d of ['2026-12-24', '2026-12-28', '2026-11-26', '2026-12-31', '2027-03-29']) assert.equal(isTradingDay(d), true, d);
});

test('Christmas on a Friday closes the market from Thursday night to Sunday night', () => {
  assert.equal(isMarketClosed(at('2026-12-24T21:59:00Z')), false);
  for (const t of ['2026-12-24T22:00:00Z', '2026-12-25T08:00:00Z', '2026-12-26T08:00:00Z', '2026-12-27T22:59:00Z']) assert.equal(isMarketClosed(at(t)), true, t);
  assert.equal(isMarketClosed(at('2026-12-27T23:00:00Z')), false);
  assert.equal(closedDay(T('2026-12-25T08:00:00Z')), '2026-12-24');
  assert.equal(closedSince(T('2026-12-26T08:00:00Z')), T('2026-12-24T22:00:00Z'));
  assert.equal(reopenDay(T('2026-12-25T08:00:00Z')), '2026-12-28');
});

test('Christmas on a Thursday closes one day, and trading is back that night', () => {
  assert.equal(isMarketClosed(at('2025-12-25T10:00:00Z')), true);
  assert.equal(isMarketClosed(at('2025-12-25T22:30:00Z')), true);
  assert.equal(isMarketClosed(at('2025-12-25T23:05:00Z')), false);
  assert.equal(reopenDay(T('2025-12-25T10:00:00Z')), '2025-12-26');
  assert.equal(closedDay(T('2025-12-27T10:00:00Z')), '2025-12-26', 'then the weekend');
});

test('on Christmas Day the page keeps Thursday, whatever the feed answers', () => {
  const now = T('2026-12-25T08:00:00Z'), feed = { usd: 3641.2, updatedAt: now - 5000 };
  const bp = bestPrice(feed, daily, now);
  assert.equal(bp.usd, 3625);
  assert.equal(liveStatus({ price: bp.usd, updatedAt: bp.at, now }), 'closed');
  assert.equal(priceSession(now), '2026-12-24');
  const s = dayStory({ daily, usd: 3625, at: T('2026-12-24T12:00:00Z'), now });
  assert.equal(s.day, '2026-12-24');
  assert.equal(s.verdict, 'rise');
  assert.ok(!s.days.some((x) => x.d === '2026-12-25'));
});

test('the Monday after a holiday Friday is compared with Thursday, with its headline and its days', () => {
  assert.equal(prevTradingDay('2026-12-28'), '2026-12-24');
  assert.equal(daysMissed('2026-12-24', '2026-12-28'), 0);
  const now = T('2026-12-28T08:00:00Z'), s = dayStory({ daily, usd: 3650, at: now, now });
  assert.deepEqual(s.ref, { d: '2026-12-24', c: 3625, yesterday: false });
  assert.equal(s.verdict, 'rise');
  assert.deepEqual(s.days.map((x) => x.d), ['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-28']);
});

test('a Tuesday whose Monday close is late is compared with Friday; three missing days are too many', () => {
  const upTo = (d) => daily.filter((x) => x.d <= d);
  assert.equal(lastClose(upTo('2026-12-18'), at('2026-12-22T08:00:00Z')).d, '2026-12-18');
  assert.equal(lastClose(upTo('2026-12-18'), at('2026-12-23T08:00:00Z')).d, '2026-12-18');
  assert.equal(lastClose(upTo('2026-12-18'), at('2026-12-24T08:00:00Z')), null);
});

test('no close is looked for on a holiday, so a missing file cannot raise the alarm', () => {
  assert.deepEqual(missingCloseDays({ daily }, at('2026-12-28T01:00:00Z')), []);
});

test("Kitco's end-of-day report counts when its title says precious metals", () => {
  assert.equal(aboutGold({ title: 'Precious metals recover as Wall Street rallies – Kitco PM Report', url: 'https://x', text: 'Spot gold rose' }), true);
  assert.equal(aboutGold({ title: 'Precious metals refiner opens a plant', url: 'https://x', text: 'Platinum' }), false);
});

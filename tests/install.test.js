import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tipLines, opensItself } from '../app/js/install.js';
import { reloadsForNewVersion } from '../app/js/install.js';
import { STRINGS } from '../app/js/i18n.js';

test('the tip shows one line about the browser\'s box when the button can open it', () => {
  assert.deepEqual(tipLines({ ios: false, android: true, canPrompt: true }), ['installNext']);
  assert.deepEqual(tipLines({ ios: false, android: false, canPrompt: true }), ['installNext']);
});

test('without the browser\'s box, each phone gets its own menu steps', () => {
  assert.deepEqual(tipLines({ ios: true, android: false, canPrompt: false }), ['installIos']);
  assert.deepEqual(tipLines({ ios: false, android: true, canPrompt: false }), ['installAndroid']);
  assert.deepEqual(tipLines({ ios: false, android: false, canPrompt: false }), ['installIos', 'installAndroid']);
});

test('an iPhone with saved pieces also reads that the app on the home screen starts with an empty list', () => {
  assert.deepEqual(tipLines({ ios: true, android: false, canPrompt: false, pieces: 3 }), ['installIos', 'installIosList']);
  assert.deepEqual(tipLines({ ios: true, android: false, canPrompt: false, pieces: 0 }), ['installIos']);
  assert.deepEqual(tipLines({ ios: false, android: true, canPrompt: false, pieces: 3 }), ['installAndroid']); // Chrome keeps one list for both
  for (const lang of ['ar', 'en']) assert.ok(STRINGS[lang].installIosList, lang);
});

test('Android opens the tip on its own only once the browser offers its install box', () => {
  const phone = { ios: false, android: true, standalone: false, tips: {} };
  assert.equal(opensItself({ ...phone, canPrompt: false }), false);
  assert.equal(opensItself({ ...phone, canPrompt: true }), true);
});

test('people who closed the old menu steps see the one-tap button once', () => {
  const phone = { ios: false, android: true, standalone: false, canPrompt: true };
  assert.equal(opensItself({ ...phone, tips: { install: true } }), true);
  assert.equal(opensItself({ ...phone, tips: { install: true, installApp: true } }), false);
});

test('iPhones keep their steps, computers wait to be asked, and an installed app shows nothing', () => {
  assert.equal(opensItself({ ios: true, android: false, standalone: false, canPrompt: false, tips: {} }), true);
  assert.equal(opensItself({ ios: true, android: false, standalone: false, canPrompt: false, tips: { install: true } }), false);
  assert.equal(opensItself({ ios: false, android: false, standalone: false, canPrompt: true, tips: {} }), false);
  assert.equal(opensItself({ ios: false, android: true, standalone: true, canPrompt: true, tips: {} }), false);
});

test('a new release reloads the page once, and never interrupts typing or a first visit', () => {
  const now = Date.parse('2026-11-29T12:00:00Z');
  assert.equal(reloadsForNewVersion({ had: true, busy: false, lastAt: 0, now }), true);
  assert.equal(reloadsForNewVersion({ had: false, busy: false, lastAt: 0, now }), false); // first visit: already the newest
  assert.equal(reloadsForNewVersion({ had: true, busy: true, lastAt: 0, now }), false); // a weight is typed, or a sheet is open
  assert.equal(reloadsForNewVersion({ had: true, busy: false, lastAt: now - 5e3, now }), false); // no reload loop
  assert.equal(reloadsForNewVersion({ had: true, busy: false, lastAt: now - 120e3, now }), true);
});

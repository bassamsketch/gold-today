import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const TYPES = { js: 'application/javascript; charset=utf-8', json: 'application/json; charset=utf-8', html: 'text/html; charset=utf-8', woff2: 'font/woff2', css: 'text/css; charset=utf-8', webmanifest: 'application/manifest+json', webp: 'image/webp', png: 'image/png' };
const typeOf = (url) => TYPES[/\.([a-z0-9]+)$/.exec(url)?.[1]] || TYPES.html;
/** A response as GitHub Pages sends it: 200 with the content type of the file's name, unless told otherwise. */
const served = (body, url, { status = 200, type = typeOf(url) } = {}) => new Response(body, { status, headers: { 'content-type': type } });
const urlOf = (req) => (typeof req === 'string' ? req : req.url);

// Load app/sw.js with a fake service-worker global and a recording cache.
function loadWorker(fetchImpl, cached = {}) {
  const listeners = {}, store = new Map(), waits = [], state = { skipped: false };
  const self = { addEventListener: (type, fn) => { listeners[type] = fn; }, location: { origin: 'https://app.test' }, skipWaiting() { state.skipped = true; }, clients: { claim() {} } };
  const hit = async (req) => { const u = urlOf(req); return u in cached ? served(cached[u], u) : undefined; };
  const cache = { put: async (key, res) => { store.set(urlOf(key), await res.text()); }, match: hit };
  // opening a cache takes real time in a browser, so the page reads the response first
  const caches = { open: () => new Promise((r) => setTimeout(() => r(cache), 5)), keys: async () => [], match: hit };
  // long network timeouts are shortened so the slow-network test runs quickly
  const quickTimers = (fn, ms) => setTimeout(fn, ms > 1000 ? 30 : ms);
  new Function('self', 'caches', 'fetch', 'setTimeout', readFileSync(new URL('../app/sw.js', import.meta.url), 'utf8'))(self, caches, fetchImpl, quickTimers);
  const fire = async (request) => {
    let responded;
    listeners.fetch({ request, respondWith: (p) => { responded = p; }, waitUntil: (p) => waits.push(p) });
    const res = await responded;
    const body = await res.text(); // the page reads the body, as a browser would
    await Promise.allSettled(waits);
    await new Promise((r) => setTimeout(r, 10));
    return body;
  };
  const install = async () => {
    let done;
    listeners.install({ waitUntil: (p) => { done = p; } });
    await done;
  };
  return { store, fire, install, state };
}

const why = { method: 'GET', mode: 'cors', url: 'https://app.test/gold-today/data/why.json' };
const js = { method: 'GET', mode: 'cors', url: 'https://app.test/gold-today/js/main.js' };
const page = { method: 'GET', mode: 'navigate', url: 'https://app.test/gold-today/' };

test('network-first data responses are stored in the cache', async () => {
  const w = loadWorker(async (req) => served('{"date":"new"}', urlOf(req)));
  assert.equal(await w.fire(why), '{"date":"new"}');
  assert.equal(w.store.get(why.url), '{"date":"new"}');
});

test('data is asked for past the browser cache, so the day\'s close and news are not ten minutes behind', async () => {
  let options;
  const w = loadWorker(async (req, init) => { options = init; return served('{}', urlOf(req)); });
  await w.fire(why);
  assert.equal(options.cache, 'no-cache');
});

test('data falls back to the saved copy offline, on a slow network and on an error answer', async () => {
  const saved = { [why.url]: '{"date":"saved"}' };
  assert.equal(await loadWorker(async () => { throw new TypeError('offline'); }, saved).fire(why), '{"date":"saved"}');
  assert.equal(await loadWorker(() => new Promise(() => {}), saved).fire(why), '{"date":"saved"}');
  // a 404 or 503 used to be handed to the page while a good copy sat in the cache (review, 2026-11-29)
  const down = loadWorker(async (req) => served('Service unavailable', urlOf(req), { status: 503 }), saved);
  assert.equal(await down.fire(why), '{"date":"saved"}');
  assert.equal(down.store.has(why.url), false);
});

// A hotel or airport sign-in page answers every address with its own page and 200. It was stored over the app's
// code and data and then served offline (review, 2026-11-29).
test('a sign-in page is never kept in place of the file asked for', async () => {
  const portal = async (req) => served('<html>Sign in to Wi-Fi</html>', urlOf(req), { type: 'text/html' });
  const data = loadWorker(portal, { [why.url]: '{"date":"saved"}' });
  assert.equal(await data.fire(why), '{"date":"saved"}');
  assert.equal(data.store.has(why.url), false);
  const font = { method: 'GET', mode: 'cors', url: 'https://app.test/gold-today/fonts/a.woff2' };
  const fresh = loadWorker(portal);
  await fresh.fire(font);
  assert.equal(fresh.store.has(font.url), false);
  const code = loadWorker(portal); // code missing from the cache: the answer passes through, but is not kept
  await code.fire(js);
  assert.equal(code.store.has(js.url), false);
});

test('only the app page is kept as the offline page', async () => {
  const w = loadWorker(async (req) => served('page', urlOf(req)));
  await w.fire(page);
  assert.equal(w.store.get('./'), 'page');
  const w2 = loadWorker(async (req) => served('{}', urlOf(req)));
  await w2.fire({ method: 'GET', mode: 'navigate', url: why.url });
  assert.equal(w2.store.get('./'), undefined);
});

// The code used to come from the network first, each file with its own 4 s limit and through the browser's
// ten-minute cache, so a slow or cached file could arrive old beside new ones (review, 2026-11-29).
test('the page and its code come from this version\'s cache, so one release never mixes with another', async () => {
  let asked = 0;
  const w = loadWorker(async (req) => { asked++; return served('new code', urlOf(req)); }, { [js.url]: 'this version', './': 'this page' });
  assert.equal(await w.fire(js), 'this version');
  assert.equal(await w.fire(page), 'this page');
  assert.equal(asked, 0);
  // a file this version's cache does not hold comes from the network and is kept
  const first = loadWorker(async (req) => served('fetched', urlOf(req)));
  assert.equal(await first.fire(js), 'fetched');
  assert.equal(first.store.get(js.url), 'fetched');
});

test('fonts and images come from the cache first', async () => {
  const font = { method: 'GET', mode: 'cors', url: 'https://app.test/gold-today/fonts/a.woff2' };
  const w = loadWorker(async (req) => served('net font', urlOf(req)), { [font.url]: 'cached font' });
  assert.equal(await w.fire(font), 'cached font');
});

test('a new version is installed whole or not at all, with code fetched past the browser cache', async () => {
  const asked = [];
  const ok = loadWorker(async (path, init) => { asked.push([path, init?.cache]); return served('x', path === './' ? 'index.html' : path); }, { 'fonts/Almarai-normal-400-arabic.woff2': 'kept font' });
  await ok.install();
  assert.equal(ok.state.skipped, true);
  assert.equal(ok.store.get('js/main.js'), 'x');
  assert.equal(ok.store.get('./'), 'x');
  assert.equal(ok.store.get('fonts/Almarai-normal-400-arabic.woff2'), 'kept font'); // copied, not downloaded again
  assert.ok(asked.every(([, cache]) => cache === 'reload'));
  assert.ok(!asked.some(([path]) => path === 'fonts/Almarai-normal-400-arabic.woff2'));
  // one file missing: the install fails, so the version in use is not replaced by a broken one
  const broken = loadWorker(async (path) => (path === 'js/i18n.js' ? served('Not found', path, { status: 404 }) : served('x', path === './' ? 'index.html' : path)));
  await assert.rejects(broken.install(), /js\/i18n\.js/);
  assert.equal(broken.state.skipped, false);
  // a sign-in page in place of a script fails it too
  const portal = loadWorker(async (path) => served('<html>Sign in</html>', path, { type: 'text/html' }));
  await assert.rejects(portal.install());
});

test('every app module and data file is in the offline precache', async () => {
  const { readdirSync } = await import('node:fs');
  const sw = readFileSync(new URL('../app/sw.js', import.meta.url), 'utf8');
  const walk = (dir, base) => readdirSync(new URL(dir, import.meta.url), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}${e.name}/`, `${base}${e.name}/`) : [`${base}${e.name}`]));
  const files = walk('../app/js/', 'js/').concat(walk('../app/data/', 'data/'), walk('../app/css/', 'css/'));
  for (const f of files) assert.ok(sw.includes(`'${f}'`), `${f} is not precached`);
});

// The page and its code come only from the cache named by VERSION, so a release shipped under an old VERSION
// would never reach a phone (final review, 2026-11-29). VERSION is the fingerprint of the app's files.
test('the worker\'s VERSION is the fingerprint of the app files: run "node scripts/precache.mjs" after changing them', async () => {
  const { releaseVersion } = await import('../scripts/precache.mjs');
  const sw = readFileSync(new URL('../app/sw.js', import.meta.url), 'utf8');
  assert.equal(/const VERSION = '([^']+)';/.exec(sw)?.[1], releaseVersion());
  assert.match(releaseVersion(), /^gold-today-[0-9a-f]{12}$/);
});

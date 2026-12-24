// Offline support (design section 9). The page, its code and its styles are served from this version's own cache,
// filled in one go, so one release never mixes with another. VERSION and PRECACHE are written by
// scripts/precache.mjs, which must run before every release: a test fails when VERSION is not the app's fingerprint.
const VERSION = 'gold-today-790db2b2d671';
const PRECACHE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'css/fonts.css',
  'css/tokens.css',
  'data/forecasts.json',
  'data/history.json',
  'data/news.json',
  'data/places.json',
  'data/rates.json',
  'data/shoprates.json',
  'data/why.json',
  'fonts/Almarai-normal-400-arabic.woff2',
  'fonts/Almarai-normal-400-latin.woff2',
  'fonts/Almarai-normal-700-arabic.woff2',
  'fonts/Almarai-normal-700-latin.woff2',
  'fonts/NotoNaskhArabic-normal-600_700-arabic.woff2',
  'fonts/SourceSerif4-normal-500_600-latin.woff2',
  'icons/gold-180.png',
  'icons/gold-192.png',
  'icons/gold-512.png',
  'icons/gold-maskable-512.png',
  'img/bangles-1200.webp',
  'img/gold-1200.webp',
  'img/hero-1200.webp',
  'js/backup.js',
  'js/calc.js',
  'js/config.js',
  'js/forecast.js',
  'js/gold.js',
  'js/history.js',
  'js/i18n.js',
  'js/insights.js',
  'js/install.js',
  'js/live.js',
  'js/main.js',
  'js/money.js',
  'js/news.js',
  'js/outlook.js',
  'js/plan.js',
  'js/price.js',
  'js/shoprates.js',
  'js/store.js',
  'js/story.js',
  'js/time.js',
  'js/ui/chart.js',
  'js/ui/countup.js',
  'js/ui/currency.js',
  'js/ui/karats.js',
  'js/ui/odometer.js',
  'js/ui/share.js',
  'js/ui/sheet.js',
  'js/views/backup.js',
  'js/views/buysell.js',
  'js/views/future.js',
  'js/views/mygold.js',
  'js/views/plan.js',
  'js/views/today.js',
];

const STATIC = /\/(fonts|img|icons)\//; // never change under the same name
const DATA = /\/data\//; // closes, rates and news change every day without a release
const KIND = { js: 'javascript', css: 'css', json: 'json', webmanifest: 'json', html: 'html', woff2: 'font', webp: 'image', png: 'image' };

// Whether a response is the file that was asked for. A hotel or airport sign-in page answers every address with
// its own page and "200 OK"; kept, it replaced the app's code and data and was then served offline (review,
// 2026-11-29). So a response is kept only when it is not a redirect and its type fits the file's name.
function usable(res, pathname) {
  if (!res || !res.ok || res.redirected) return false;
  const want = KIND[/\.([a-z0-9]+)$/.exec(pathname)?.[1] || 'html'];
  return !want || (res.headers.get('content-type') || '').includes(want);
}

// All or nothing: if one file cannot be fetched, this version is not installed and the one in use stays whole.
// Code and data are fetched past the browser's own ten-minute cache. Fonts, photos and icons are copied from the
// version in use when it has them.
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await Promise.all(PRECACHE.map(async (path) => {
      if (STATIC.test(`/${path}`)) {
        const kept = await caches.match(path);
        if (kept) return cache.put(path, kept);
      }
      const res = await fetch(path, { cache: 'reload' });
      if (!usable(res, path)) throw new Error(`precache: ${path} could not be fetched`);
      return cache.put(path, res);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('gold-today-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const NET_TIMEOUT = 4000;

const keep = (e, key, res) => {
  const copy = res.clone(); // copy now: once the page reads res, it can no longer be cloned
  const put = caches.open(VERSION).then((c) => c.put(key, copy));
  try {
    e.waitUntil(put);
  } catch {
    /* the page was already answered; the copy is still stored */
  }
};

// The page, its code and its styles: this version's cache, which was filled in one go at install. They used to
// come from the network first, each file with its own 4 s limit, so a slow file could arrive old beside new ones.
// A new release is fetched whole by the next version of this worker, and the page then reloads once (install.js).
async function shell(e, req, key, pathname) {
  const hit = await (await caches.open(VERSION)).match(key, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (usable(res, pathname)) keep(e, key, res);
  return res;
}

// Data comes from the network first, past the browser's ten-minute cache. The saved copy answers offline, when the
// network takes longer than 4 s, and when the answer is an error or not the file asked for.
function networkFirst(e, req, pathname) {
  const net = fetch(req.url, { cache: 'no-cache' }).then((res) => {
    if (!usable(res, pathname)) throw new Error(`${pathname}: not the file asked for`);
    keep(e, req, res);
    return res;
  });
  const slow = new Promise((_, reject) => setTimeout(() => reject(new Error('slow network')), NET_TIMEOUT));
  return Promise.race([net, slow]).catch(async () => (await caches.match(req, { ignoreSearch: true })) || net);
}

// Fonts, photos and icons: the cache answers first.
function cacheFirst(e, req, pathname) {
  return caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
    if (usable(res, pathname)) keep(e, req, res);
    return res;
  }));
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // Only same-origin GETs; the live price feed is never cached here (the app keeps the last price itself).
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (STATIC.test(url.pathname)) return e.respondWith(cacheFirst(e, req, url.pathname));
  if (DATA.test(url.pathname)) return e.respondWith(networkFirst(e, req, url.pathname));
  const isPage = req.mode === 'navigate' && /\/(index\.html)?$/.test(url.pathname);
  e.respondWith(shell(e, req, isPage ? './' : req, url.pathname));
});

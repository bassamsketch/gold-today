import { load, save, PIECES, changePiece, addPieces } from './store.js';
import { t } from './i18n.js';
import { syncKarats } from './ui/karats.js';
import { closeOpenSheet } from './ui/sheet.js';
import { effective, fromRials, fmt, decimalsOf } from './money.js';
import { gramPrice } from './price.js';
import { bestPrice } from './insights.js';

const storage = (() => {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
})();

const state = load(storage);
const listeners = new Map();

/** Shared app object handed to every view's mount(app). Events: lang, karat, currency, price, data, view, pieces, layout, installoffer. */
export const app = {
  state,
  data: { history: null, forecasts: null, why: null, news: null, places: null, rates: null, shoprates: null },
  price: { usd: state.last?.usd ?? null, updatedAt: state.last?.updatedAt ?? null, fetchedAt: null },
  startedAt: Date.now(),
  view: 'today',
  on(evt, fn) {
    if (!listeners.has(evt)) listeners.set(evt, []);
    listeners.get(evt).push(fn);
  },
  /** The price every tab shows: the saved live price, or the last daily close when that is newer (TD3, MG1). */
  best() {
    return bestPrice(app.price, app.data.history?.daily, Date.now());
  },
  emit(evt, payload) {
    for (const fn of listeners.get(evt) || []) {
      try { fn(payload); } catch (err) { console.error(evt, err); } // one tab's error must not stop the others (TD4)
    }
  },
  t: (key, ...args) => t(state.lang, key, ...args),
  saved: true, // false when the last save did not reach the phone's storage
  piecesSaved: true,
  /** Add, edit or remove one piece; false when another tab changed it meanwhile. */
  writePiece: async (original, next) => !(await changeList((phone, list) => changePiece(phone, list, original, next))).conflict,
  /** Add the pieces of a backup; how many were new and had room. */
  addPieces: async (incoming) => (await changeList((phone, list) => addPieces(phone, list, incoming))).added,
  persist() {
    const ok = save(state, storage);
    if (ok !== app.saved) {
      app.saved = ok;
      app.emit('saved');
    }
    return ok;
  },
  setLang(lang) {
    state.lang = lang;
    applyLang();
    app.persist();
    app.emit('lang');
  },
  setKarat(k) {
    state.karat = k;
    app.persist();
    app.emit('karat');
  },
  setCurrency(code) {
    state.currency = code;
    app.persist();
    app.emit('currency');
  },
  // the display currency (design 9): rial amounts converted at today's rate; typed amounts stay in rials
  money: {
    get code() { return effective(state.currency, app.data.rates); },
    conv(rials) { return fromRials(rials, app.money.code, app.data.rates); },
    gram(usd, karat) { return app.money.conv(gramPrice(usd, karat)); },
    fmt(value, kind) { return fmt(value, app.money.code, kind); },
    decimals(kind) { return decimalsOf(app.money.code, kind); },
  },
  setView,
  installOffer: null, // the browser's own install box, kept for the install tip's button
  link: '', // the backup link the app was opened with
};

// One change to the saved list, made on its latest copy while no other tab changes it.
async function changeList(change) {
  const update = () => {
    const result = change(app.piecesSaved ? storage : null, state.pieces);
    state.pieces = result.pieces;
    if (!result.conflict) {
      app.piecesSaved = result.saved;
      if (result.saved) app.persist(); // retire the legacy copy
    }
    app.emit('pieces');
    return result;
  };
  if (!navigator.locks?.request) return update();
  try {
    return await navigator.locks.request(PIECES, update);
  } catch (error) {
    if (error.name !== 'SecurityError') throw error;
    return update();
  }
}

window.addEventListener('storage', (event) => {
  if ((event.key === PIECES || event.key == null) && app.piecesSaved) {
    state.pieces = load(storage).pieces;
    app.emit('pieces');
  }
});

// The browser's install box (Chrome, Samsung Internet and Edge) can be offered before the tabs load, so it is
// caught here for the install tip (install.js). Holding it back keeps one offer on screen, in the app's language.
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  app.installOffer = e;
  app.emit('installoffer');
});

function applyLang() {
  const root = document.documentElement;
  root.lang = state.lang;
  root.dir = state.lang === 'ar' ? 'rtl' : 'ltr';
  document.title = app.t('appName');
  document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = app.t(el.dataset.t); });
  document.querySelectorAll('[data-aria]').forEach((el) => el.setAttribute('aria-label', app.t(el.dataset.aria)));
  document.querySelectorAll('[data-ph]').forEach((el) => { el.placeholder = app.t(el.dataset.ph); });
  document.querySelectorAll('[data-k-label]').forEach((el) => { el.textContent = app.t('karatN', el.dataset.kLabel); });
  document.querySelector('[data-lang-toggle]')?.setAttribute('lang', state.lang === 'ar' ? 'en' : 'ar');
  requestAnimationFrame(() => syncKarats(document.getElementById('karats'), state.karat, 'k'));
}

function show(name) {
  app.view = name;
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('on', v.dataset.view === name));
  document.querySelectorAll('.tabbar [data-tab]').forEach((b) => {
    const on = b.dataset.tab === name;
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  window.scrollTo({ top: 0 });
  app.emit('view', name);
}

// Each tab away from Today adds one history entry, so Android's back button returns to Today
// before it leaves the app (QA31). Moving between the other tabs replaces that entry.
function setView(name) {
  if (name === app.view) return;
  if (name === 'today') {
    if (history.state?.view && history.state.view !== 'today') return history.back(); // popstate shows Today
    show('today');
    return;
  }
  if (app.view === 'today') history.pushState({ view: name }, '');
  else history.replaceState({ view: name }, '');
  show(name);
}

window.addEventListener('popstate', (e) => {
  if (closeOpenSheet()) return; // back closes an open sheet first
  const view = e.state?.view || 'today';
  if (view !== app.view) show(view);
});

document.addEventListener('click', (e) => {
  const tab = e.target.closest('[data-tab]');
  if (tab) return setView(tab.dataset.tab);
  if (e.target.closest('[data-lang-toggle]')) app.setLang(state.lang === 'ar' ? 'en' : 'ar');
});

let dataAt = 0;
const dataNames = Object.keys(app.data);
const pending = new Map();
function loadFile(name) {
  if (pending.has(name)) return pending.get(name);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  const job = fetch(`data/${name}.json`, { signal: controller.signal })
    .then((r) => r.ok ? r.json() : null)
    .then((file) => {
      if (file == null) return;
      if (name === 'history' && !(Array.isArray(file.daily) && Array.isArray(file.monthly))) return;
      if (name === 'places' && !Array.isArray(file)) return;
      app.data[name] = file;
      // Render usable prices immediately, even if the directory or news is unavailable.
      if (['history', 'rates', 'shoprates'].includes(name)) app.emit('data');
    })
    .catch(() => {}) // retain the last successfully loaded copy
    .finally(() => { clearTimeout(timer); pending.delete(name); });
  pending.set(name, job);
  return job;
}
async function loadData() {
  await Promise.all(dataNames.map(loadFile));
  dataAt = Date.now();
}
/** The data files kept on the phone from the last visit (sw.js), shown at once while the network answers. */
async function loadSaved() {
  if (!('caches' in window)) return;
  await Promise.all(dataNames.map(async (name) => {
    try {
      const file = await (await caches.match(`data/${name}.json`))?.json();
      if (!file || app.data[name]) return;
      if (name === 'history' && !(Array.isArray(file.daily) && Array.isArray(file.monthly))) return;
      if (name === 'places' && !Array.isArray(file)) return;
      app.data[name] = file;
    } catch { /* the network copy follows */ }
  }));
  if (Object.values(app.data).some(Boolean)) app.emit('data');
}
app.retry = async (...names) => {
  await Promise.all(names.filter((name) => dataNames.includes(name)).map(loadFile));
  app.emit('data');
};

// Arrow keys follow the visual order. Only the checked option is in the Tab order.
document.addEventListener('keydown', (e) => {
  const group = e.target.closest('button[role=radio]')?.closest('[role=radiogroup]');
  if (!group || e.altKey || e.metaKey || e.ctrlKey) return;
  const dir = getComputedStyle(group).direction === 'rtl' ? -1 : 1;
  const step = { ArrowLeft: -dir, ArrowRight: dir, ArrowUp: -1, ArrowDown: 1 }[e.key];
  if (!step && !['Home', 'End'].includes(e.key)) return;
  const buttons = [...group.querySelectorAll('button[role=radio]:enabled')];
  const i = buttons.indexOf(e.target);
  if (i < 0) return;
  e.preventDefault();
  const next = e.key === 'Home' ? buttons[0] : e.key === 'End' ? buttons.at(-1) : buttons[(i + step + buttons.length) % buttons.length];
  next.focus();
  next.click();
});

// An app left open on the home screen for days kept the closes and the news of the day it was opened
// (review, 2026-11-29): back on screen after an hour, the data files are read again.
const DATA_MAX_AGE = 3600e3;
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !app.dataReady || Date.now() - dataAt < DATA_MAX_AGE) return;
  navigator.serviceWorker?.getRegistration?.().then((r) => r?.update()).catch(() => {}); // and look for a new release
  await loadData();
  app.emit('data');
});

const VIEWS = ['./views/today.js', './views/mygold.js', './views/future.js', './views/buysell.js', './views/plan.js', './views/backup.js', './ui/share.js', './ui/currency.js', './install.js'];

// The data and every module load at once (QA35); one broken tab must not stop the others.
async function start() {
  // a backup link (views/backup.js) is taken out of the address first, so the list never stays in it
  app.link = location.hash.startsWith('#list=') ? location.hash : '';
  history.replaceState({ view: 'today' }, '', location.pathname + location.search);
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; // every tab opens at its top (TD7)
  applyLang();
  const data = loadData();
  // Today mounts as soon as its own code is here; the other tabs follow. One broken tab must not stop the others.
  const mountOne = async (path) => {
    try {
      (await import(path)).mount?.(app);
    } catch (err) {
      console.error(path, err);
    }
  };
  const saved = loadSaved();
  await mountOne(VIEWS[0]);
  await Promise.all([saved, ...VIEWS.slice(1).map(mountOne)]);
  await data;
  app.dataReady = true; // the data files have answered, or failed: a tab may now say what is missing
  app.emit('data');
  if (document.fonts) document.fonts.ready.then(() => app.emit('layout'));
}

start();

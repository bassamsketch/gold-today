import { KARATS, TOLA_G } from '../config.js';
import { liveStatus, isMarketClosed, closedDay, reopenDay, closeTime, AHEAD } from '../time.js';
import { muscatDate } from '../history.js';
import { startLive, plausible, steadyPrice } from '../live.js';
import { agoText, lastPriceText, closeDay, newsText, longDay, sinceDay, visitDay, weekdayName, dayMonth } from '../i18n.js';
import { dayStory, compareRefs, chartPoints, noteVisit, lastVisit } from '../story.js';
import { newsByDay, lineAgrees } from '../news.js';
import { shopFor } from '../shoprates.js';
import { sellEstimate } from '../gold.js';
import { odometer } from '../ui/odometer.js';
import { syncKarats } from '../ui/karats.js';

const $ = (id) => document.getElementById(id);
const secsSince = (t) => (Number.isFinite(t) ? Math.max(0, Math.round((Date.now() - t) / 1000)) : 0);
const toNum = (text) => Number(String(text).replace(/,/g, ''));
const DAY = 864e5;
const PERIODS = ['week', 'month', 'year'];
const ARROW = {
  up: '<svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
  flat: '<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>',
};
const arrowOf = (dir) => (dir > 0 ? ARROW.up : dir < 0 ? ARROW.down : ARROW.flat);

/**
 * Today tab (owner, 2026-12-04): the day's story in one card (what gold did, the price, the karat, the change from
 * the close before, the shops' own rate, one line that stands out, the live status), the last five trading days with
 * the reason for the day chosen, the price against a week, a month and a year ago with one drawing, the reader's own
 * two lines, and the price board. The rules are in story.js.
 */
export function mount(app) {
  const el = {
    date: $('story-date'), head: $('story-head'), price: $('price'), unit: $('price-unit'), skel: $('price-skel'), missing: $('price-missing'),
    karats: $('karats'), change: $('change'), changeArrow: $('change-arrow'), changeText: $('change-text'),
    shop: $('shop-line'), shopLabel: $('shop-line-l'), shopValue: $('shop-line-v'), shopSource: $('shop-source'),
    foot: $('story-foot'), standout: $('standout'), standoutText: $('standout-text'),
    status: $('status'), statusText: $('status-text'), statusSep: $('status-sep'), statusGap: $('status-gap'), statusAgo: $('status-ago'),
    daysSec: $('days-sec'), days: $('days'), dayStory: $('day-story'), dayWhen: $('day-when'), dayPrice: $('day-price'), dayText: $('day-text'), daySrc: $('day-src'), daySrcName: $('day-src-name'),
    cmpSec: $('cmp-sec'), cmp: $('cmp'), chart: $('chart'), cmpFx: $('cmp-fx'),
    mine: $('mine'), visitRow: $('visit-row'), visitLabel: $('visit-label'), visitMove: $('visit-move'),
    goldRow: $('gold-row'), goldAbout: $('gold-about'), goldMove: $('gold-move'),
    rows: $('board-rows'), world: $('world'), hero: $('hero'), boardUnit: $('board-unit'),
  };
  // the same price as every other tab: the saved live price, or the last close when that is newer (TD3)
  const best = () => app.best();
  const usd = () => best()?.usd ?? null;
  const has = () => Number.isFinite(usd());
  const fromFeed = () => { const b = best(); return Boolean(b) && b.usd === app.price.usd && b.at === app.price.updatedAt; };
  const shownAt = () => { const at = best()?.at; return Number.isFinite(at) ? at : null; };
  const status = () => liveStatus({
    price: usd(), updatedAt: shownAt(), fetchedAt: fromFeed() ? app.price.fetchedAt ?? null : null, now: Date.now(), startedAt: app.startedAt,
  });
  // A gram of the chosen karat in the display currency, as the page shows it. Every difference on this page is
  // taken between two shown figures, so a reader who subtracts one price from another gets the figure beside them.
  const gramText = (dollars) => app.money.fmt(app.money.gram(dollars, app.state.karat), 'gram');
  const shown = (dollars) => toNum(gramText(dollars));
  const fmtGram = (x) => app.money.fmt(x, 'gram');
  // a difference as text, and which way it goes, judged on the figure shown: 0 when it shows as zero
  const differ = (a, b) => { const text = fmtGram(Math.abs(a - b)); return { text, dir: toNum(text) === 0 ? 0 : Math.sign(a - b) }; };

  el.rows.innerHTML = KARATS.map((k) => `<tr data-row="${k}" tabindex="0"><td>${k}</td><td data-c="1"></td><td data-c="10"></td><td data-c="t"></td></tr>`).join('');
  el.cmp.innerHTML = PERIODS.map((p) => `<button type="button" data-period="${p}" hidden><span class="cmp-v"><span class="cmp-a" aria-hidden="true"></span><span class="cmp-n"></span></span><span class="vh"></span><span class="cmp-w"></span></button>`).join('');

  let shownStory = null; // the story the page shows now, for the status line between price updates
  let pickedDay = null; // the day the reader tapped in the strip; until then the rule below chooses
  let period = 'month'; // the comparison the drawing shows

  /** The story of the price shown (story.js), with the moment it was worked out; null without a price or closes. */
  function story() {
    const daily = app.data.history?.daily;
    if (!has() || !daily?.length) return null;
    const now = Date.now();
    // a feed price is compared from its own time; the last close shown in its place stands for its own day
    const at = fromFeed() ? shownAt() ?? now : Date.parse(`${daily.at(-1).d}T12:00:00Z`);
    const s = dayStory({ daily, usd: usd(), at, now });
    return s && { ...s, now };
  }

  function renderHead(s) {
    const lang = app.state.lang;
    el.date.textContent = longDay(lang, muscatDate(Date.now()));
    // "today" only for a price of today's own trading day; a weekend price says "on Friday"
    const day = s && !s.today ? closeDay(lang, s.day, s.day === muscatDate(s.now - DAY), s.now) : null;
    el.head.textContent = s?.verdict ? app.t('storyHead', s.verdict, day) : app.t('storyPlain');
  }

  function renderPrice(st) {
    el.price.hidden = !has();
    el.unit.hidden = !has();
    el.skel.hidden = has() || st !== 'loading';
    el.missing.hidden = has() || st === 'loading';
    $('retry-price').hidden = el.missing.hidden;
    if (!has()) {
      el.missing.textContent = app.t('none');
      return;
    }
    // the display currency (design 9); pounds in millions, and long prices shrink to fit
    const code = app.money.code;
    const text = gramText(usd());
    el.price.parentElement.classList.toggle('long', text.length > 7);
    odometer(el.price, text);
    el.unit.textContent = app.t('curPerGram', code);
    el.price.setAttribute('aria-label', app.t('priceAria', text, app.state.karat, code));
  }

  function renderStatus(st) {
    const lang = app.state.lang;
    el.status.className = `status ${st}`;
    el.status.hidden = st === 'none'; // the price area already says the price is not available
    let text = '', ago = '';
    if (st === 'live') {
      text = app.t('live');
      ago = agoText(lang, secsSince(app.price.fetchedAt));
    } else if (st === 'recent') {
      ago = agoText(lang, secsSince(fromFeed() ? app.price.fetchedAt ?? app.price.updatedAt : shownAt()));
    } else if (st === 'delayed') {
      text = app.t('delayed');
      // a saved close shown in place of the live price is named by its day; a late live price by its time
      ago = !fromFeed() && shownStory ? app.t('referenceDay', visitDay(lang, shownStory.day, Date.now())) : lastPriceText(lang, shownAt());
    } else if (st === 'closed' || st === 'loading') {
      text = app.t(st, st === 'closed' ? weekdayName(lang, reopenDay(Date.now())) : undefined);
      if (st === 'closed') {
        const day = weekdayName(lang, closedDay(Date.now()));
        const when = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-OM-u-nu-latn' : 'en-GB', {
          weekday: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Muscat',
        }).format(shownAt());
        ago = fromFeed() ? app.t('sessionQuote', day, when) : app.t('referenceDay', day);
      }
    }
    el.statusText.textContent = text;
    el.statusAgo.textContent = ago;
    el.statusSep.hidden = el.statusGap.hidden = !(text && ago);
    el.foot.hidden = el.status.hidden && el.standout.hidden;
  }

  // how far the price is from the close before its own day, in words: cheaper or more, and than which day
  function renderChange(s) {
    const ref = s?.ref;
    el.change.hidden = !ref;
    if (!ref) return;
    const { text, dir } = differ(shown(usd()), shown(ref.c));
    const day = closeDay(app.state.lang, ref.d, ref.yesterday);
    el.changeArrow.innerHTML = arrowOf(dir);
    el.changeText.textContent = dir === 0 ? app.t('same', day) : app.t(dir < 0 ? 'less' : 'more', text, day, app.money.code);
  }

  // The gram rate Oman's shops posted for the karat, beside the world price above it: the number on their boards.
  // While its file is on the way the line keeps its place, so the card does not grow under the reader's eyes.
  function renderShop() {
    const lang = app.state.lang, now = Date.now(), code = app.money.code;
    const shop = shopFor(app.data.shoprates, app.state.karat, now);
    const waiting = !app.data.shoprates && !app.dataReady;
    el.shop.hidden = !shop && !waiting;
    el.shopSource.hidden = !shop;
    el.shopLabel.textContent = shop ? app.t('shopLine', shop.asOf === muscatDate(now) ? shop.slot ?? 'today' : null, visitDay(lang, shop.asOf, now)) : '';
    el.shopValue.textContent = shop ? `${fmtGram(app.money.conv(shop.posted))} ${app.t('curUnit', code)}` : '\u00a0';
    if (shop) el.shopSource.textContent = app.t('shopSource', shop.source, dayMonth(lang, shop.asOf));
  }

  function renderStandout(s) {
    const st = s?.standout;
    el.standout.hidden = !st;
    if (!st) return;
    const since = st.since ? sinceDay(app.state.lang, st.since, s.now) : null;
    el.standoutText.textContent = st.kind === 'run' ? app.t('stRun', st.up, st.days)
      : st.kind === 'big' ? app.t('stBig', st.up, since) : app.t('stLevel', st.kind === 'high', since);
  }

  // The strip of days. Each tile: the day, an arrow, and the change from the day before. Under it, the day chosen:
  // its date, its price, and its news line when one was saved and does not contradict the day's change.
  function renderDays(s) {
    const days = s?.days ?? [];
    el.daysSec.hidden = !days.length;
    if (!days.length) return;
    const lang = app.state.lang, code = app.money.code, today = muscatDate(s.now);
    const lines = newsByDay(app.data.news, app.data.why);
    const tiles = days.map((x) => {
      const d = differ(shown(x.c), shown(x.c - x.change));
      const line = lines[x.d];
      return { d: x.d, c: x.c, text: d.text, dir: d.dir, line: line && newsText(line, lang) != null && lineAgrees(line, d.dir) ? line : null };
    });
    // the day shown first: the last one when it has a line, else the one before it when that has one
    const last = tiles.at(-1), before = tiles.at(-2);
    const first = last.line || !before?.line ? last.d : before.d;
    const chosen = tiles.find((x) => x.d === pickedDay) || tiles.find((x) => x.d === first);
    const key = `${tiles.map((x) => x.d).join()}`;
    if (el.days.dataset.key !== key) { // new days: new tiles; otherwise the tiles stay, so a tap is never lost
      el.days.dataset.key = key;
      el.days.innerHTML = tiles.map((x) => `<button type="button" data-day="${x.d}"><span class="vh"></span><span class="day-n" aria-hidden="true"></span><span class="arrow" aria-hidden="true"></span><span class="day-v" aria-hidden="true"></span></button>`).join('');
    }
    tiles.forEach((x, i) => {
      const b = el.days.children[i], on = x === chosen;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
      // a screen reader hears the day's full name and which way the price went; the eye gets the short name and an arrow
      const [heard, name, arrow, value] = b.children;
      heard.textContent = app.t('dayAria', x.d === today ? app.t('dayToday') : weekdayName(lang, x.d), x.text, x.dir, code);
      name.textContent = x.d === today ? app.t('dayToday') : weekdayName(lang, x.d, true);
      arrow.innerHTML = arrowOf(x.dir);
      value.textContent = x.text;
    });
    // the card above already shows the price of its own day: that day's panel appears with a line, or on a tap
    const own = chosen.d === s.day;
    el.dayStory.hidden = own && !chosen.line && pickedDay !== chosen.d;
    if (el.dayStory.hidden) return;
    el.dayStory.classList.toggle('bare', !chosen.line);
    // Label historical snapshots by day. An archived reference need not be the exact market close.
    const name = longDay(lang, chosen.d);
    el.dayWhen.textContent = chosen.d === muscatDate(s.now - DAY) ? app.t('dayYesterday', name) : name;
    const moving = own && fromFeed() && !isMarketClosed(new Date(s.now));
    el.dayPrice.textContent = own && chosen.line ? '' : app.t(moving ? 'dayNow' : 'snapshotPrice', gramText(chosen.c), code);
    el.dayText.hidden = el.daySrc.hidden = !chosen.line;
    if (!chosen.line) return;
    el.dayText.textContent = newsText(chosen.line, lang);
    el.daySrcName.textContent = chosen.line.source;
    el.daySrc.href = chosen.line.url;
  }

  // The price against the same day a week, a month and a year ago: the closes the Outlook tab's moves use too.
  function renderCompare(s) {
    const refs = s ? compareRefs(app.data.history?.daily, s.day) : null;
    const open = refs ? PERIODS.filter((p) => refs[p]) : [];
    el.cmpSec.hidden = !open.length;
    if (!open.length) return;
    const code = app.money.code;
    $('cmp-title').textContent = app.t('compareWith', s.today ? app.t('dayToday') : visitDay(app.state.lang, s.day, s.now));
    $('cmp-ref').textContent = `${gramText(usd())} ${app.t('curPerGram', code)} · ${app.t('karatN', app.state.karat)}`;
    const drawn = open.includes(period) ? period : open.includes('month') ? 'month' : open[0];
    for (const b of el.cmp.children) {
      const p = b.dataset.period;
      b.hidden = !refs[p];
      if (!refs[p]) continue;
      const { text, dir } = differ(shown(usd()), shown(refs[p].c));
      const word = app.t('cmpWord', p, dir);
      b.classList.toggle('on', p === drawn);
      b.setAttribute('aria-pressed', String(p === drawn));
      b.querySelector('.vh').textContent = ` ${app.t('curUnit', code)} `; // heard, not shown: the line above the tiles names it
      b.querySelector('.cmp-v').classList.toggle('long', text.length > 6);
      b.querySelector('.cmp-a').innerHTML = arrowOf(dir);
      b.querySelector('.cmp-n').textContent = text;
      b.querySelector('.cmp-w').textContent = word;
    }
    el.cmpFx.hidden = !['EUR', 'LBP'].includes(code); // earlier prices at today's rate, as My gold says (MG4)
    renderChart(s, drawn, refs[drawn]);
  }

  // One drawing: the price from the close of the period chosen to the price shown. Its two ends carry the two
  // prices the tile's figure is the difference of, and the highest and lowest days between them are named.
  function renderChart(s, p, ref) {
    // time runs left to right in both languages, as on the Outlook tab: mirrored, a fall read as a rise (review)
    const lang = app.state.lang, rtl = lang === 'ar';
    const pts = chartPoints(app.data.history?.daily, ref, s.day, usd()).map((x) => ({ d: x.d, v: shown(x.c) }));
    if (pts.length < 2) return el.chart.replaceChildren();
    const W = 346, H = 196, T = 30, B = 62, L = 8, R = 8, BASE = H - 34;
    const lo = pts.reduce((a, b) => (b.v < a.v ? b : a)), hi = pts.reduce((a, b) => (b.v > a.v ? b : a));
    const X = (i) => L + (i / (pts.length - 1)) * (W - L - R);
    const Y = (v) => T + (1 - (v - lo.v) / ((hi.v - lo.v) || 1)) * (H - T - B);
    const xy = pts.map((pt, i) => [X(i), Y(pt.v)]);
    const line = xy.map(([x, y], i) => {
      if (!i) return `M${x.toFixed(1)},${y.toFixed(1)}`;
      const [x0, y0] = xy[i - 1], mx = ((x0 + x) / 2).toFixed(1);
      return `C${mx},${y0.toFixed(1)} ${mx},${y.toFixed(1)} ${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
    const first = xy[0], last = xy.at(-1);
    // text grows away from the nearer edge; SVG's start and end swap in a right-to-left page
    const anchor = (x) => { const a = x < 110 ? 'start' : x > W - 110 ? 'end' : 'middle'; return rtl && a !== 'middle' ? (a === 'start' ? 'end' : 'start') : a; };
    const mark = (pt, word, above) => {
      const i = pts.indexOf(pt);
      if (i === 0 || i === pts.length - 1) return ''; // an end is already named below
      const [x, y] = xy[i];
      const tx = Math.abs(x - last[0]) < 40 ? x - 16 : x; // clear of today's dot
      return `<circle class="pt" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"/><text x="${tx.toFixed(1)}" y="${(above ? y - 11 : y + 21).toFixed(1)}" text-anchor="${anchor(tx)}"><tspan class="b">${word} <tspan class="n">${fmtGram(pt.v)}</tspan></tspan> · ${dayMonth(lang, pt.d)}</text>`;
    };
    const end = ([x], word, value) => `<text x="${x.toFixed(1)}" y="${H - 9}" text-anchor="${anchor(x)}"><tspan class="b">${word}</tspan> · <tspan class="n">${value}</tspan></text>`;
    const nowWord = s.today ? app.t('dayToday') : weekdayName(lang, s.day);
    const heard = [app.t('chartAria', p), `${app.t('cmpAgo', p)} ${fmtGram(pts[0].v)}`, `${nowWord} ${fmtGram(pts.at(-1).v)}`,
      `${app.t('chartHi')} ${fmtGram(hi.v)} (${dayMonth(lang, hi.d)})`, `${app.t('chartLo')} ${fmtGram(lo.v)} (${dayMonth(lang, lo.d)})`].join(app.t('listSep'));
    el.chart.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${heard}">
      <line class="base" x1="0" x2="${W}" y1="${BASE}" y2="${BASE}"/>
      <path class="area" d="${line} L${last[0].toFixed(1)},${BASE} L${first[0].toFixed(1)},${BASE} Z"/><path class="line" d="${line}"/>
      ${mark(hi, app.t('chartHi'), true)}${mark(lo, app.t('chartLo'), false)}
      <circle class="pt" cx="${first[0].toFixed(1)}" cy="${first[1].toFixed(1)}" r="4"/><circle class="now" cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="6.5"/>
      ${end(first, app.t('cmpAgo', p), fmtGram(pts[0].v))}${end(last, nowWord, fmtGram(pts.at(-1).v))}
    </svg>`;
  }

  // The reader's own two lines: the price since their last visit, and what their saved gold would fetch.
  function renderMine(s) {
    const lang = app.state.lang, code = app.money.code, now = Date.now();
    const seen = s ? lastVisit(app.state.visits, muscatDate(now), s.ref?.d ?? null) : null;
    el.visitRow.hidden = !seen;
    if (seen) {
      const { text, dir } = differ(shown(usd()), shown(seen.usd));
      el.visitLabel.textContent = app.t('visitLabel', visitDay(lang, seen.d, now));
      el.visitMove.textContent = app.t('visitMove', text, dir, code);
    }
    // the My gold tab's own estimate (gold.js), as a whole figure in the display currency
    const est = has() && app.state.pieces.length ? sellEstimate(app.state.pieces, usd()) : null;
    el.goldRow.hidden = !est;
    if (est) {
      const total = (rials) => toNum(app.money.fmt(app.money.conv(rials), 'total'));
      el.goldAbout.textContent = app.t('goldAbout', app.money.conv(est.mid), code);
      const ref = s?.ref;
      const diff = ref ? total(est.mid) - total(sellEstimate(app.state.pieces, ref.c).mid) : 0;
      el.goldMove.hidden = !diff;
      if (diff) el.goldMove.textContent = app.t('goldMove', Math.abs(diff), Math.sign(diff), closeDay(lang, ref.d, ref.yesterday), code);
    }
    el.mine.hidden = !seen && !est;
  }

  // The phone keeps the last price seen on each of the last two days the app was opened (story.js, noteVisit).
  function recordVisit() {
    if (!has()) return;
    const next = noteVisit(app.state.visits, muscatDate(Date.now()), usd());
    if (next === app.state.visits) return;
    const newDay = next.at(-1).d !== app.state.visits?.at(-1)?.d;
    app.state.visits = next;
    if (newDay) app.persist(); // the day's later prices are saved with each price update
  }

  function renderBoard() {
    el.boardUnit.textContent = app.t('boardIn', app.money.code);
    el.rows.querySelectorAll('tr').forEach((tr) => {
      const k = Number(tr.dataset.row);
      const on = k === app.state.karat;
      tr.classList.toggle('on', on);
      if (on) tr.setAttribute('aria-current', 'true');
      else tr.removeAttribute('aria-current');
      const g = has() ? app.money.gram(usd(), k) : null;
      // three decimals for rials, as they have 1,000 baisa (QA44); each display currency its own (design 9)
      tr.querySelector('[data-c="1"]').textContent = g == null ? '–' : app.money.fmt(g, 'gram');
      tr.querySelector('[data-c="10"]').textContent = g == null ? '–' : app.money.fmt(g * 10, 'gram');
      tr.querySelector('[data-c="t"]').textContent = g == null ? '–' : app.money.fmt(g * TOLA_G, 'gram');
    });
  }

  function renderAll() {
    const st = status(), s = story();
    shownStory = s;
    renderHead(s);
    renderPrice(st);
    renderChange(s);
    renderShop();
    renderStandout(s);
    renderStatus(st);
    renderDays(s);
    renderCompare(s);
    renderMine(s);
    renderBoard();
    el.world.textContent = has() ? app.t('world', usd()) : '';
    syncKarats(el.karats, app.state.karat, 'k');
    recordVisit();
    // the first full picture is here (or the files have failed): show the rest of the page
    if (s || app.dataReady) document.querySelector('[data-view=today]').classList.remove('waiting');
  }

  // The status line updates every 10 s, not every second (QA45).
  const tick = () => {
    const st = status();
    if (!has()) renderPrice(st);
    renderStatus(st);
  };

  el.karats.addEventListener('click', (e) => {
    const b = e.target.closest('[data-k]');
    if (b) app.setKarat(Number(b.dataset.k));
  });
  el.days.addEventListener('click', (e) => {
    const b = e.target.closest('[data-day]');
    if (!b) return;
    pickedDay = b.dataset.day;
    renderDays(story());
  });
  el.cmp.addEventListener('click', (e) => {
    const b = e.target.closest('[data-period]');
    if (!b) return;
    period = b.dataset.period;
    renderCompare(story());
  });
  el.goldRow.addEventListener('click', () => app.setView('gold'));
  el.rows.addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-row]');
    if (tr) app.setKarat(Number(tr.dataset.row));
  });
  el.rows.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('tr[data-row]')) {
      e.preventDefault();
      app.setKarat(Number(e.target.dataset.row));
    }
  });
  ['karat', 'lang', 'data', 'price', 'currency', 'pieces'].forEach((evt) => app.on(evt, renderAll));

  // The hero's slow zoom and sheen pause while the photo is off screen (QA35).
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => el.hero.classList.toggle('off', !e.isIntersecting)).observe(el.hero);
  }

  let live = null;
  const onPrice = (next) => {
    const now = Date.now(), last = app.data.history?.daily?.at(-1);
    // a price that cannot be a gold price is dropped: the last good one stays and ages into "delayed"
    if (next.updatedAt - now > AHEAD || !plausible(next.usd, { close: last?.c ?? null, closeAt: last ? closeTime(last.d) : null, now })) return;
    const p = steadyPrice(app.state.last, next, now); // one figure while trading is shut
    app.price = { ...p, fetchedAt: now };
    app.state.last = { usd: p.usd, updatedAt: p.updatedAt };
    app.persist();
    app.emit('price');
  };
  const startPolling = () => {
    live?.stop();
    live = startLive({ onPrice });
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return live?.stop();
    // back on screen: say we are fetching until the first answer, instead of flashing "delayed"
    app.price = { ...app.price, fetchedAt: null };
    app.startedAt = Date.now();
    tick();
    startPolling();
  });
  $('retry-price').addEventListener('click', () => {
    app.startedAt = Date.now();
    tick();
    startPolling();
    app.retry('history');
    setTimeout(tick, 8200);
  });
  setInterval(tick, 10000);
  setTimeout(tick, 8200); // the first-visit placeholder gives way to the message at 8 s
  renderAll();
  startPolling();
}

import { bankView, sideOf, forecastRecord, fallNow, fallsSummary, keptOdds, risingOdds, earlierPrices, gap, scaleAt } from '../outlook.js';
import { recordHigh, pastFalls, priceDay, bestPrice, historyWindow, recordX, buyingComparison } from '../insights.js';
import { muscatDate } from '../history.js';
import { dayMonthYear, monthYear, durationText, longDay, lastPriceText } from '../i18n.js';
import { formatNum } from '../price.js';
import { drawHistory } from '../ui/chart.js';
import { validRates } from '../money.js';
import { openSheet, closeOnBackdrop } from '../ui/sheet.js';
import { syncKarats, setKaratText } from '../ui/karats.js';

const $ = (id) => document.getElementById(id);
const DATA = 'gold-api.com, OANDA (TradingView), World Bank (freegoldapi.com), LBMA';
const SEGS = ['now', 'banks', 'past'];
const make = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const pct = (x) => Math.round(Math.abs(x) * 100);

// Latin names inside Arabic text are isolated, so brackets and full stops stay in place (QA6).
function latin(text) {
  const b = make('bdi', null, text);
  b.lang = 'en';
  b.dir = 'ltr';
  return b;
}

// A figure with its decimals a size smaller: "46" and ".3".
function figure(el, text) {
  const [whole, dec] = text.split('.');
  el.replaceChildren(whole, ...(dec == null ? [] : [make('small', null, `.${dec}`)]));
}

/**
 * Outlook tab (owner, 2026-12-04): one question at a time. Three buttons choose the price now, the banks' forecasts
 * or what happened before, and each screen says what its figures mean when buying, selling or keeping. Facts only:
 * the page never says to buy or to sell.
 */
export function mount(app) {
  const el = {
    body: $('o-body'), noData: $('f-nodata'), karats: $('future-karats'), seg: $('o-seg'),
    panels: { now: $('o-now'), banks: $('o-banks'), past: $('o-past') },
    nowHead: $('o-now-head'), today: $('o-today'), todayU: $('o-today-u'), rec: $('o-rec'), recV: $('o-rec-v'), recD: $('o-rec-d'), stale: $('o-stale'),
    svg: $('fchart'), buyNow: $('o-buy-now'), lowGap: $('o-low-gap'), yrLow: $('o-yrlow'),
    cheaper: $('o-cheaper'), month: $('o-month'), year: $('o-year'),
    sellGap: $('o-sell-gap'), sell10: $('o-sell-10'), bought: $('o-bought'), then: $('o-then'), fx: $('o-fx'),
    noBanks: $('o-nobanks'), banksBody: $('o-banks-body'), banksHead: $('o-banks-head'), figToday: $('o-fig-today'), figBanks: $('o-fig-banks'),
    bToday: $('o-b-today'), bTodayU: $('o-b-today-u'), bLabel: $('o-b-label'), bRange: $('o-b-range'), bBy: $('o-b-by'), track: $('o-track'),
    fcBuy: $('o-fc-buy'), fc10: $('o-fc-10'), sellBanks: $('o-sell-banks'), fcSell: $('o-fc-sell'),
    miss: $('o-miss'), missRows: $('o-miss-rows'), missVerdict: $('o-miss-verdict'), notPromise: $('o-not-promise'),
    banksT: $('o-banks-t'), banksS: $('o-banks-s'), bankList: $('bank-list'), open: $('open-sources'), updated: $('f-updated'),
    pastVerdict: $('o-past-verdict'), pastHead: $('o-past-head'), waitAL: $('o-wait-a-l'), waitA: $('o-wait-a'), waitBBox: $('o-wait-b-box'), waitB: $('o-wait-b'),
    falls: $('o-falls'), bars: $('o-bars'), buyPast: $('o-buy-past'), pastBuy: $('o-past-buy'),
    keep: $('o-keep'), keptHead: $('o-kept-head'), odds: $('o-odds'), worst: $('o-worst'), worstT: $('o-worst-t'),
    data: $('f-data'), sheet: $('sources-sheet'), list: $('src-list'), close: $('sources-close'),
  };
  let seg = 'now';

  // Keep the full price board precision for observed prices. Forecasts are coarser estimates.
  const g = (usd) => app.money.gram(usd, app.state.karat);
  const gram = (usd) => app.money.fmt(g(usd), 'gram');
  const displayed = (usd) => Number(gram(usd).replace(/,/g, ''));
  const difference = (a, b) => gap(displayed(a), displayed(b), app.money.decimals('gram'));
  const units = (v) => app.money.fmt(Math.abs(v), 'gram');
  const shown = (usd) => app.money.fmt(g(usd), 'short');
  const value = (usd) => Number(shown(usd).replace(/,/g, ''));
  const dp = () => app.money.decimals('short');
  const between = (a, b) => gap(value(a), value(b), dp());
  const amount = (d) => formatNum(Math.abs(d), app.money.decimals('short'));
  // Round once, after scaling the original per-gram difference to the full weight.
  const onTen = (a, b) => gap(Math.abs(g(a) - g(b)) * 10, 0, app.money.decimals('total'));
  // today's gap under the highest price in whole percent, the one figure both the first and the last screen say
  const underPct = (live, rec) => (rec.live || live >= rec.usd ? 0 : Math.round((1 - live / rec.usd) * 100));

  function renderNow(h, bp, rec, animate) {
    const lang = app.state.lang, code = app.money.code, live = bp.usd;
    // "at its highest" only at or above the record; within 1% under it says "very close" (OL4)
    const atTop = rec.live || live >= rec.usd;
    const near = !atTop && live >= rec.usd * 0.99;
    el.nowHead.textContent = atTop ? app.t('atRecord') : near ? app.t('nearRecord') : app.t('belowRecord', (1 - live / rec.usd) * 100);
    figure(el.today, gram(live));
    el.todayU.textContent = app.t('curPerGramFull', code);
    const recDate = rec.live ? '' : rec.day ? dayMonthYear(lang, rec.d) : monthYear(lang, rec.d);
    el.rec.hidden = atTop;
    if (!atTop) {
      figure(el.recV, gram(rec.usd));
      el.recD.textContent = recDate;
    }
    // A Saturday feed update can still be Friday's price. Label the market day, not the fetch time.
    const now = Date.now(), day = priceDay(h.daily, bp);
    el.stale.hidden = !bp.old && day === muscatDate(now);
    if (!el.stale.hidden) el.stale.textContent = day === muscatDate(now) ? lastPriceText(lang, bp.at)
      : app.t('referenceDay', now - bp.at > 6 * 864e5 ? dayMonthYear(lang, day) : longDay(lang, day));

    // the 60 completed months before this one, then today; the record at its own date when it falls inside,
    // and no marker when today is at the record (it would sit under today's dot)
    const past = historyWindow(h.monthly, Date.now());
    const x = atTop || !past.length ? null : recordX(past[0].d, rec);
    const record = x == null ? null : { x: Math.min(x, past.length), value: g(rec.usd) };
    el.svg.setAttribute('aria-label', app.t('oChartAria'));
    drawHistory(el.svg, {
      past: past.map((p) => g(p.c)), today: g(live), record,
      words: { record: app.t('chartRecord'), today: app.t('lastQuote'), start: app.t('ago5') },
      values: { record: record ? gram(rec.usd) : '', today: gram(live) },
    }, animate);

    const comparison = buyingComparison(h.daily, bp, now, displayed);
    el.buyNow.hidden = !comparison;
    if (comparison) {
      const { low, month, year } = comparison;
      const over = difference(live, low.c);
      el.lowGap.textContent = over > 0 ? app.t('overLow', units(over), code) : app.t(over < 0 ? 'newLow' : 'atLow');
      el.yrLow.textContent = app.t('lowOn', gram(low.c), dayMonthYear(lang, low.d), code);
      el.cheaper.textContent = app.t('cheaperDays', gram(live), code);
      for (const [row, count] of [[el.month, month], [el.year, year]]) {
        row.hidden = !count;
        if (!count) continue;
        row.querySelector('b').textContent = app.t('ofDays', count.lower, count.total);
        row.style.setProperty('--share', (100 * count.lower / count.total) + '%');
      }
    }

    // when selling: today against the highest price, and against the price of gold bought 1, 5 and 10 years ago
    const under = atTop ? 0 : difference(rec.usd, live);
    // under the record by less than the figures show: no sentence, the headline already says 'very close'
    el.sellGap.hidden = !atTop && under <= 0;
    el.sellGap.textContent = atTop ? app.t('sellTop') : under > 0 ? app.t('sellGap', units(under), recDate, rec.day, code) : '';
    const ten = onTen(rec.usd, live);
    el.sell10.hidden = !(under > 0 && ten > 0);
    if (!el.sell10.hidden) el.sell10.textContent = app.t('tenGap', ten, code);
    const earlier = earlierPrices(h, day, now);
    el.bought.hidden = !earlier.length;
    el.then.replaceChildren(...earlier.map((e) => {
      const d = difference(live, e.c);
      const row = make('div', 'o-r');
      row.append(make('span', 'a', app.t('agoYears', e.years)), make('span', 'p', gram(e.c)), make('span', 'd', app.t('thenNow', units(d), Math.sign(d), code)));
      return row;
    }));
    el.fx.hidden = !['EUR', 'LBP'].includes(code); // earlier prices at today's rate, as the first page says
  }

  function renderBanks(h, fc, bp, rec) {
    const lang = app.state.lang, code = app.money.code, live = bp.usd;
    const view = bankView(fc, Date.now());
    el.noBanks.hidden = Boolean(view) || !app.dataReady;
    el.banksBody.hidden = !view;
    el.open.hidden = !view;
    if (!view) {
      el.noBanks.textContent = fc?.asOf ? app.t('expiredForecasts', dayMonthYear(lang, fc.asOf)) : app.t('noForecasts');
      el.list.replaceChildren();
      if (el.sheet.open) el.sheet.close();
      return;
    }
    renderSources(view.list);
    const quarter = view.list.some((x) => x.period === 'Q4');
    const timing = quarter ? view.horizon.slice(0, 4) + '-Q4' : view.horizon;
    const today = value(live), lo = value(view.list[0].usd), hi = value(view.list.at(-1).usd);
    const side = sideOf(lo, hi, today);
    el.banksHead.textContent = app.t('banksHead', view.n, side, timing);
    figure(el.bToday, shown(live));
    el.bTodayU.textContent = app.t('curPerGram', code, g(live));
    el.bLabel.textContent = app.t('fcLabel', lo === hi);
    const loText = shown(view.list[0].usd), hiText = shown(view.list.at(-1).usd);
    el.bRange.classList.toggle('rng', lo !== hi);
    if (lo === hi) figure(el.bRange, hiText);
    else el.bRange.replaceChildren(loText, make('small', null, ` ${app.t('toWord')} `), hiText);
    el.bBy.textContent = quarter ? app.t('lateYear', timing.slice(0, 4)) : app.t('targetBy', timing);
    // the lower of the two stands first, as on the track under them
    el.figBanks.style.order = side === 'down' ? '-1' : '';

    // one track: today's price as the light dot, the banks' range as the gold band (each bank is named in the list below)
    const from = Math.min(today, lo), to = Math.max(today, hi);
    const at = (v) => scaleAt(v, from, to);
    const band = make('i', 'o-band');
    band.style.insetInlineStart = `calc(${at(lo)}% - 10px)`;
    band.style.width = `calc(${at(hi) - at(lo)}% + 20px)`;
    const now = make('i', 'o-mk t');
    now.style.insetInlineStart = `${at(today)}%`;
    el.track.replaceChildren(band, now);

    // when buying: what a gram bought today would gain or lose if the forecasts came true
    const [a, b] = side === 'down' ? [between(live, view.list.at(-1).usd), between(live, view.list[0].usd)]
      : side === 'both' ? [between(live, view.list[0].usd), between(view.list.at(-1).usd, live)]
        : [between(view.list[0].usd, live), between(view.list.at(-1).usd, live)];
    el.fcBuy.textContent = app.t('fcBuy', side, amount(a), amount(b), timing, view.n, code);
    const tens = [onTen(view.list[0].usd, live), onTen(view.list.at(-1).usd, live)].sort((a, b) => a - b);
    el.fc10.hidden = !['up', 'down'].includes(side) || tens[1] === 0;
    if (!el.fc10.hidden) el.fc10.textContent = app.t('on10', tens[0], tens[1], code);
    // when selling: how far the forecasts stay under the highest price, or pass it
    const atTop = rec.live || live >= rec.usd;
    el.sellBanks.hidden = atTop;
    if (!atTop) {
      const top = value(rec.usd);
      const [kind, x, y] = hi <= top ? [lo === top ? 'at' : 'below', gap(top, hi, dp()), gap(top, lo, dp())]
        : lo >= top ? ['above', gap(lo, top, dp()), gap(hi, top, dp())]
          : ['both', gap(top, lo, dp()), gap(hi, top, dp())];
      el.fcSell.textContent = app.t('fcSell', kind, amount(x), amount(y), shown(rec.usd), view.n, code);
    }

    // how earlier forecasts did: each year's best forecast, and this year's average, against what happened
    const record = forecastRecord(fc.lbma, h.daily, Date.now());
    el.miss.hidden = !record;
    el.notPromise.hidden = Boolean(record);
    if (record) {
      el.missRows.replaceChildren(...record.rows.map((r) => {
        const row = make('div', 'o-m');
        const p = pct(r.miss);
        row.append(make('b', null, String(r.year)), make('span', null, r.kind === 'best' ? app.t('missBest', p, r.miss < 0) : app.t('missAvg', p, r.miss > 0, r.partial)));
        return row;
      }));
      const say = record.rows.length > 1 && record.verdict;
      el.missVerdict.hidden = !say;
      if (say) el.missVerdict.textContent = app.t('missVerdict', record.verdict);
    }

    el.banksT.textContent = quarter ? app.t('periods') : app.t('banksT', view.horizon);
    el.banksS.textContent = app.t('banksSub', app.t('curPerGramFull', code));
    el.bankList.replaceChildren(...view.list.map((x) => {
      const li = make('li');
      const bank = make('span', null, lang === 'ar' ? x.institutionAr || x.institution : x.institution);
      if (quarter) bank.append(make('small', 'bank-period', periodOf(x)));
      li.append(bank, make('b', null, shown(x.usd)));
      return li;
    }));
    el.updated.textContent = fc.asOf ? app.t('updatedOn', dayMonthYear(lang, fc.asOf)) : '';
  }

  function renderPast(h, bp, rec) {
    const lang = app.state.lang, live = bp.usd;
    // every completed fall of 20% or more since 1971, and the one under way since the record (OL2)
    const month = muscatDate(Date.now()).slice(0, 7);
    const completed = h.monthly.filter((x) => x.d < month);
    const falls = pastFalls(completed), sum = fallsSummary(falls);
    const current = fallNow(h, live, rec, Date.now());
    const today = underPct(live, rec);
    el.pastVerdict.hidden = el.falls.hidden = el.buyPast.hidden = !sum;
    if (sum) {
      el.pastHead.textContent = app.t('pastHead', sum.n, Boolean(current));
      const one = sum.shortest === sum.longest;
      el.waitAL.textContent = app.t(one ? 'waitOne' : 'waitShort');
      el.waitA.textContent = durationText(lang, sum.shortest);
      el.waitBBox.hidden = one;
      el.waitB.textContent = durationText(lang, sum.longest);
      // bars of true length beside each other, each with its words after it
      const longest = Math.max(sum.longest, current?.months ?? 0);
      const bar = (label, depth, months, text, cls) => {
        const row = make('div', cls ? `o-bar ${cls}` : 'o-bar');
        const y = make('span', 'y', label);
        if (depth) y.append(make('small', null, depth));
        const t = make('span', 't');
        const fill = make('i');
        fill.style.setProperty('--s', (months / longest).toFixed(4));
        t.append(fill, make('b', null, text));
        row.append(y, t);
        return row;
      };
      el.bars.replaceChildren(
        ...falls.map((f) => bar(app.t('fallFrom', f.year), app.t('fellBy', pct(f.depth)), f.months, durationText(lang, f.months))),
        ...(current ? [bar(app.t('thisFall'), today ? app.t('belowToday', today) : '', current.months, app.t('soFar', durationText(lang, current.months)), 'now')] : []),
      );
      // when buying: how deep the earlier falls went, beside today's gap under the highest price
      el.pastBuy.textContent = app.t('pastBuy', pct(sum.shallow), pct(sum.deep), today);
    }

    // when keeping: how often gold was worth more 1, 5 and 10 years on, and the worst 10 years
    const rows = keptOdds(completed);
    el.keep.hidden = !rows.length;
    el.keptHead.textContent = app.t(risingOdds(rows) ? 'keptHead' : 'keptT');
    el.odds.replaceChildren(...rows.map((r) => {
      const row = make('div', 'o-odd');
      const big = make('span', 'big', String(r.tens));
      big.append(make('small', null, ' / 10'));
      big.setAttribute('role', 'img');
      big.setAttribute('aria-label', app.t('tensOf', r.tens));
      const dots = make('span', 'o-dots');
      dots.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < 10; i++) dots.append(make('i', i < r.tens ? 'on' : ''));
      row.append(big, make('span', 'w', app.t('keptAfter', r.years)), dots);
      return row;
    }));
    const ten = rows.find((r) => r.years === 10 && r.worst < 0);
    el.worst.hidden = !ten;
    if (ten) el.worstT.textContent = app.t('worst10', monthYear(lang, ten.worstMonth), pct(ten.worst));
  }

  function render(animate) {
    const h = app.data.history, fc = app.data.forecasts;
    // without the history file, or with one that holds no closes, there is nothing to draw: one plain message
    // instead of empty parts (OL6)
    const usable = h && Array.isArray(h.daily) && Array.isArray(h.monthly);
    const bp = usable ? bestPrice(app.price, h.daily, Date.now()) : null;
    const rec = bp ? recordHigh(h, bp.usd) : null;
    el.noData.hidden = !(app.dataReady && !rec);
    el.body.hidden = !rec;
    if (!rec) return;
    syncKarats(el.karats, app.state.karat, 'fk');
    renderNow(h, bp, rec, animate && seg === 'now');
    renderBanks(h, fc, bp, rec);
    renderPast(h, bp, rec);
    el.data.replaceChildren(`${app.t('dataSources')}: `, latin(validRates(app.data.rates) ? `${DATA}, ExchangeRate-API` : DATA));
  }

  const periodOf = (x) => x.period === 'Q4' ? app.t('q4', x.horizon.slice(0, 4)) : app.t('targetBy', x.horizon);
  let sourceKey;
  function renderSources(list) {
    const lang = app.state.lang, k = app.state.karat;
    const key = JSON.stringify([lang, k, app.money.code, list, list.map((x) => shown(x.usd))]);
    if (key === sourceKey && el.list.childElementCount) return;
    sourceKey = key;
    el.list.replaceChildren(...list.map((x) => {
      const li = make('li');
      const name = make('b', null, lang === 'ar' ? x.institutionAr || x.institution : x.institution);
      // the target for the chosen karat in rials per gram, then the dollar figure it comes from (QA25)
      const main = make('p', 'src-main');
      const unit = make('span');
      const text = shown(x.usd);
      setKaratText(unit, app.t('srcGram', k, app.money.code, text), app.t('karatN', k));
      main.append(make('span', 'num', text), ' ', unit, ` · ${periodOf(x)}`);
      const meta = make('p', 'sub');
      meta.append(`${app.t('publishedVia', dayMonthYear(lang, x.published))} `, latin(x.reportedBy || x.institution));
      li.append(name, main, make('p', 'sub', app.t('srcOz', x.usd)), meta);
      if (typeof x.url === 'string' && x.url.startsWith('https://')) {
        const a = make('a', null, new URL(x.url).hostname.replace(/^www\./, ''));
        a.href = x.url;
        a.target = '_blank';
        a.rel = 'noopener';
        a.lang = 'en';
        li.append(a);
      }
      return li;
    }));
  }

  // the three buttons are tabs: one screen shows, and the arrow keys move between them
  function showSeg(name, enter) {
    seg = name;
    el.seg.querySelectorAll('[data-seg]').forEach((b) => {
      const on = b.dataset.seg === name;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    for (const k of SEGS) {
      el.panels[k].hidden = k !== name;
      el.panels[k].classList.toggle('in', enter && k === name);
    }
  }
  el.seg.addEventListener('click', (e) => {
    const b = e.target.closest('[data-seg]');
    if (!b || b.dataset.seg === seg) return;
    showSeg(b.dataset.seg, true);
    render(true); // the drawing of the price runs again when its screen comes back
  });
  el.seg.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const dir = document.documentElement.dir === 'rtl' ? -step : step;
    const next = e.key === 'Home' ? SEGS[0] : e.key === 'End' ? SEGS.at(-1) : SEGS[(SEGS.indexOf(seg) + dir + SEGS.length) % SEGS.length];
    showSeg(next, true);
    render(true);
    el.seg.querySelector(`[data-seg=${next}]`).focus();
  });
  showSeg(seg, false);

  el.karats.addEventListener('click', (e) => {
    const b = e.target.closest('[data-fk]');
    if (b) app.setKarat(Number(b.dataset.fk)); // shared with Today; the 'karat' event re-renders this tab
  });
  el.open.addEventListener('click', () => openSheet(el.sheet));
  el.close.addEventListener('click', () => el.sheet.close(''));
  closeOnBackdrop(el.sheet);
  app.on('view', (v) => { if (v === 'future') render(true); });
  ['price', 'karat', 'lang', 'data', 'currency'].forEach((evt) => app.on(evt, () => { if (app.view === 'future') render(false); }));
}

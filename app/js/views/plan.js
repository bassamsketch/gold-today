import { planOutcome, breakEven, riseOdds, moveOdds, growth, paceOf, yearlyRate, sameMoneyBar, normalPrice } from '../plan.js';
import { buyAdvice, parseNumber, ambiguousComma } from '../calc.js';
import { gramPrice, formatNum } from '../price.js';
import { recordHigh } from '../insights.js';
import { bankView } from '../outlook.js';
import { shopFor } from '../shoprates.js';
import { KARATS, MAX_PRICE } from '../config.js';
import { openSheet } from '../ui/sheet.js';
import { syncKarats } from '../ui/karats.js';

const $ = (id) => document.getElementById(id);
const LO = -40, HI = 120; // the ruler: from 40% under today's price to at least 120% over it
const YEARS = [1, 2, 3, 5];
const make = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const f1 = (x) => formatNum(x, 1);
const signed = (pct) => `${pct > 0 ? '+' : pct < 0 ? '−' : ''}${Math.abs(Math.round(pct))}%`;
const round1 = (x) => Math.round(x * 10) / 10 + 0;
const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };

/**
 * The profit calculator (owner, 2026-12-04): gold bought today and sold later. The reader says what is bought and
 * what it costs, then the price of a gram on the day of the sale: by dragging the ruler, by typing a price, by a
 * price to try, or by a rise a year. One card answers with the profit or loss and the two figures it is the
 * difference of. Sums in rials on the reader's own price: the page never forecasts and never says to buy.
 */
export function mount(app) {
  const el = {
    sheet: $('plan-sheet'), close: $('plan-close'), out: $('pl-out'), noPrice: $('pl-noprice'),
    grams: $('pl-grams'), gramsErr: $('pl-grams-err'), paid: $('pl-paid'), paidErr: $('pl-paid-err'), karats: $('pl-karats'), kind: $('pl-kind'), hint: $('pl-hint'),
    card: $('pl-card'), ifLine: $('pl-if'), head: $('pl-head'), share: $('pl-share'), why: $('pl-why'), paidL: $('pl-paid-l'), fPaid: $('pl-fpaid'), fPay: $('pl-fpay'), fRange: $('pl-frange'),
    then: $('pl-then'), chg: $('pl-chg'), flagBe: $('pl-flag-be'), beV: $('pl-be-v'), tickBe: $('pl-tick-be'), win: $('pl-win'), zoneL: $('pl-zone-l'), zoneW: $('pl-zone-w'),
    thumb: $('pl-thumb'), tickNow: $('pl-tick-now'), flagNow: $('pl-flag-now'), nowV: $('pl-now-v'), range: $('pl-range'),
    own: $('pl-own'), ownErr: $('pl-own-err'), rate: $('pl-rate'), rateErr: $('pl-rate-err'), pace: $('pl-pace'), years: $('pl-years'), tiles: $('pl-tiles'), banksFor: $('pl-banks-for'),
    beSay: $('pl-be-say'), beWhy: $('pl-be-why'), oddsBox: $('pl-odds-box'), oddsTag: $('pl-odds-tag'), odds: $('pl-odds'), barBox: $('pl-bar-box'), barSay: $('pl-bar-say'),
  };
  // `paid` is the price typed, or null for the middle of the normal shop price. `target` is the day of the sale:
  // a price to try ('preset': it follows that price), a price in dollars an ounce ('usd': from the ruler or a typed
  // gram price, and it stays where it was put while the live price moves), or a rise a year ('rate': the price
  // follows the years).
  const s = { grams: 20, karat: 22, bar: false, paid: null, years: 3, target: { by: 'preset', key: 'today' } };
  let open = false, hi = HI;
  const stuck = new Set(); // typed fields holding something that could not be used: left as typed, with their message
  const tileOf = new Map(); // the price tiles, kept so a tap or a price update never rebuilds the one in use

  const usdNow = () => app.best()?.usd ?? null;
  const g = (usd) => gramPrice(usd, s.karat);
  const isBar = () => s.bar && s.karat === 24;
  // the shops' posted rate sets the normal price of jewellery, as in the price check
  const kindOf = () => ({ grams: s.grams, karat: s.karat, bar: isBar(), shop: isBar() ? null : shopFor(app.data.shoprates, s.karat) });
  const focused = (input) => document.activeElement === input;
  const fill = (input, text) => { if (!focused(input) && !stuck.has(input) && input.value !== text) input.value = text; };
  const pos = (pct) => Math.min(100, Math.max(0, ((pct - LO) / (hi - LO)) * 100));
  // a field's name in a message: its own short name, or its label
  const nameOf = (input) => (input.dataset.name ? app.t(input.dataset.name) : el.sheet.querySelector(`label[for="${input.id}"]`).textContent);

  // a mark's place on the ruler, from the side the page starts on; a label past the middle hangs from its end
  function place(node, pct, label = false) {
    const p = pos(pct);
    if (label && p > 55) {
      node.style.insetInlineStart = '';
      node.style.insetInlineEnd = `${100 - p}%`;
    } else {
      node.style.insetInlineEnd = '';
      node.style.insetInlineStart = `${p}%`;
    }
  }

  // the prices to try: today's, the banks' lowest and highest forecast, the highest ever. A bank's forecast is for
  // its own date, so its tile carries the year choice nearest to that date
  function presetsOf(usd) {
    const list = [{ key: 'today', label: 'plToday', usd }];
    const banks = bankView(app.data.forecasts);
    if (banks) {
      const [y, m] = banks.horizon.split('-').map(Number);
      const away = (Date.UTC(y, m, 0) - Date.now()) / (365.25 * 864e5);
      const years = away > 0 ? YEARS.reduce((a, b) => (Math.abs(b - away) < Math.abs(a - away) ? b : a)) : null;
      const lo = banks.list[0].usd, top = banks.list.at(-1).usd;
      if (lo === top) list.push({ key: 'only', label: 'plOnly', usd: lo, years });
      else list.push({ key: 'lo', label: 'plLo', usd: lo, years }, { key: 'hi', label: 'plHi', usd: top, years });
    }
    const rec = recordHigh(app.data.history, usd);
    if (rec && !rec.live && rec.usd > usd * 1.005) list.push({ key: 'rec', label: 'plRec', usd: rec.usd });
    return { list, banks };
  }

  // the gold price on the day of the sale, in dollars an ounce
  function thenOf(usd, presets) {
    const t = s.target;
    if (t.by === 'usd') return t.usd;
    if (t.by === 'rate') return usd * (1 + growth(t.rate, s.years));
    return (presets.find((p) => p.key === t.key) || presets[0]).usd;
  }

  const outcomeText = (o) => (o.profit > 0 ? app.t('plTWin', o.profit, o.dp) : o.profit < 0 ? app.t('plTLoss', -o.profit, o.dp) : app.t('plTEven'));

  function render() {
    if (!open) return;
    const usd = usdNow();
    syncKarats(el.karats, s.karat, 'plk');
    el.kind.hidden = s.karat !== 24;
    el.kind.querySelectorAll('[data-plbar]').forEach((b) => b.setAttribute('aria-checked', String((b.dataset.plbar === '1') === isBar())));
    el.noPrice.hidden = usd != null;
    const kind = kindOf(), guide = usd != null && Number.isFinite(s.grams) ? buyAdvice(kind, usd) : null;
    el.hint.hidden = !guide;
    if (guide) setText(el.hint, app.t('plHint', guide.fair[0], guide.fair[1], guide.dp));
    const normal = guide ? normalPrice(kind, usd) : null;
    // the normal price is written without a thousands comma: with one, deleting a digit left "1,02", read as 1.02
    if (s.paid == null && normal != null && !el.paid.matches('[aria-invalid=true]')) fill(el.paid, String(normal));
    const paid = s.paid ?? normal;
    const plan = { grams: s.grams, karat: s.karat, bar: isBar(), paid };
    const { list: presets, banks } = usd != null ? presetsOf(usd) : { list: [], banks: null };
    const then = usd != null ? thenOf(usd, presets) : null;
    const out = Number.isFinite(s.grams) && then > 0 ? planOutcome(plan, usd, then) : null;
    el.out.hidden = !out;
    if (!out) return;
    const be = breakEven(plan, usd), dp = out.dp;
    const pct = (then / usd - 1) * 100, bePct = be.rise * 100, covers = be.rise > 0;
    // the ruler reaches past the price that covers what was paid, however dear the piece
    hi = Math.min(400, Math.max(HI, Math.ceil((bePct + 15) / 20) * 20));
    el.range.max = String(hi);

    // the answer card
    const price = f1(g(then)), same = Math.round(pct) === 0;
    const line = app.t('plIf', price, s.years, same), at = line.indexOf(price);
    el.ifLine.replaceChildren(line.slice(0, at), make('b', null, price), line.slice(at + price.length));
    const headline = out.profit > 0 ? app.t('plWin', out.profit, dp) : out.profit < 0 ? app.t('plLoss', -out.profit, dp) : app.t('plEven');
    setText(el.head, headline);
    el.card.classList.toggle('win', out.profit > 0);
    // over one year the rate a year is the share itself, so it is not said twice
    const yearly = out.profit > 0 && s.years > 1 ? yearlyRate(out.paid, out.payMid, s.years) : null;
    el.share.hidden = out.profit === 0;
    setText(el.share, yearly != null ? app.t('plShareRate', f1(Math.abs(out.pct) * 100), f1(yearly * 100)) : app.t('plShare', f1(Math.abs(out.pct) * 100)));
    // a loss says why where it is read: the cost of buying and selling, and the fall when the price is under today's
    el.why.hidden = !(out.profit < 0);
    setText(el.why, app.t('plLossWhy', isBar(), Math.max(0, -Math.round(pct))));
    setText(el.paidL, app.t('plPaidFig', s.paid != null));
    setText(el.fPaid, formatNum(out.paid, dp));
    setText(el.fPay, formatNum(out.payMid, dp));
    setText(el.fRange, app.t('plPayRange', out.pay[0], out.pay[1], dp));

    // the ruler
    setText(el.then, price);
    setText(el.chg, same ? '' : signed(pct));
    setText(el.beV, f1(g(be.usd)));
    place(el.flagBe, bePct, true);
    place(el.tickBe, bePct);
    // the gold part of the track starts where the price paid is covered (the track is 14px wider at each end)
    el.win.style.insetInlineStart = `calc(14px + (100% - 28px) * ${pos(bePct) / 100})`;
    const thumbAt = pos(pct);
    // the words at the two ends make way for the handle, and for a zone too short to hold them
    el.zoneL.hidden = pos(bePct) < 16 || thumbAt < 14;
    el.zoneW.hidden = pos(bePct) > 84 || thumbAt > 86;
    place(el.thumb, pct);
    place(el.tickNow, 0);
    place(el.flagNow, 0, true);
    setText(el.nowV, f1(g(usd)));
    if (!focused(el.range) || Math.abs(Number(el.range.value) - pct) > 0.26) el.range.value = String(Math.round(pct * 2) / 2);
    el.range.setAttribute('aria-valuetext', app.t('plRangeAria', price, Math.round(pct), headline));

    // the two typed ways: a price, or a rise a year
    const byRate = s.target.by === 'rate', pace = paceOf(then / usd - 1, s.years);
    fill(el.own, price);
    fill(el.rate, byRate ? String(round1(s.target.rate * 100)) : pace == null ? '' : String(round1(pace * 100)));

    // the years: with a rise a year each says what the sale would bring by then; with a price they only say when
    setText(el.pace, byRate ? app.t('plPace', round1(s.target.rate * 100)) : app.t('plAtPrice'));
    el.years.querySelectorAll('[data-ply]').forEach((b) => {
      const y = Number(b.dataset.ply), o = byRate ? planOutcome(plan, usd, usd * (1 + growth(s.target.rate, y))) : null;
      b.setAttribute('aria-checked', String(y === s.years));
      const parts = [make('span', 'y', app.t('plYear', y))];
      if (o) {
        const v = make('span', o.profit < 0 ? 'v neg' : 'v', o.profit > 0 ? app.t('plWinZ') : o.profit < 0 ? app.t('plLossZ') : app.t('plTEven'));
        if (o.profit) v.append(make('b', null, formatNum(Math.abs(o.profit), o.dp)));
        parts.push(v);
      }
      b.replaceChildren(...parts);
    });

    // the prices to try, each with what it would bring. A bank's tile is "in use" only for the years of its forecast
    const tiles = presets.map((p) => {
      let tile = tileOf.get(p.key);
      if (!tile) {
        const b = make('button');
        b.type = 'button';
        b.dataset.preset = p.key;
        tile = { b, label: make('span', 'pt-l'), price: make('span', 'pt-p'), chg: make('span', 'pt-c'), out: make('span', 'pt-g') };
        const row = make('span', 'pt-r');
        row.append(tile.price, tile.chg);
        b.append(tile.label, row, tile.out);
        tileOf.set(p.key, tile);
      }
      const o = planOutcome(plan, usd, p.usd), change = (p.usd / usd - 1) * 100;
      tile.b.setAttribute('aria-pressed', String(s.target.by === 'preset' && s.target.key === p.key && (p.years == null || p.years === s.years)));
      setText(tile.label, app.t(p.label));
      setText(tile.price, f1(g(p.usd)));
      setText(tile.chg, Math.round(change) ? signed(change) : '');
      tile.out.className = o.profit < 0 ? 'pt-g neg' : 'pt-g';
      setText(tile.out, outcomeText(o));
      return tile.b;
    });
    if (tiles.length !== el.tiles.children.length || tiles.some((b, i) => el.tiles.children[i] !== b)) el.tiles.replaceChildren(...tiles);
    el.banksFor.hidden = !banks;
    if (banks) setText(el.banksFor, app.t('plBanksFor', banks.horizon));

    // how far gold must rise before the sale covers the price paid, and why
    const need = Math.max(1, Math.round(bePct));
    setText(el.beSay, covers ? app.t('plBeSay', need) : app.t('plBePast'));
    el.beWhy.hidden = !covers;
    if (covers) setText(el.beWhy, app.t(isBar() ? 'plBeWhyBar' : 'plBeWhy', f1(g(be.usd))));

    // how often gold moved that far over that many years, and how often it covered the price paid. The count uses
    // the percent as it is said, so "33% or more" counts 33% or more
    const monthly = app.data.history?.monthly, said = Math.round(pct);
    const move = Array.isArray(monthly) && said > -100 ? moveOdds(monthly, s.years, said / 100) : null;
    el.oddsBox.hidden = !move;
    if (move) {
      const rows = [[move.kind === 'rise' ? app.t('plOddsRise', said, s.years) : move.kind === 'fall' ? app.t('plOddsFall', -said, s.years) : app.t('plOddsSame', s.years), move.tens]];
      const cover = covers ? riseOdds(monthly, s.years, need / 100) : null;
      if (cover && need !== said) rows.push([app.t('plOddsBe', need, s.years), cover.tens]);
      setText(el.oddsTag, app.t('plTagOdds', move.kind));
      el.odds.replaceChildren(...rows.map(([label, tens]) => {
        const row = make('div', 'o-odd'), big = make('span', 'big', String(tens));
        big.append(make('small', 'in', ` ${app.t('plInTen')}`));
        const dots = make('span', 'o-dots');
        dots.setAttribute('aria-hidden', 'true');
        for (let i = 0; i < 10; i++) dots.append(make('i', i < tens ? 'on' : ''));
        row.append(big, make('span', 'w', label), dots);
        return row;
      }));
    }

    // for comparison: the same money in a 24 karat bar, sold on the same day
    const bar = isBar() ? null : sameMoneyBar(out.paid, usd);
    const barOut = bar ? planOutcome({ grams: bar.grams, karat: 24, paid: out.paid, bar: true }, usd, then) : null;
    el.barBox.hidden = !barOut;
    if (barOut) setText(el.barSay, app.t('plBarSay', out.paid, f1(bar.grams), barOut.payMid, barOut.profit, barOut.dp));
  }

  // A typed number: null when the field is empty, NaN when it cannot be read or is out of range. The message
  // starts with its field's name, so two messages under two boxes are told apart.
  function typed(input, err, okFn, emptyOk = false) {
    const text = input.value.trim();
    const v = text === '' ? null : parseNumber(text);
    const bad = text === '' ? !emptyOk : v == null || !okFn(v);
    input.setAttribute('aria-invalid', String(bad));
    err.hidden = !bad;
    if (bad) err.textContent = app.t('plErr', nameOf(input), app.t(ambiguousComma(text) ? 'badComma' : err.dataset.t));
    return bad ? NaN : v;
  }
  // a new price from another control puts its figure back into both typed boxes
  function release() {
    stuck.clear();
    [[el.own, el.ownErr], [el.rate, el.rateErr]].forEach(([input, err]) => {
      input.setAttribute('aria-invalid', 'false');
      err.hidden = true;
    });
  }

  el.grams.addEventListener('input', () => {
    s.grams = typed(el.grams, el.gramsErr, (v) => v >= 0.1 && v <= 5000);
    render();
  });
  el.paid.addEventListener('input', () => {
    const v = typed(el.paid, el.paidErr, (x) => x >= 1 && x <= MAX_PRICE, true); // empty: the normal price stands in
    s.paid = Number.isNaN(v) ? NaN : v;
    render();
  });
  el.paid.addEventListener('focus', () => el.paid.select());
  el.paid.addEventListener('blur', render); // an emptied field takes the normal price again
  el.own.addEventListener('input', () => {
    const v = typed(el.own, el.ownErr, (x) => x >= 1 && x <= 1000, true);
    if (Number.isNaN(v)) return stuck.add(el.own);
    stuck.delete(el.own);
    if (v == null) return;
    stuck.delete(el.rate);
    el.rate.setAttribute('aria-invalid', 'false');
    el.rateErr.hidden = true;
    s.target = { by: 'usd', usd: v / gramPrice(1, s.karat) }; // the price as typed: it stays put while the live price moves
    render();
  });
  el.rate.addEventListener('input', () => {
    const v = typed(el.rate, el.rateErr, (x) => x >= -50 && x <= 100, true);
    if (Number.isNaN(v)) return stuck.add(el.rate);
    stuck.delete(el.rate);
    if (v == null) return;
    stuck.delete(el.own);
    el.own.setAttribute('aria-invalid', 'false');
    el.ownErr.hidden = true;
    s.target = { by: 'rate', rate: v / 100 };
    render();
  });
  [el.own, el.rate].forEach((input) => input.addEventListener('blur', render)); // an emptied box takes the figure in use
  el.range.addEventListener('input', () => {
    const usd = usdNow();
    if (usd == null) return;
    release();
    s.target = { by: 'usd', usd: usd * (1 + Number(el.range.value) / 100) };
    render();
  });
  el.karats.addEventListener('click', (e) => {
    const b = e.target.closest('[data-plk]');
    if (!b) return;
    s.karat = Number(b.dataset.plk);
    if (s.karat !== 24) s.bar = false;
    render();
  });
  el.kind.addEventListener('click', (e) => {
    const b = e.target.closest('[data-plbar]');
    if (!b) return;
    s.bar = b.dataset.plbar === '1';
    render();
  });
  el.years.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ply]');
    if (!b) return;
    s.years = Number(b.dataset.ply); // a rise a year carries on over the new years; a price stays where it is
    render();
  });
  el.tiles.addEventListener('click', (e) => {
    const b = e.target.closest('[data-preset]');
    if (!b) return;
    const usd = usdNow(), preset = usd == null ? null : presetsOf(usd).list.find((p) => p.key === b.dataset.preset);
    if (!preset) return;
    release();
    s.target = { by: 'preset', key: preset.key };
    if (preset.years) s.years = preset.years; // a bank's forecast, at the years of its own date
    render();
  });

  /** Open the calculator, with a piece to start from when it comes from the price check. */
  function openPlan(start = {}) {
    s.karat = KARATS.includes(start.karat) ? start.karat : app.state.karat;
    s.bar = start.bar === true && s.karat === 24;
    if (Number.isFinite(start.grams)) s.grams = start.grams;
    else if (!Number.isFinite(s.grams)) s.grams = 20;
    s.paid = Number.isFinite(start.paid) ? start.paid : null;
    el.grams.value = String(s.grams);
    el.paid.value = s.paid == null ? '' : String(s.paid);
    stuck.clear();
    [[el.grams, el.gramsErr], [el.paid, el.paidErr], [el.own, el.ownErr], [el.rate, el.rateErr]].forEach(([input, err]) => {
      input.setAttribute('aria-invalid', 'false');
      err.hidden = true;
    });
    open = true;
    render();
    openSheet(el.sheet).then(() => { open = false; });
    el.sheet.scrollTop = 0;
  }
  app.openPlan = openPlan;

  el.close.addEventListener('click', () => el.sheet.close(''));
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-open-plan]')) return openPlan();
    if (e.target.closest('#pc-plan')) {
      // from the price check: the piece typed there, read from its own fields
      const karat = Number(document.querySelector('#pc-karats [aria-checked=true]')?.dataset.ck);
      const bar = document.querySelector('#pc-type [aria-checked=true]')?.dataset.type === 'bar';
      const grams = parseNumber($('pc-grams').value), paid = parseNumber($('pc-price').value);
      openPlan({ karat, bar, grams: grams >= 0.1 && grams <= 5000 ? grams : NaN, paid: paid >= 1 && paid <= MAX_PRICE ? paid : NaN });
    }
  });
  ['price', 'data', 'lang'].forEach((evt) => app.on(evt, render));
}

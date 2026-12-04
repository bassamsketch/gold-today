import { planOutcome, coverGram, normalPrice, guessMove } from '../plan.js';
import { buyAdvice, parseNumber, ambiguousComma } from '../calc.js';
import { gramPrice, formatNum } from '../price.js';
import { shopFor } from '../shoprates.js';
import { KARATS, MAX_PRICE } from '../config.js';
import { openSheet } from '../ui/sheet.js';
import { syncKarats } from '../ui/karats.js';

const $ = (id) => document.getElementById(id);
const gram3 = (x) => formatNum(x, 3); // today's price of a gram, written as the Today tab writes it
const round3 = (x) => Math.round(x * 1000) / 1000 + 0; // a price of a gram, to the three decimals the app writes
const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
const okGrams = (v) => v >= 0.1 && v <= 5000;
const okPaid = (v) => v >= 1 && v <= MAX_PRICE;
const okGram = (v) => v >= 1 && v <= 1000;

/**
 * The profit calculator, step by step (owner, 2026-12-04): gold bought today and sold later. Three short screens,
 * one question each: the piece and the price paid, the price of a gram on the day of the sale, then the answer.
 * Each price is asked the same way: today's price, or another price. Sums in rials on the reader's own price: the
 * page never forecasts and never says to buy.
 */
export function mount(app) {
  const el = {
    sheet: $('plan-sheet'), close: $('plan-close'), dots: [...$('pl-dots').children], stepN: $('pl-step'), noPrice: $('pl-noprice'),
    s: [null, $('pl-s1'), $('pl-s2'), $('pl-s3')], h: [null, $('pl-h1'), $('pl-h2'), $('pl-h3')],
    grams: $('pl-grams'), gramsErr: $('pl-grams-err'), karats: $('pl-karats'), kindF: $('pl-kind-f'), kind: $('pl-kind'),
    pay: $('pl-pay'), normal: $('pl-normal'), paidBox: $('pl-paid-box'), paid: $('pl-paid'), paidErr: $('pl-paid-err'), next: $('pl-next'),
    sell: $('pl-sell'), now: $('pl-now'), guess: $('pl-guess'), then: $('pl-then'), thenErr: $('pl-then-err'), unit: $('pl-unit'),
    less: $('pl-less'), more: $('pl-more'), see: $('pl-see'), back: $('pl-back'),
    ans: $('pl-ans'), head: $('pl-head'), rPay: $('pl-r-pay'), sPay: $('pl-s-pay'), vPay: $('pl-v-pay'), sBack: $('pl-s-back'), vBack: $('pl-v-back'), note: $('pl-note'), why: $('pl-why'), fact: $('pl-fact'), again: $('pl-again'), change: $('pl-change'),
  };
  // `pay` is how the price paid is given: 'today' for the normal shop price of the piece today, 'other' for the
  // price typed (`paid`). `sell` is the price of a gram on the day of the sale: 'today' for today's price, 'other'
  // for the one set with the two buttons or typed (`then`, rials a gram: null until one is set, and the box
  // is then empty). A typed figure that cannot be used is kept as NaN, with its message.
  // The answer is a snapshot, so a live price update never changes it while it is read: `paidUsed` is the price
  // paid as the first screen showed it when "Next" was pressed, `usdUsed` the gold price when "See the answer" was.
  const s = { step: 1, grams: 20, karat: 22, bar: false, pay: 'today', paid: null, sell: 'today', then: null, paidUsed: null, usdUsed: null };
  let open = false;

  const usdNow = () => app.best()?.usd ?? null;
  const isBar = () => s.bar && s.karat === 24;
  // the shops' posted rate sets the normal price of jewellery, as in the price check
  const kindOf = () => ({ grams: s.grams, karat: s.karat, bar: isBar(), shop: isBar() ? null : shopFor(app.data.shoprates, s.karat) });
  const gramNow = (usd) => gramPrice(usd, s.karat);
  // the normal shop price of the piece today, and the decimals it is said to
  const normalOf = (usd) => {
    const kind = kindOf(), guide = usd != null && Number.isFinite(s.grams) ? buyAdvice(kind, usd) : null;
    return guide ? { price: normalPrice(kind, usd), dp: guide.dp } : null;
  };
  const mark = (group, attr, value) => group.querySelectorAll(`[data-${attr}]`).forEach((b) => b.setAttribute('aria-checked', String(b.dataset[attr] === value)));
  const clear = (input, err) => {
    input.setAttribute('aria-invalid', 'false');
    err.hidden = true;
  };

  function render() {
    if (!open) return;
    const usd = usdNow();
    el.noPrice.hidden = usd != null || s.step === 3;
    el.dots.forEach((d, i) => d.classList.toggle('on', i < s.step));
    setText(el.stepN, app.t('plStep', s.step));

    // 1: the piece and the price paid
    syncKarats(el.karats, s.karat, 'plk');
    el.kindF.hidden = s.karat !== 24;
    mark(el.kind, 'plbar', isBar() ? '1' : '0');
    mark(el.pay, 'pay', s.pay);
    const normal = normalOf(usd);
    setText(el.normal, normal ? app.t('plAbout', normal.price, normal.dp) : '');
    el.paidBox.hidden = s.pay !== 'other';
    if (s.pay !== 'other') el.paidErr.hidden = true;
    el.next.disabled = usd == null;

    // 2: the price of a gram on the day of the sale
    setText(el.h[2], app.t('plQ2', s.karat));
    mark(el.sell, 'sell', s.sell);
    el.guess.hidden = s.sell !== 'other';
    el.see.disabled = usd == null;
    if (usd != null) {
      setText(el.now, app.t('plGram', gram3(gramNow(usd))));
      // the figure in use goes into the box, unless the reader is typing there or what was typed could not be used
      if (Number.isFinite(s.then) && document.activeElement !== el.then && el.then.value !== String(s.then)) el.then.value = String(s.then);
      setText(el.unit, app.t('plUnit', Number.isFinite(s.then) ? guessMove(s.then, gramNow(usd)) : null));
    }

    // 3: the answer, and the price that gets the money back
    const was = s.usdUsed, plan = { grams: s.grams, karat: s.karat, bar: isBar(), paid: s.paidUsed };
    const then = was == null ? null : s.sell === 'today' ? was : s.then / gramPrice(1, s.karat);
    const out = s.step === 3 && then > 0 ? planOutcome(plan, was, then) : null;
    el.s.forEach((sec, i) => { if (sec) sec.hidden = i !== s.step || (i === 3 && !out); });
    if (!out) return;
    const guess = s.sell === 'today' ? null : s.then;
    setText(el.h[3], guess == null ? app.t('plQ3Today') : app.t('plQ3', guess));
    setText(el.head, out.profit > 0 ? app.t('plWin', out.profit, out.dp) : out.profit < 0 ? app.t('plLoss', -out.profit, out.dp) : app.t('plEven'));
    el.ans.classList.toggle('win', out.profit > 0);
    // the two figures the answer is made of: what is paid, and what a shop pays back. Today's shop price is an
    // estimate that holds the making charge and the VAT (a typed price is the reader's own, and nothing is said of
    // it). What a shop pays is the gold at that price less its cut, said under it so the sum can be checked
    const est = s.pay === 'today';
    setText(el.rPay, app.t('plRowPay', est));
    setText(el.sPay, est ? app.t('plPaySub', isBar()) : '');
    setText(el.vPay, app.t('plAmount', out.paid, out.dp));
    setText(el.sBack, app.t('plBackSub', out.value, Math.round(out.cut * 100), out.dp));
    setText(el.vBack, app.t('plAmount', out.payMid, out.dp));
    // one quiet card under the answer. A piece that would sell at a loss today starts behind, and a loss says why
    // in one plain sentence. Then the price of a gram at which this page's own answer stops being a loss, beside
    // today's: under a loss it is where the loss ends, under a gain where the gain starts. Nothing is said when a
    // sale today is already no loss
    const behind = planOutcome(plan, was, was).profit < 0, say = out.profit <= 0 || behind, why = out.profit < 0 && behind;
    el.note.hidden = !say;
    el.why.hidden = !why;
    if (why) setText(el.why, app.t('plWhy', isBar()));
    el.fact.hidden = !say;
    if (say) setText(el.fact, app.t(out.profit > 0 ? 'plFrom' : 'plFact', s.karat, coverGram(plan, was), gram3(gramNow(was))));
  }

  // Show a step from its top, with its question in focus so a screen reader starts there.
  function go(step) {
    s.step = step;
    render();
    el.sheet.scrollTop = 0;
    el.h[step].focus({ preventScroll: true });
  }

  // A typed number: null when the field is empty, NaN when it cannot be read or is out of range. An empty field
  // shows its message only when `must` is set, so nothing complains while a figure is being retyped.
  function typed(input, err, okFn, must = false) {
    const text = input.value.trim();
    const v = text === '' ? null : parseNumber(text);
    const bad = text === '' ? must : v == null || !okFn(v);
    input.setAttribute('aria-invalid', String(bad));
    err.hidden = !bad;
    if (bad) err.textContent = app.t(ambiguousComma(text) ? 'badComma' : err.dataset.t);
    return bad ? NaN : v;
  }
  // The same check when a button moves on: a field that cannot be used keeps the reader on the screen, in focus.
  function need(input, err, okFn) {
    const v = typed(input, err, okFn, true);
    if (Number.isNaN(v)) input.focus();
    return v;
  }

  el.grams.addEventListener('input', () => {
    s.grams = typed(el.grams, el.gramsErr, okGrams) ?? NaN;
    render();
  });
  el.karats.addEventListener('click', (e) => {
    const b = e.target.closest('[data-plk]');
    if (!b) return;
    const karat = Number(b.dataset.plk);
    if (karat === s.karat) return;
    s.karat = karat;
    if (karat !== 24) s.bar = false;
    s.then = null; // a gram of another karat has another price: the box is empty again
    el.then.value = '';
    clear(el.then, el.thenErr);
    render();
  });
  el.kind.addEventListener('click', (e) => {
    const b = e.target.closest('[data-plbar]');
    if (!b) return;
    s.bar = b.dataset.plbar === '1';
    render();
  });
  el.pay.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pay]');
    if (!b) return;
    s.pay = b.dataset.pay;
    // back on "another price", what the field holds is checked again: a marked field never stands without its message
    if (s.pay === 'other') s.paid = typed(el.paid, el.paidErr, okPaid);
    render();
    if (s.pay === 'other') el.paid.focus(); // "another price" is typed next
  });
  el.paid.addEventListener('input', () => { s.paid = typed(el.paid, el.paidErr, okPaid); });
  el.next.addEventListener('click', () => {
    const grams = need(el.grams, el.gramsErr, okGrams);
    if (Number.isNaN(grams)) return;
    s.grams = grams;
    if (s.pay === 'other') {
      const paid = need(el.paid, el.paidErr, okPaid);
      if (Number.isNaN(paid)) return;
      s.paid = paid;
    }
    const normal = normalOf(usdNow());
    if (s.pay === 'today' && !normal) return;
    s.paidUsed = s.pay === 'today' ? normal.price : s.paid; // the price paid, as this screen shows it now
    go(2);
  });

  el.sell.addEventListener('click', (e) => {
    const b = e.target.closest('[data-sell]');
    if (!b) return;
    s.sell = b.dataset.sell;
    render();
  });
  el.then.addEventListener('input', () => {
    const v = typed(el.then, el.thenErr, okGram);
    s.then = v == null ? NaN : round3(v); // to the three decimals the answer's heading can say
    render();
  });
  el.then.addEventListener('focus', () => el.then.select());
  // to the next whole rial up or down, from the figure in use (from today's price when the box holds nothing usable)
  const nudge = (by) => {
    const usd = usdNow();
    if (usd == null) return;
    const from = Number.isFinite(s.then) ? s.then : round3(gramNow(usd));
    s.then = Math.min(1000, Math.max(1, by > 0 ? Math.floor(from + 1e-9) + 1 : Math.ceil(from - 1e-9) - 1));
    clear(el.then, el.thenErr);
    el.then.value = String(s.then);
    render();
  };
  el.less.addEventListener('click', () => nudge(-1));
  el.more.addEventListener('click', () => nudge(1));
  el.see.addEventListener('click', () => {
    if (s.sell === 'other') {
      const then = need(el.then, el.thenErr, okGram);
      if (Number.isNaN(then)) return;
      s.then = round3(then);
    }
    s.usdUsed = usdNow(); // today's price, as this screen shows it now
    if (s.usdUsed == null) return;
    go(3);
  });
  el.back.addEventListener('click', () => go(1));
  el.again.addEventListener('click', () => {
    s.sell = 'other';
    go(2);
  });
  el.change.addEventListener('click', () => go(1));

  /** Open the calculator at its first step, with a piece to start from when it comes from the price check. */
  function openPlan(start = {}) {
    s.step = 1;
    s.karat = KARATS.includes(start.karat) ? start.karat : app.state.karat;
    s.bar = start.bar === true && s.karat === 24;
    if (Number.isFinite(start.grams)) s.grams = start.grams;
    else if (!Number.isFinite(s.grams)) s.grams = 20;
    // a price typed in the price check is "another price" here; without one, today's normal price stands
    s.pay = Number.isFinite(start.paid) ? 'other' : 'today';
    s.paid = Number.isFinite(start.paid) ? start.paid : null;
    s.sell = 'today';
    s.then = null;
    s.paidUsed = null;
    s.usdUsed = null;
    el.grams.value = String(s.grams);
    el.paid.value = s.paid == null ? '' : String(s.paid);
    el.then.value = '';
    clear(el.grams, el.gramsErr);
    clear(el.paid, el.paidErr);
    clear(el.then, el.thenErr);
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
      openPlan({ karat, bar, grams: okGrams(grams) ? grams : NaN, paid: okGrams(grams) && okPaid(paid) ? paid : NaN }); // a price only with its weight
    }
  });
  ['price', 'data', 'lang'].forEach((evt) => app.on(evt, render));
}

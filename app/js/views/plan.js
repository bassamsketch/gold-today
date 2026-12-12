import { priceTime } from '../i18n.js';
import { planOutcome, coverGram, normalPrice, guessMove } from '../plan.js';
import { buyAdvice, parseNumber, ambiguousComma } from '../calc.js';
import { gramPrice, formatNum } from '../price.js';
import { shopFor } from '../shoprates.js';
import { KARATS, MAX_PRICE } from '../config.js';
import { openSheet } from '../ui/sheet.js';
import { syncKarats } from '../ui/karats.js';

const $ = (id) => document.getElementById(id);
const gram3 = (x) => formatNum(x, 3); // today's price of a gram, written as the Today tab writes it
const plain = (x) => formatNum(x, (String(x).split('.')[1] || '').length); // a typed figure, with the decimals it has
const setText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
const okGrams = (v) => v >= 0.1 && v <= 5000;
const okPaid = (v) => v >= 1 && v <= MAX_PRICE;
const okGram = (v) => v >= 1 && v <= 1000;

/**
 * The profit calculator (owner, 2026-12-04): gold bought today and sold later. A plain calculator on
 * one screen: the weight, the karat, the purchase price and the selling price of a gram, then one result card that
 * follows them as they change, with the working folded under a link. Each price is today's price or another price.
 * Sums in rials on the reader's own figures: the page never forecasts and never says to buy.
 */
export function mount(app) {
  const el = {
    sheet: $('plan-sheet'), close: $('plan-close'), noPrice: $('pl-noprice'),
    grams: $('pl-grams'), gramsErr: $('pl-grams-err'), karats: $('pl-karats'), kindF: $('pl-kind-f'), kind: $('pl-kind'),
    pay: $('pl-pay'), normal: $('pl-normal'), paidBox: $('pl-paid-box'), paid: $('pl-paid'), paidErr: $('pl-paid-err'),
    sell: $('pl-sell'), now: $('pl-now'), thenBox: $('pl-then-box'), then: $('pl-then'), thenErr: $('pl-then-err'), move: $('pl-move'),
    res: $('pl-res'), resL: $('pl-res-l'), resV: $('pl-res-v'), vPay: $('pl-v-pay'), vBack: $('pl-v-back'), even: $('pl-even'), vEven: $('pl-v-even'),
    how: $('pl-how'), hGold: $('pl-h-gold'), hvGold: $('pl-hv-gold'), hCut: $('pl-h-cut'), hvCut: $('pl-hv-cut'), hvBack: $('pl-hv-back'), hNote: $('pl-h-note'),
  };
  // `pay` is how the purchase price is given: 'today' for the normal shop price of the piece today, 'other' for the
  // price in the field (`paid`). `sell` is the selling price of a gram: 'today' for today's gold price, 'other' for
  // the price in the field (`then`, rials a gram). A field opens empty, and while it is empty today's figure still
  // stands, so the result stays where it was until a figure is typed. A typed figure stays as typed whatever else
  // changes. `paid` and `then` are null while their field is empty and NaN when what it holds cannot be used.
  const s = { grams: 20, karat: 22, bar: false, pay: 'today', paid: null, sell: 'today', then: null };
  let open = false;

  let snapshot = null;
  const usdNow = () => snapshot?.usd ?? app.best()?.usd ?? null;
  const isBar = () => s.bar && s.karat === 24;
  // the shops' posted rate sets the normal price of jewellery, as in the price check
  const kindOf = () => ({ grams: s.grams, karat: s.karat, bar: isBar(), shop: isBar() ? null : shopFor(snapshot ? snapshot.board : app.data.shoprates, s.karat, snapshot?.captured ?? Date.now()) });
  const gramNow = (usd) => gramPrice(usd, s.karat);
  // the normal shop price of the piece today, and the decimals it is said to
  const normalOf = (usd) => {
    const kind = kindOf(), guide = usd != null && Number.isFinite(s.grams) ? buyAdvice(kind, usd) : null;
    return guide ? { price: normalPrice(kind, usd), dp: guide.dp } : null;
  };
  const mark = (group, attr, value) => group.querySelectorAll(`[data-${attr}]`).forEach((b) => {
    b.tabIndex = b.dataset[attr] === value ? 0 : -1;
    b.setAttribute('aria-checked', String(b.dataset[attr] === value));
  });
  const clear = (input, err) => {
    input.setAttribute('aria-invalid', 'false');
    err.hidden = true;
  };

  function render() {
    if (!open) return;
    const usd = usdNow();
    el.noPrice.hidden = usd != null;
    const ref = snapshot || app.best();
    $('pl-stamp').hidden = !snapshot && !ref?.old;
    if (ref) setText($('pl-stamp'), app.t('quoteTime', priceTime(app.state.lang, ref.at)));

    // the entries
    syncKarats(el.karats, s.karat, 'plk');
    el.kindF.hidden = s.karat !== 24;
    mark(el.kind, 'plbar', isBar() ? '1' : '0');
    mark(el.pay, 'pay', s.pay);
    mark(el.sell, 'sell', s.sell);
    const normal = normalOf(usd);
    setText(el.normal, normal ? app.t('plAbout', normal.price, normal.dp) : '');
    el.paidBox.hidden = s.pay !== 'other';
    if (s.pay !== 'other') el.paidErr.hidden = true;
    setText(el.now, usd == null ? '' : app.t('plGram', gram3(gramNow(usd))));
    el.thenBox.hidden = s.sell !== 'other';
    if (s.sell !== 'other') el.thenErr.hidden = true;
    // another selling price says how far it is from today's, once it differs
    const move = usd != null && s.sell === 'other' && Number.isFinite(s.then) ? guessMove(s.then, gramNow(usd)) : null;
    el.move.hidden = !move;
    if (move) setText(el.move, app.t('plMove', move));

    // the result follows the entries. Nothing shows while an entry is missing or cannot be used
    const ownPaid = s.pay === 'other' && s.paid != null, ownThen = s.sell === 'other' && s.then != null;
    const plan = { grams: s.grams, karat: s.karat, bar: isBar(), paid: ownPaid ? s.paid : normal?.price };
    const then = usd == null ? null : ownThen ? s.then / gramPrice(1, s.karat) : usd;
    const out = then > 0 ? planOutcome(plan, usd, then) : null;
    el.res.hidden = !out;
    el.how.hidden = !out;
    if (!out) return;
    const gain = out.profit > 0, loss = out.profit < 0;
    el.res.classList.toggle('win', gain);
    el.res.classList.toggle('even', !gain && !loss);
    setText(el.resL, app.t(gain ? 'plWin' : loss ? 'plLoss' : 'plEven'));
    setText(el.resV, gain || loss ? app.t('plAmount', Math.abs(out.profit), out.dp) : '');
    // the two amounts the result is the difference of
    setText(el.vPay, app.t('plAmount', out.paid, out.dp));
    setText(el.vBack, app.t('plAmount', out.payMid, out.dp));
    // the price of a gram at which this page's own result stops being a loss. It is left out when a sale at today's
    // price would be no loss either, and when the result is neither a profit nor a loss (the selling price is then
    // that price already)
    const say = loss || (gain && planOutcome(plan, usd, usd).profit < 0);
    el.even.hidden = !say;
    if (say) setText(el.vEven, app.t('plPerGram', coverGram(plan, usd)));

    // the working, one tap down: the gold at the selling price, what a shop deducts, and what is left. The deduction
    // is the difference of the two amounts shown, so the three add up
    const dec = 10 ** out.dp, cut = Math.round((out.value - out.payMid) * dec) / dec;
    setText(el.hGold, app.t('plHowGold', plain(s.grams), ownThen ? plain(s.then) : gram3(gramNow(usd))));
    setText(el.hvGold, app.t('plAmount', out.value, out.dp));
    setText(el.hCut, app.t('plHowCut', Math.round(out.cut * 100)));
    setText(el.hvCut, app.t('plAmount', cut, out.dp));
    setText(el.hvBack, app.t('plAmount', out.payMid, out.dp));
    // today's shop price holds the making charge and the VAT (a bar's, its premium). A typed price is the reader's
    // own, and nothing is said of what it holds
    setText(el.hNote, ownPaid ? '' : app.t('plHowNote', isBar()));
  }

  // A typed number: null when the field is empty, NaN when it cannot be read or is out of range (its message then
  // shows under its own field).
  function typed(input, err, okFn) {
    const text = input.value.trim();
    const v = text === '' ? null : parseNumber(text);
    const bad = text !== '' && (v == null || !okFn(v));
    input.setAttribute('aria-invalid', String(bad));
    err.hidden = !bad;
    if (bad) err.textContent = app.t(ambiguousComma(text) ? 'badComma' : err.dataset.t);
    return bad ? NaN : v;
  }
  // "Another price" opens its field, ready to type in.
  function another(input) {
    render();
    input.focus();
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
    if (!b || b.dataset.pay === s.pay) return;
    s.pay = b.dataset.pay;
    if (s.pay !== 'other') return render();
    s.paid = typed(el.paid, el.paidErr, okPaid); // what the field holds is checked again, so its message is back with it
    another(el.paid);
  });
  el.paid.addEventListener('input', () => {
    s.paid = typed(el.paid, el.paidErr, okPaid);
    render();
  });
  el.sell.addEventListener('click', (e) => {
    const b = e.target.closest('[data-sell]');
    if (!b || b.dataset.sell === s.sell) return;
    s.sell = b.dataset.sell;
    if (s.sell !== 'other') return render();
    s.then = typed(el.then, el.thenErr, okGram);
    another(el.then);
  });
  el.then.addEventListener('input', () => {
    s.then = typed(el.then, el.thenErr, okGram);
    render();
  });
  // the working opens below the result: bring it into view, so a tap on its link is seen to do something
  el.how.addEventListener('toggle', () => { if (el.how.open) el.how.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });

  /** Open the calculator, with a piece to start from when it comes from the price check. */
  function openPlan(start = {}) {
    snapshot = start.snapshot || null;
    s.karat = KARATS.includes(start.karat) ? start.karat : app.state.karat;
    s.bar = start.bar === true && s.karat === 24;
    if (Number.isFinite(start.grams)) s.grams = start.grams;
    else if (!Number.isFinite(s.grams)) s.grams = 20;
    // a price typed in the price check is "another price" here; without one, today's shop price stands
    s.pay = Number.isFinite(start.paid) ? 'other' : 'today';
    s.paid = Number.isFinite(start.paid) ? start.paid : null;
    s.sell = 'today';
    s.then = null;
    el.grams.value = String(s.grams);
    el.paid.value = s.paid == null ? '' : String(s.paid);
    el.then.value = '';
    clear(el.grams, el.gramsErr);
    clear(el.paid, el.paidErr);
    clear(el.then, el.thenErr);
    el.how.open = false;
    open = true;
    render();
    openSheet(el.sheet).then(() => { open = false; });
    el.sheet.scrollTop = 0;
  }

  el.close.addEventListener('click', () => el.sheet.close(''));
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-open-plan]')) return openPlan();
    if (e.target.closest('#pc-plan')) {
      // from the price check: the piece typed there, read from its own fields. A price comes only with its weight
      const karat = Number(document.querySelector('#pc-karats [aria-checked=true]')?.dataset.ck);
      const bar = document.querySelector('#pc-type [aria-checked=true]')?.dataset.type === 'bar';
      const grams = parseNumber($('pc-grams').value), paid = parseNumber($('pc-price').value);
      openPlan({ snapshot: app.buySnapshot, karat, bar, grams: okGrams(grams) ? grams : NaN, paid: okGrams(grams) && okPaid(paid) ? paid : NaN });
    }
  });
  ['price', 'data', 'lang'].forEach((evt) => app.on(evt, render));
}

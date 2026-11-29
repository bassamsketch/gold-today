import { offerCheck, priceCheck, parseNumber, ambiguousComma, examplePrice, exampleOffer } from '../calc.js';
import { formatNum } from '../price.js';
import { MAX_PRICE } from '../config.js';
import { lastPriceText } from '../i18n.js';
import { syncKarats } from '../ui/karats.js';

const $ = (id) => document.getElementById(id);
const PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"/></svg>';
// the offer's verdict in its burgundy box: the deal named with an icon, a note and a tip for each (owner, 2026-11-26)
const ICON = {
  good: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  fair: '<svg viewBox="0 0 24 24"><path d="M6 9.5h12M6 14.5h12"/></svg>',
  low: '<svg viewBox="0 0 24 24"><path d="M12 6.5V14M12 17.5v.5"/></svg>',
};
// the price check's verdict for a buyer: lower than usual is good, higher is high, under the gold's own value is unusual
export const PRICE_VIEW = {
  below: { head: 'pcHeadBelow', tip: 'pcTipBelow', icon: ICON.good },
  within: { head: 'pcHeadWithin', tip: 'pcTipWithin', icon: ICON.fair },
  above: { head: 'pcHeadAbove', tip: 'pcTipAbove', tipBar: 'pcTipAboveBar', icon: ICON.low },
  under: { head: 'pcHeadUnder', tip: 'pcTipUnder', icon: ICON.low },
};
export const OFFER_VIEW = {
  over: { head: 'offerHeadOver', note: 'offerNoteOver', tip: 'offerTipOver', icon: ICON.low }, // far above the gold value: not good news, a number to check
  above: { head: 'offerHeadAbove', note: 'offerNoteAbove', tip: 'offerTipAbove', icon: ICON.good },
  close: { head: 'offerHeadClose', note: 'offerNoteClose', tip: 'offerTipClose', icon: ICON.good },
  usual: { head: 'offerHeadUsual', note: 'offerNoteUsual', tip: 'offerTipUsual', icon: ICON.fair },
  low: { head: 'offerHeadLow', note: 'offerNoteLow', tip: 'offerTipLow', icon: ICON.low },
};
const okGrams = (g) => Number.isFinite(g) && g >= 0.1 && g <= 5000; // as the weight message says (BS7)
const blank = (input) => input.value.trim() === '';

/** Whether any box holds a number: a Clear button then shows beside the example (owner, 2026-11-26). */
export const hasNumbers = (...values) => values.some((v) => v.trim() !== '');

/**
 * Buy & sell tab (design 6): the price check (B1), the offer check (B2), jewellery or a bar (B3), places, the karat
 * guide and tips. Typed results change only when something is typed or chosen, never by themselves (QA19).
 */
export function mount(app) {
  const el = {
    pcExample: $('pc-example'), pcGrams: $('pc-grams'), pcGramsErr: $('pc-grams-err'), pcKarats: $('pc-karats'), pcType: $('pc-type'),
    pcPrice: $('pc-price'), pcPriceErr: $('pc-price-err'), stale: $('pc-stale'),
    result: $('pc-result'), pcBox: $('pc-box'), pcIcon: $('pc-icon'), pcMoney: $('pc-money'), pcNote: $('pc-note'), pcTip: $('pc-tip'),
    why: $('pc-why'), verdict: $('pc-verdict'), basis: $('pc-basis'), more: $('pc-more'),
    back: $('pc-back'), backU: $('pc-back-u'), per100: $('pc-per100'),
    pcPrompt: $('pc-prompt'), pcNoPrice: $('pc-noprice'),
    ocExample: $('oc-example'), offerGrams: $('offer-grams'), offerGramsErr: $('offer-grams-err'), offerKarats: $('offer-karats'),
    offerAmount: $('offer-amount'), offerAmountErr: $('offer-amount-err'), offerResult: $('offer-result'), verdictO: $('offer-verdict'),
    offerMoney: $('offer-money'), offerPrompt: $('offer-prompt'), offerNoPrice: $('offer-noprice'), offerStale: $('offer-stale'),
    offerBox: $('offer-box'), offerIcon: $('offer-icon'), offerNote: $('offer-note'), offerTip: $('offer-tip'),
    offerMore: $('offer-more'), offerBasis: $('offer-basis'),
    conv: $('pc-conv'), places: $('places'),
    pcClear: $('pc-clear'), ocClear: $('oc-clear'),
  };
  let pcK = app.state.karat;
  let pcType = 'bar'; // karat 24 is a bar or coin unless switched (design 6.1)
  let offerK = app.state.karat;
  let pcExampleOn = false, ocExampleOn = false; // an example's numbers are in the boxes (BR1)
  // the saved live price, or the last close when that is newer (design 6.1), as on every tab
  const price = () => app.best();
  const live = () => price()?.usd ?? null;
  const setErr = (input, err, on) => {
    err.hidden = !on;
    input.setAttribute('aria-invalid', String(on));
    // "1,200" could be 1200 or 1.2: the message says why it was not read, not that it is out of range
    err.textContent = app.t(on && ambiguousComma(input.value) ? 'badComma' : err.dataset.t);
  };
  // whole rials, or a tenth of a rial for a small piece (dp = 1); after a decimal the unit takes its plain form
  const money = (node, unit, v, dp = 0) => {
    node.textContent = formatNum(v, dp);
    unit.textContent = app.t('rialWord', dp ? 100 : v);
  };
  // a Clear button stands beside each example once any box holds a number; the example button never changes
  // one way to give the price: the full price the shop asks (the rate-and-making route is gone, owner 2026-11-26)
  const pcFilled = () => hasNumbers(el.pcGrams.value, el.pcPrice.value);
  const ocFilled = () => hasNumbers(el.offerGrams.value, el.offerAmount.value);

  function renderPrice() {
    const usd = live();
    const g = parseNumber(el.pcGrams.value), p = parseNumber(el.pcPrice.value);
    const gramsBad = !blank(el.pcGrams) && !okGrams(g);
    const priceBad = !blank(el.pcPrice) && !(Number.isFinite(p) && p > 0 && p <= MAX_PRICE);
    setErr(el.pcGrams, el.pcGramsErr, gramsBad);
    setErr(el.pcPrice, el.pcPriceErr, priceBad);
    el.pcClear.hidden = !pcFilled();
    el.pcType.hidden = pcK !== 24;
    const ready = okGrams(g) && Number.isFinite(p) && p > 0 && p <= MAX_PRICE;
    const r = ready && usd != null ? priceCheck({ grams: g, karat: pcK, price: p, bar: pcType === 'bar' }, usd) : null;
    el.result.hidden = !r;
    el.pcPrompt.hidden = ready || gramsBad || priceBad;
    el.pcNoPrice.hidden = !(ready && usd == null);
    if (!r) return;
    // the verdict in its burgundy box: the price named, the money, the usual extra for this piece, a tip (owner, 2026-11-26)
    const under = r.position === 'under';
    const v = PRICE_VIEW[r.position];
    el.pcBox.dataset.verdict = r.position;
    el.pcIcon.innerHTML = v.icon;
    el.verdict.textContent = app.t(v.head);
    el.pcMoney.textContent = app.t('pcMoney', r.gold, r.shown, r.dp);
    el.pcNote.textContent = !under ? app.t('pcNote', r.bar, r.position, r.usual[0], r.usual[1], r.dp)
      : r.under === 'vat' ? app.t('pcNoteUnderVat', r.vat, r.dp) : app.t('pcNoteUnder');
    el.pcTip.textContent = app.t(r.far ? (r.bar ? 'pcTipFarBar' : 'pcTipFar') : r.bar && v.tipBar ? v.tipBar : v.tip);
    el.more.hidden = under;
    if (!under) {
      el.why.textContent = app.t(r.bar ? 'pcWhyBar' : 'pcWhy', r.extraPct * 100);
      el.basis.textContent = app.t(r.bar ? 'pcBarBasis' : 'pcBasis');
    }
    money(el.back, el.backU, r.back, r.dp);
    el.per100.hidden = r.per100 == null;
    if (r.per100 != null) el.per100.textContent = app.t('pcPer100', r.per100);
    // shopping stays in rials; one line shows the price in the display currency (design 9)
    const code = app.money.code;
    el.conv.hidden = code === 'OMR';
    if (code !== 'OMR') {
      const v = app.money.conv(p);
      el.conv.textContent = app.t('pcConverted', `${app.money.fmt(v, 'total')} ${app.t('curWord', v, code)}`);
    }
    const bp = price();
    el.stale.hidden = !bp?.old; // right under the gold figure it qualifies (BS12)
    if (bp?.old) el.stale.textContent = app.t('staleUse', lastPriceText(app.state.lang, bp.at));
  }

  function renderOffer() {
    const usd = live();
    const g = parseNumber(el.offerGrams.value);
    const o = parseNumber(el.offerAmount.value);
    const gramsBad = !blank(el.offerGrams) && !okGrams(g);
    const offerBad = !blank(el.offerAmount) && !(Number.isFinite(o) && o > 0 && o <= MAX_PRICE);
    setErr(el.offerGrams, el.offerGramsErr, gramsBad);
    setErr(el.offerAmount, el.offerAmountErr, offerBad);
    el.ocClear.hidden = !ocFilled();
    const ready = okGrams(g) && Number.isFinite(o) && o > 0 && o <= MAX_PRICE;
    const res = ready && usd != null ? offerCheck({ grams: g, karat: offerK, offer: o }, usd) : null;
    el.offerResult.hidden = !res;
    el.offerPrompt.hidden = ready || gramsBad || offerBad;
    el.offerNoPrice.hidden = !(ready && usd == null);
    if (!res) return;
    const v = OFFER_VIEW[res.verdict];
    el.offerBox.dataset.verdict = res.verdict;
    el.offerIcon.innerHTML = v.icon;
    el.verdictO.textContent = app.t(v.head);
    el.offerMoney.textContent = app.t('offerMoney', res.value, res.diff, res.dir, res.dp); // in rials, not a percent (U3)
    el.offerNote.textContent = app.t(v.note, res.usual[0], res.usual[1], res.dp);
    el.offerTip.textContent = app.t(v.tip);
    el.offerBasis.textContent = app.t('offerBasis', res.cut[0], res.cut[1], res.bar); // where the usual range comes from, folded
    const bp = price();
    el.offerStale.hidden = !bp?.old; // as the price check says it (BR3)
    if (bp?.old) el.offerStale.textContent = app.t('staleUse', lastPriceText(app.state.lang, bp.at));
  }


  function renderPlaces() {
    const ar = app.state.lang === 'ar';
    el.places.replaceChildren(...(app.data.places || []).map((p) => {
      const li = document.createElement('li');
      const name = document.createElement('b');
      name.textContent = ar ? p.ar : p.en;
      const line = document.createElement('p');
      line.textContent = ar ? p.lineAr : p.lineEn;
      const links = document.createElement('div');
      links.className = 'place-links';
      const many = (p.links || []).length > 1;
      for (const l of p.links || []) {
        const a = document.createElement('a');
        a.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(l.query)}`;
        a.target = '_blank';
        a.rel = 'noopener';
        a.innerHTML = PIN;
        a.append(ar ? l.ar : l.en);
        a.setAttribute('aria-label', app.t('mapOf', ar ? p.ar : p.en, many ? (ar ? l.ar : l.en) : ''));
        links.append(a);
      }
      li.append(name, line, links);
      return li;
    }));
  }

  function syncSelectors() {
    syncKarats(el.pcKarats, pcK, 'ck');
    syncKarats(el.offerKarats, offerK, 'ok');
    const radio = (container, attr, value) => container.querySelectorAll(`[data-${attr}]`).forEach((b) => {
      const on = b.dataset[attr] === value;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', String(on));
    });
    radio(el.pcType, 'type', pcType);
  }

  // each fold says "Show details" while closed and "Hide details" while open
  document.querySelectorAll('[data-view=buysell] details.more-info').forEach((d) => d.addEventListener('toggle', () => {
    const s = d.querySelector('summary');
    s.dataset.t = d.open ? 'hideDetails' : 'showDetails';
    s.textContent = app.t(s.dataset.t);
  }));

  // Clear: back to how the section opened, with empty boxes and the family's own karat
  function clearPc() {
    el.more.open = false;
    el.pcGrams.value = el.pcPrice.value = '';
    pcExampleOn = false;
    pcK = app.state.karat;
    pcType = 'bar';
    syncSelectors();
    renderPrice();
  }
  // the examples follow today's price, so they always show the ordinary case (they sat on the edge of a band)
  function showPcExample() {
    const ex = examplePrice(live());
    el.pcGrams.value = String(ex.grams);
    el.pcPrice.value = `${ex.price}.000`;
    pcK = ex.karat;
    pcExampleOn = true;
    syncSelectors();
    renderPrice();
  }
  // starting to type a real piece while the example shows empties the boxes first, so no example number is kept (BR1)
  [el.pcGrams, el.pcPrice].forEach((i) => {
    i.addEventListener('focus', () => { if (pcExampleOn) clearPc(); });
    i.addEventListener('input', () => {
      pcExampleOn = false;
      renderPrice();
    });
  });
  el.pcKarats.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ck]');
    if (!b) return;
    pcK = Number(b.dataset.ck);
    syncSelectors();
    renderPrice();
  });
  el.pcType.addEventListener('click', (e) => {
    const b = e.target.closest('[data-type]');
    if (!b) return;
    pcType = b.dataset.type;
    syncSelectors();
    renderPrice();
  });
  el.pcExample.addEventListener('click', showPcExample);
  el.pcClear.addEventListener('click', () => {
    clearPc();
    el.pcExample.focus(); // Clear hides itself once the boxes are empty, so focus stays in the row
  });

  function clearOc() {
    el.offerMore.open = false;
    el.offerGrams.value = el.offerAmount.value = '';
    offerK = app.state.karat;
    ocExampleOn = false;
    syncSelectors();
    renderOffer();
  }
  [el.offerGrams, el.offerAmount].forEach((i) => {
    i.addEventListener('focus', () => { if (ocExampleOn) clearOc(); }); // (BR1)
    i.addEventListener('input', () => {
      ocExampleOn = false;
      renderOffer();
    });
  });
  el.offerKarats.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ok]');
    if (!b) return;
    offerK = Number(b.dataset.ok);
    syncSelectors();
    renderOffer();
  });
  el.ocClear.addEventListener('click', () => {
    clearOc();
    el.ocExample.focus();
  });
  el.ocExample.addEventListener('click', () => {
    const ex = exampleOffer(live());
    el.offerGrams.value = String(ex.grams);
    el.offerAmount.value = `${ex.offer}.000`;
    offerK = ex.karat;
    ocExampleOn = true;
    syncSelectors();
    renderOffer();
  });

  app.on('price', () => {
    if (!el.pcNoPrice.hidden) renderPrice(); // waiting for the first price
    if (!el.offerNoPrice.hidden) renderOffer();
  });
  app.on('lang', () => {
    renderPlaces();
    renderPrice();
    renderOffer();
    requestAnimationFrame(syncSelectors); // the karat underlines move with the text direction (BS2)
  });
  app.on('currency', () => {
    renderPrice();
  });
  // a karat chosen on Today carries over to a check whose boxes are still empty (it did only after a reload)
  app.on('karat', () => {
    if (!pcFilled()) pcK = app.state.karat;
    if (!ocFilled()) offerK = app.state.karat;
    syncSelectors();
    renderPrice();
    renderOffer();
  });
  app.on('data', () => {
    renderPlaces();
    if (!el.pcNoPrice.hidden) renderPrice();
    if (!el.offerNoPrice.hidden) renderOffer(); // (BS8)
  });
  app.on('view', (v) => { if (v === 'buysell') requestAnimationFrame(syncSelectors); });
  renderPrice();
  renderOffer();
  renderPlaces();
  syncSelectors();
}

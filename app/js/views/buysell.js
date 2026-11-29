import { buyAdvice, sellAdvice, parseNumber, ambiguousComma, examplePrice, exampleOffer } from '../calc.js';
import { formatNum } from '../price.js';
import { MAX_PRICE } from '../config.js';
import { lastPriceText, dayMonth } from '../i18n.js';
import { shopFor } from '../shoprates.js';
import { syncKarats } from '../ui/karats.js';

const $ = (id) => document.getElementById(id);
const PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"/></svg>';
// the offer's verdict in its burgundy box: the deal named with an icon, a note and a tip for each (owner, 2026-11-26)
const ICON = {
  good: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  fair: '<svg viewBox="0 0 24 24"><path d="M6 9.5h12M6 14.5h12"/></svg>',
  low: '<svg viewBox="0 0 24 24"><path d="M12 6.5V14M12 17.5v.5"/></svg>',
};
// The buying helper's answer: the price named against the normal range, with an icon (owner, 2026-11-29).
export const BUY_VIEW = {
  under: { head: 'baHeadUnder', icon: ICON.low },
  atcost: { head: 'baHeadAtcost', icon: ICON.fair },
  below: { head: 'baHeadBelow', icon: ICON.good },
  within: { head: 'baHeadWithin', icon: ICON.fair },
  above: { head: 'baHeadAbove', icon: ICON.low },
  far: { head: 'baHeadFar', icon: ICON.low },
};
export const SELL_VIEW = {
  over: { head: 'saHeadOver', tip: 'saTipOver', icon: ICON.low },
  good: { head: 'saHeadGood', tip: 'saTipGood', icon: ICON.good },
  usual: { head: 'saHeadUsual', tip: 'saTipUsual', icon: ICON.fair },
  low: { head: 'saHeadLow', tip: 'saTipLow', icon: ICON.low },
  vlow: { head: 'saHeadVlow', tip: 'saTipLow', icon: ICON.low },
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
    result: $('pc-result'), pcBox: $('pc-box'), pcIcon: $('pc-icon'), pcNote: $('pc-note'), pcTip: $('pc-tip'),
    why: $('pc-why'), verdict: $('pc-verdict'), basis: $('pc-basis'), more: $('pc-more'),
    back: $('pc-back'), backU: $('pc-back-u'), per100: $('pc-per100'),
    pcPrompt: $('pc-prompt'), pcNoPrice: $('pc-noprice'),
    ocExample: $('oc-example'), offerGrams: $('offer-grams'), offerGramsErr: $('offer-grams-err'), offerKarats: $('offer-karats'),
    offerAmount: $('offer-amount'), offerAmountErr: $('offer-amount-err'), offerResult: $('offer-result'), verdictO: $('offer-verdict'),
    offerPrompt: $('offer-prompt'), offerNoPrice: $('offer-noprice'), offerStale: $('offer-stale'),
    offerBox: $('offer-box'), offerIcon: $('offer-icon'), offerNote: $('offer-note'), offerTip: $('offer-tip'),
    offerMore: $('offer-more'), offerBasis: $('offer-basis'),
    pcRows: $('pc-rows'), pcGuide: $('pc-guide'), pcGuideGold: $('pc-guide-gold'), pcGuideFair: $('pc-guide-fair'),
    pcGuideStale: $('pc-guide-stale'), offerGuideStale: $('offer-guide-stale'), pcGuideShop: $('pc-guide-shop'), pcShop: $('pc-shop'),
    offerRows: $('offer-rows'), offerGuide: $('offer-guide'), offerGuideValue: $('offer-guide-value'), offerGuideFair: $('offer-guide-fair'),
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

  // one line of the receipt in a result box: a label, an optional small line under it, and an amount
  const row = (label, amount, sub, cls) => {
    const d = document.createElement('div');
    if (cls) d.className = cls;
    const dt = document.createElement('dt');
    dt.textContent = label;
    if (sub) {
      const small = document.createElement('small');
      small.textContent = sub;
      dt.append(small);
    }
    const dd = document.createElement('dd');
    dd.append(amount);
    d.append(dt, dd);
    return d;
  };
  // "1,573 rials" with the number in the numeral face; a tenth of a rial for a small piece (dp = 1)
  const amount = (v, dp) => {
    const frag = document.createDocumentFragment(), n = document.createElement('span');
    n.className = 'num';
    n.textContent = v < 0 ? `−${formatNum(-v, dp)}` : formatNum(v, dp); // a true minus sign for an amount taken off
    frag.append(n, ` ${app.t('rialWord', dp ? 100 : Math.abs(v))}`);
    return frag;
  };

  // The buying helper (owner, 2026-11-29). With a weight alone it already says what the gold costs and what a
  // normal shop price is. With the shop's price it lays that price out: the gold, the making with the shop's
  // profit, the VAT, then the normal range and how far this price is from it.
  function renderPrice() {
    const usd = live();
    const g = parseNumber(el.pcGrams.value), p = parseNumber(el.pcPrice.value);
    const okP = Number.isFinite(p) && p > 0 && p <= MAX_PRICE;
    const gramsBad = !blank(el.pcGrams) && !okGrams(g);
    const priceBad = !blank(el.pcPrice) && !okP;
    setErr(el.pcGrams, el.pcGramsErr, gramsBad);
    setErr(el.pcPrice, el.pcPriceErr, priceBad);
    el.pcClear.hidden = !pcFilled();
    el.pcType.hidden = pcK !== 24;
    // the gram rate Oman's shops posted for this karat, read daily: the normal range follows it (null: a fixed range)
    const shop = shopFor(app.data.shoprates, pcK);
    const shopLine = shop ? app.t('baShopRate', shop.posted, pcK, dayMonth(app.state.lang, shop.asOf), shop.source) : '';
    const input = { grams: g, karat: pcK, bar: pcType === 'bar', shop };
    const known = okGrams(g) && usd != null;
    const r = known && okP ? buyAdvice({ ...input, price: p }, usd) : null;
    const guide = known && !r && !priceBad ? buyAdvice(input, usd) : null;
    el.result.hidden = !r;
    el.pcGuide.hidden = !guide;
    el.pcNoPrice.hidden = !(okGrams(g) && usd == null);
    el.pcPrompt.hidden = Boolean(r || guide) || gramsBad || priceBad || !el.pcNoPrice.hidden;
    const bp = price();
    if (guide) {
      el.pcGuideGold.textContent = app.t('baGuideGold', guide.gold, guide.dp);
      el.pcGuideFair.textContent = app.t('baGuideFair', guide.fair[0], guide.fair[1], guide.bar, guide.dp);
      el.pcGuideShop.hidden = !shop || guide.bar;
      if (shop && !guide.bar) el.pcGuideShop.textContent = shopLine;
      el.pcGuideStale.hidden = !bp?.old; // an old price names its time here too (review, 2026-11-29)
      if (bp?.old) el.pcGuideStale.textContent = app.t('staleUse', lastPriceText(app.state.lang, bp.at));
    }
    if (!r) return;
    const v = BUY_VIEW[r.position], dp = r.dp;
    el.pcBox.dataset.verdict = r.position;
    el.pcIcon.innerHTML = v.icon;
    el.verdict.textContent = app.t(v.head);
    const rows = [row(app.t('baRowGold'), amount(r.gold, dp))];
    if (r.making < 0) {
      rows.push(row(app.t('baRowShort'), amount(r.making, dp))); // a minus amount, so the rows still add up to the price
    } else {
      // what the shop adds over the gold: for jewellery the making with its profit, a gram; for a bar its extra, in percent
      const extra = r.making > 0 ? amount(r.making, dp) : app.t('baNone');
      const sub = r.making > 0 ? (r.bar ? app.t('baPct', r.pct) : app.t('baPerGram', r.perGram)) : null;
      rows.push(row(app.t(r.bar ? 'baRowExtra' : 'baRowMaking'), extra, sub));
    }
    if (!r.bar) rows.push(row(app.t('baRowVat'), amount(r.vat, dp)));
    rows.push(row(app.t('baRowPrice'), amount(r.paid, dp), null, 'sum'));
    el.pcRows.replaceChildren(...rows);
    el.pcNote.textContent = app.t('baGuideFair', r.fair[0], r.fair[1], r.bar, dp);
    el.pcTip.textContent = r.position === 'under' ? app.t('baTipUnder')
      : r.position === 'far' || r.position === 'atcost' ? app.t(r.position === 'far' ? 'baTipFar' : 'baTipAtcost', r.gap, r.bar, dp)
        : app.t({ below: 'baTipBelow', within: 'baTipWithin', above: 'baTipAbove' }[r.position], r.gap, dp, r.upper);
    // folded: how the making compares, where the range comes from, and what comes back on a sale
    el.why.hidden = r.bar;
    el.pcShop.hidden = r.bar || r.shopMaking == null;
    if (!r.bar && r.shopMaking != null) {
      // with the posted rate: that rate, then what the price leaves for the making charge alone
      el.pcShop.textContent = shopLine;
      el.why.textContent = r.shopMaking > 0 ? app.t('baWhyShop', r.shopMaking, r.makingRange[0], r.makingRange[1]) : app.t('baWhyShopNone', r.makingRange[0], r.makingRange[1]);
    } else if (!r.bar) el.why.textContent = r.making > 0 ? app.t('baWhy', r.perGram, r.typical[0], r.typical[1]) : app.t('baWhyNone', r.typical[0], r.typical[1]);
    el.basis.textContent = r.bar ? app.t('baBarBasis', r.band[0], r.band[1]) : app.t('baBasis');
    money(el.back, el.backU, r.back, dp);
    el.per100.textContent = app.t('pcPer100', Math.round((r.back / r.paid) * 100));
    // shopping stays in rials; one line shows the price in the display currency (design 9)
    const code = app.money.code;
    el.conv.hidden = code === 'OMR';
    if (code !== 'OMR') {
      const c = app.money.conv(p);
      el.conv.textContent = app.t('pcConverted', `${app.money.fmt(c, 'total')} ${app.t('curWord', c, code)}`);
    }
    el.stale.hidden = !bp?.old; // right under the gold figure it qualifies (BS12)
    if (bp?.old) el.stale.textContent = app.t('staleUse', lastPriceText(app.state.lang, bp.at));
  }

  // The selling helper: the gold's value, what shops usually pay for it, then the offer laid out with what the
  // shop keeps and how far the offer is from the usual range.
  function renderOffer() {
    const usd = live();
    const g = parseNumber(el.offerGrams.value), o = parseNumber(el.offerAmount.value);
    const okO = Number.isFinite(o) && o > 0 && o <= MAX_PRICE;
    const gramsBad = !blank(el.offerGrams) && !okGrams(g);
    const offerBad = !blank(el.offerAmount) && !okO;
    setErr(el.offerGrams, el.offerGramsErr, gramsBad);
    setErr(el.offerAmount, el.offerAmountErr, offerBad);
    el.ocClear.hidden = !ocFilled();
    const input = { grams: g, karat: offerK };
    const known = okGrams(g) && usd != null;
    const res = known && okO ? sellAdvice({ ...input, offer: o }, usd) : null;
    const guide = known && !res && !offerBad ? sellAdvice(input, usd) : null;
    el.offerResult.hidden = !res;
    el.offerGuide.hidden = !guide;
    el.offerNoPrice.hidden = !(okGrams(g) && usd == null);
    el.offerPrompt.hidden = Boolean(res || guide) || gramsBad || offerBad || !el.offerNoPrice.hidden;
    if (guide) {
      el.offerGuideValue.textContent = app.t('saGuideValue', guide.value, guide.dp);
      el.offerGuideFair.textContent = app.t('saGuideFair', guide.fair[0], guide.fair[1], guide.dp);
      const old = price();
      el.offerGuideStale.hidden = !old?.old;
      if (old?.old) el.offerGuideStale.textContent = app.t('staleUse', lastPriceText(app.state.lang, old.at));
    }
    if (!res) return;
    const v = SELL_VIEW[res.verdict], dp = res.dp;
    el.offerBox.dataset.verdict = res.verdict;
    el.offerIcon.innerHTML = v.icon;
    el.verdictO.textContent = app.t(v.head);
    el.offerRows.replaceChildren(
      row(app.t('saRowValue'), amount(res.value, dp)),
      res.keeps >= 0 ? row(app.t('saRowKeeps'), amount(res.keeps, dp), app.t('saPct', res.pct)) : row(app.t('saRowAbove'), amount(-res.keeps, dp)),
      row(app.t('saRowOffer'), amount(res.paid, dp), null, 'sum'),
    );
    el.offerNote.textContent = app.t('saGuideFair', res.fair[0], res.fair[1], dp);
    el.offerTip.textContent = app.t(v.tip, res.gap, dp);
    // folded: where the usual range comes from, and that an exchange for new jewellery often gives more
    el.offerBasis.textContent = `${app.t('offerBasis', res.cut[0], res.cut[1], res.bar)} ${app.t('saExchange')}`;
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
    // the posted shop rates arrive with the data: the answer shown from a weight alone takes them in, while a
    // result for a typed price stays as it is until something is typed (QA19)
    if (!el.pcNoPrice.hidden || el.result.hidden) renderPrice();
    if (!el.offerNoPrice.hidden) renderOffer(); // (BS8)
  });
  app.on('view', (v) => { if (v === 'buysell') requestAnimationFrame(syncSelectors); });
  renderPrice();
  renderOffer();
  renderPlaces();
  syncSelectors();
}

import { packList, readBackup } from '../backup.js';
import { addedBy } from '../store.js';
import { muscatDate } from '../history.js';
import { dayMonthYear } from '../i18n.js';
import { isInstalled, isIos } from '../install.js';
import { openSheet, closeOnBackdrop } from '../ui/sheet.js';
import { shareTextOnly } from '../ui/share.js';
import { pieceLine } from './mygold.js';

const $ = (id) => document.getElementById(id);

/**
 * The backup of My gold. Saving gives one message, to send or to copy: the list in words, and a link that holds it
 * (backup.js). Restoring reads that message pasted here, or its link opened on any phone, shows what it holds, and
 * adds only what the list does not have yet. Nothing is added without a tap, and nothing is ever replaced.
 */
export function mount(app) {
  const el = {
    sheet: $('backup-sheet'), title: $('backup-title'), panes: $('backup-panes'), copy: $('backup-copy'),
    paste: $('restore-paste'), box: $('restore-box'), text: $('restore-text'), err: $('restore-err'),
    found: $('restore-found'), count: $('restore-count'), list: $('restore-list'), same: $('restore-same'), left: $('restore-left'),
    add: $('restore-add'), ios: $('restore-ios'), done: $('gold-restored'),
  };
  let found = null; // the pieces read from a message or a link
  let copied = 0;

  const message = () => [
    app.t('backupHead', dayMonthYear(app.state.lang, muscatDate(Date.now()))),
    ...app.state.pieces.map((p) => `• ${pieceLine(app, p, true)}`),
    '',
    app.t('backupFoot'),
    location.origin + location.pathname + packList(app.state.pieces),
  ].join('\n');

  function show(pane) {
    for (const b of el.panes.children) {
      const on = b.dataset.pane === pane;
      b.setAttribute('aria-pressed', String(on));
      $(b.dataset.pane).hidden = !on;
    }
  }

  function renderFound() {
    el.found.hidden = !found;
    if (!found) return;
    const { add, same, left } = addedBy(app.state.pieces, found);
    const news = add.length + left > 0;
    el.count.textContent = app.t(news ? 'restoreFound' : 'restoreAll', found.length);
    el.list.replaceChildren(...found.map((p) => {
      const li = document.createElement('li');
      li.textContent = pieceLine(app, p, true);
      return li;
    }));
    el.same.hidden = !same || !news;
    el.same.textContent = app.t('restoreSame', same);
    el.left.hidden = !left;
    el.left.textContent = app.t('restoreLeft', left);
    el.add.hidden = !add.length;
    el.add.disabled = false;
    el.add.textContent = app.t('restoreAdd', add.length);
  }

  /** Read a pasted text, or a link; a link that was read needs no box to paste into. */
  function read(text, link = false) {
    const { pieces, cut } = readBackup(text);
    found = pieces;
    el.box.hidden = link && Boolean(pieces);
    el.err.hidden = Boolean(pieces) || !text.trim();
    el.err.textContent = app.t(cut ? 'restoreCut' : 'restoreNone');
    el.text.setAttribute('aria-invalid', String(!el.err.hidden));
    renderFound();
  }

  function open(pane, link = '') {
    // without pieces there is nothing to save, and a link has one purpose: only the restoring then
    el.panes.hidden = !app.state.pieces.length || Boolean(link);
    el.title.textContent = app.t(el.panes.hidden ? 'restoreTitle' : 'backup');
    el.copy.textContent = app.t('backupCopy');
    el.ios.hidden = !isIos() || isInstalled();
    el.text.value = '';
    el.done.hidden = true;
    read(link, true);
    show(pane);
    return openSheet(el.sheet);
  }

  /** A backup link: out of the address first, so the list does not stay in it, then the restoring over My gold. */
  function openLink(link) {
    history.replaceState({ view: app.view }, '', location.pathname + location.search);
    app.setView('gold');
    open('backup-restore', link);
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch { /* an older phone, or not allowed: the way before the clipboard had an interface */ }
    const area = document.createElement('textarea');
    area.value = text;
    el.sheet.append(area); // inside the open sheet, where it can be selected
    area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* said below */ }
    area.remove();
    return ok;
  }

  $('backup-open').addEventListener('click', () => open('backup-save'));
  $('restore-open').addEventListener('click', () => open('backup-restore'));
  $('backup-close').addEventListener('click', () => el.sheet.close());
  closeOnBackdrop(el.sheet);
  el.panes.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pane]');
    if (b) show(b.dataset.pane);
  });
  $('backup-send').addEventListener('click', () => shareTextOnly(app, message()));
  el.copy.addEventListener('click', async () => {
    el.copy.textContent = app.t(await copy(message()) ? 'backupCopied' : 'backupNoCopy');
    clearTimeout(copied);
    copied = setTimeout(() => { el.copy.textContent = app.t('backupCopy'); }, 3000);
  });
  el.paste.hidden = !navigator.clipboard?.readText;
  el.paste.addEventListener('click', async () => {
    try {
      el.text.value = await navigator.clipboard.readText();
      read(el.text.value);
    } catch {
      el.text.focus(); // not allowed: the phone's own paste still works in the box
    }
  });
  el.text.addEventListener('input', () => read(el.text.value));
  el.add.addEventListener('click', async () => {
    el.add.disabled = true;
    const n = await app.addPieces(found);
    if (n) navigator.storage?.persist?.()?.catch(() => {});
    el.sheet.close('add');
    if (!n) return;
    el.done.textContent = app.t('restored', n);
    el.done.hidden = false;
    window.scrollTo({ top: 0 }); // where the message is, and the value of the whole list
  });
  app.on('pieces', renderFound); // another tab may change the list meanwhile
  app.on('view', (view) => { if (view !== 'gold') el.done.hidden = true; });
  app.on('lang', () => { el.done.hidden = true; });

  addEventListener('hashchange', () => { if (location.hash.startsWith('#list=')) openLink(location.hash); });
  if (app.link) openLink(app.link);
}

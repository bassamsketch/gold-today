// My gold in one message: the whole list packed into the end of a link, to bring it back on a new phone, or in the
// app on an iPhone's home screen, which keeps a list of its own. The packed part comes after the '#' of the address,
// so no server ever receives it: the list goes only where the reader sends the message.
import { validatePiece, okPaid, okBoughtYm } from './gold.js';
import { MAX_PIECES } from './config.js';

const LINK = /#list=1\.([\w-]+)\.([0-9a-z]{7})/g;

/** Seven letters and digits worked out from the packed text (FNV-1a): a link that lost a part no longer matches them. */
function sumOf(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36).padStart(7, '0');
}

const toBase64 = (text) => btoa(String.fromCharCode(...new TextEncoder().encode(text))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromBase64 = (body) => new TextDecoder().decode(Uint8Array.from(atob(body.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

/** The end of a backup link for these pieces: '#list=1.', the packed list, a dot and its seven check letters. */
export function packList(pieces) {
  const body = toBase64(JSON.stringify(pieces.map((p) => {
    const row = [p.id, p.name, p.grams, p.karat, p.bar == null ? null : Number(p.bar), p.boughtPrice, p.boughtYm];
    while (row.at(-1) == null) row.pop();
    return row;
  })));
  return `#list=1.${body}.${sumOf(body)}`;
}

// each piece passes the checks of one typed by hand (gold.js); it keeps its id, or gets a new one when that is no id
function unpack(body) {
  try {
    const ids = new Set(), fresh = (id) => typeof id === 'string' && id.length <= 40 && !ids.has(id) && Boolean(ids.add(id));
    return JSON.parse(fromBase64(body)).slice(0, MAX_PIECES).map(([id, name, grams, karat, bar, paid, ym]) => validatePiece({
      id: fresh(id) ? id : null, name, grams, karat, bar: bar == null ? undefined : bar === 1, boughtPrice: okPaid(paid) ? paid : null, boughtYm: okBoughtYm(ym) ? ym : null,
    })).filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * The pieces of the backup in a text: a link alone, or the whole message pasted with anything around it. When a chat
 * is pasted with several backups, the last one is read. { pieces, cut }: `pieces` is null when no backup can be read,
 * and `cut` then says that a backup link is there but not whole.
 */
export function readBackup(text) {
  const raw = String(text ?? '').replace(/%23/g, '#').replace(/%3D/gi, '=');
  // as it stands first; then without spaces, line ends and invisible marks, which a mail program may put into a long link
  for (const s of [raw, raw.replace(/[\s\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '')]) {
    for (const [, body, sum] of [...s.matchAll(LINK)].reverse()) {
      const pieces = sumOf(body) === sum ? unpack(body) : [];
      if (pieces.length) return { pieces, cut: false };
    }
  }
  return { pieces: null, cut: raw.includes('#list=') };
}

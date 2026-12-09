// The stored page (a document's HTML copy) against the text that is searched. Pure JavaScript, shared by the browser (when a Word file is read)
// and the tests.
//
// Why: a document's HTML used to be cut at a fixed length with no regard for what was being cut. A Word file with one large picture (the picture is
// stored inside the HTML as a very long block of text) lost everything after the picture from its stored page, while the searchable text stayed
// complete. So readers saw a shorter page than the search used. fitHtml now keeps a page within its limit WITHOUT cutting through anything,
// and htmlGap finds a page that does not hold all of its text.

import { decode } from './chunking.js';

export const HTML_LIMIT = 150000;
const VOID = new Set(['br', 'img', 'hr', 'col']);
const PICTURE_NOTE = '<p><em>[A picture here was too large to keep in this page.]</em></p>';

/* Make `html` fit within `limit` characters. The largest pictures are replaced by a short note first (they are what makes a page long); only if the
   page is still too long is it cut, and then at the end of a paragraph, list item, heading or table row, with every open list or table closed.
   -> { html, droppedPictures, cut } */
export function fitHtml(html, limit = HTML_LIMIT) {
  let out = String(html || '');
  if (out.length <= limit) return { html: out, droppedPictures: 0, cut: false };
  let droppedPictures = 0;
  const pictures = [...out.matchAll(/<img\b[^>]*>/gi)].map((m) => ({ at: m.index, len: m[0].length })).sort((a, b) => b.len - a.len);
  const drop = [];
  let length = out.length;
  for (const p of pictures) {
    if (length <= limit) break;
    drop.push(p);
    length -= p.len - PICTURE_NOTE.length;
  }
  for (const p of drop.sort((a, b) => b.at - a.at)) { out = out.slice(0, p.at) + PICTURE_NOTE + out.slice(p.at + p.len); droppedPictures++; }
  if (out.length <= limit) return { html: out, droppedPictures, cut: false };

  // still too long: cut at the last place where a block ends, then close whatever is still open
  const head = out.slice(0, limit);
  const ends = [...head.matchAll(/<\/(?:p|li|h[1-6]|tr|blockquote|table|ul|ol)>/gi)];
  const last = ends.length ? ends[ends.length - 1] : null;
  const kept = last ? head.slice(0, last.index + last[0].length) : '';
  const open = [];
  for (const m of kept.matchAll(/<(\/?)([a-z][a-z0-9]*)\b[^>]*?(\/?)>/gi)) {
    const name = m[2].toLowerCase();
    if (VOID.has(name) || m[3]) continue;
    if (m[1]) { const i = open.lastIndexOf(name); if (i >= 0) open.length = i; } else open.push(name);
  }
  return { html: kept + open.reverse().map((n) => `</${n}>`).join(''), droppedPictures, cut: true };
}

const alnum = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''); // letters and digits only: spacing, bullets and list numbers do not matter

/* The paragraphs of `text` (20 or more letters) that are not in the page. Nothing to compare when there is no page. -> { total, missing: [paragraph, ..] } */
export function htmlGap(text, html) {
  if (!html || !String(html).trim()) return { total: 0, missing: [] };
  const page = alnum(decode(String(html).replace(/<[^>]*>/g, '')));
  // a list number or bullet in the text is drawn by the page, not stored in it
  const lines = String(text || '').split(/\r?\n/).map((l) => l.trim().replace(/^(?:\d+(?:\.\d+)*[.):]|[\u2022*-])\s+/, '')).filter((l) => alnum(l).length >= 20);
  return { total: lines.length, missing: lines.filter((l) => !page.includes(alnum(l))) };
}

/* Is the gap big enough to tell someone about? A couple of odd lines happen (a footer, a page number); a missing section does not. */
export const isRealGap = (gap) => gap.missing.length >= 2 && gap.missing.length / Math.max(gap.total, 1) >= 0.03;

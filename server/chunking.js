// Shared by the browser (local mode) and the server (hosted mode: indexing when a document is saved, and the fallback search),
// so both cut a document into exactly the same chunks.
//
// Version 2 (CHUNK_VERSION) differs from the first version in three ways:
//   1. Section headings are recognised even when the text numbers or decorates them ("4. Acquisition Criteria", "## Pricing:").
//   2. A table is kept together as one line per row, each cell labelled with its column ("Debtor Type: Avoider; Behaviour: ..."), so a
//      chunk that holds part of a table still says what every value means. The rows come from the stored HTML; if the HTML does not
//      match the text, the text is used as it is.
//   3. Every chunk carries `context` (the material's title and industry) for the keyword and meaning search, so the company name is
//      part of every chunk and not only of the ones that happen to mention it.

export const CHUNK_VERSION = 2;

const squash = (s) => String(s || '').replace(/\s+/g, ' ').trim(); // \s also matches a non-breaking space

/* A heading as the search sees it: no numbering, bullets, markdown marks, trailing colon or case. "4. Acquisition Criteria:" -> "acquisition criteria" */
export function normHeading(line) {
  return squash(line)
    .replace(/^[#>*\u2022\s-]+/, '')
    .replace(/^(?:section|part|chapter)\s+\d+[.:)-]*\s*/i, '')
    .replace(/^(?:\d+(?:\.\d+)*[.):-]?|[IVXLC]+[.):-]|[A-Z][.):-])\s+/, '') // "4. ", "2.1 ", "IV) ", "B. " (capital letters only, so a word is never cut)
    .replace(/[*_`]+/g, '')
    .replace(/[\s:;.\u2013\u2014-]+$/, '')
    .toLowerCase();
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
export const decode = (s) => s.replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, e) => {
  const k = e.toLowerCase();
  if (ENTITIES[k] !== undefined) return ENTITIES[k];
  if (k.startsWith('#x')) return String.fromCodePoint(parseInt(k.slice(2), 16));
  if (k[0] === '#') return String.fromCodePoint(parseInt(k.slice(1), 10));
  return m;
});
/* the paragraphs inside one table cell, as the text extraction would have put them on separate lines */
const cellParagraphs = (html) => decode(html.replace(/<\/(?:p|li|div|h[1-6])>|<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, ''))
  .split('\n').map(squash).filter(Boolean);

/* Every simple table of the HTML as { header: [..] | null, rows: [[cell, ..], ..] } where a cell is its list of paragraphs.
   A table with a table inside it is skipped (it cannot be read reliably). */
export function readTables(html) {
  const out = [];
  for (const m of String(html || '').matchAll(/<table\b[\s\S]*?<\/table>/gi)) {
    const t = m[0];
    if ((t.match(/<table\b/gi) || []).length > 1) continue;
    const rows = [];
    for (const r of t.matchAll(/<tr\b[\s\S]*?<\/tr>/gi)) {
      const cells = [...r[0].matchAll(/<t([hd])\b[^>]*>([\s\S]*?)<\/t\1>/gi)];
      if (cells.length) rows.push({ allTh: cells.every((c) => c[1].toLowerCase() === 'h'), cells: cells.map((c) => cellParagraphs(c[2])) });
    }
    if (!rows.length) continue;
    const hasHeader = rows.length > 1 && rows[0].allTh;
    out.push({ header: hasHeader ? rows[0].cells.map((c) => c.join(' ')) : null, rows: (hasHeader ? rows.slice(1) : rows).map((r) => r.cells), all: rows.map((r) => r.cells) });
  }
  return out;
}

/* Is this a table of data worth keeping row by row? Not when it is only the page layout: a table whose cells hold whole sections of prose, or whose
   cells are the section headings themselves (some documents put every lever and its text in a two-column table). Those are left as the text has them. */
const LAYOUT_CELL = 100;
function isDataTable(tb, paragraphs, headingKeys) {
  if (paragraphs.some((p) => headingKeys.has(normHeading(p)))) return false;
  if (tb.header) return true;
  return tb.rows.length >= 2 && paragraphs.every((p) => p.length <= LAYOUT_CELL);
}

/* One line per table row. With a header: "Column: value; Column: value". Without: "value | value". */
const rowLine = (header, cells) => cells
  .map((c, i) => ({ label: header && header[i], text: c.join(' ') }))
  .filter((c) => c.text)
  .map((c) => (c.label ? `${c.label}: ${c.text}` : c.text))
  .join(header ? '; ' : ' | ');

/* `lines` are the document text split into trimmed, non-empty lines. A table whose cells appear in that text one per line is replaced
   by one line per row (each one is also added to `rowLines`, so the chunker knows not to cut or repeat them). A table that cannot be found
   in the text is left alone. Returns the new lines. */
export function foldTables(lines, html, rowLines = new Set(), headingKeys = new Set()) {
  const tables = readTables(html);
  if (!tables.length) return lines;
  const norm = lines.map(squash);
  const out = [];
  let cursor = 0;
  for (const tb of tables) {
    const expected = tb.all.flat(2); // every paragraph of every cell, in reading order
    if (!expected.length || !isDataTable(tb, expected, headingKeys)) continue;
    let at = -1;
    for (let i = cursor; i + expected.length <= norm.length; i++) {
      if (norm[i] !== expected[0]) continue;
      if (expected.every((e, k) => norm[i + k] === e)) { at = i; break; }
    }
    if (at < 0) continue;
    out.push(...lines.slice(cursor, at));
    const made = tb.rows.map((r) => rowLine(tb.header, r)).filter(Boolean);
    made.forEach((l) => rowLines.add(l));
    out.push(...made);
    cursor = at + expected.length;
  }
  out.push(...lines.slice(cursor));
  return out;
}

/* Split a document into ~800-character chunks on line boundaries.
   A chunk NEVER crosses a section heading, so the heading stored with a chunk is always exactly where its text came from
   (a citation can then open the right section). Inside one section, consecutive chunks overlap slightly so a sentence is not cut in half. */
export function chunkDocument(doc, size = 800, overlap = 160) {
  const headings = new Map(); // normalised heading -> the heading as the document's sections spell it
  for (const s of doc.sections || []) {
    const h = String(s.heading || '').trim();
    if (h && !headings.has(normHeading(h))) headings.set(normHeading(h), h);
  }
  const rows = new Set();
  const lines = foldTables(String(doc.full_text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean), doc.html, rows, new Set(headings.keys()));
  const context = [doc.title, doc.industry].map(squash).filter(Boolean).join(' - ');
  const chunks = [];
  let buf = '';
  let fresh = 0; // characters in buf that are not carried over from the previous chunk
  let heading = '';
  const emit = () => {
    if (fresh > 0 && buf.trim().length > 40) chunks.push({ doc_id: doc.id, pos: chunks.length, title: doc.title, industry: doc.industry, context, heading, text: buf.trim() });
  };
  /* The end of a chunk that starts the next one, so a sentence is not cut in half: whole trailing lines that fit the overlap, never part of a
     table row; for a long paragraph, its last sentence(s). */
  const carry = (text) => {
    if (text.length <= overlap) return '';
    const ls = text.split('\n');
    const keep = [];
    let n = 0;
    for (let i = ls.length - 1; i >= 0; i--) {
      if (rows.has(ls[i]) || n + ls[i].length + 1 > overlap) break;
      keep.unshift(ls[i]);
      n += ls[i].length + 1;
    }
    if (keep.length) return keep.join('\n');
    const last = ls[ls.length - 1];
    if (rows.has(last)) return '';
    const tail = last.slice(Math.max(0, last.length - overlap));
    const stop = /[.!?]["\u201d')\]]*\s+(?=\S)/.exec(tail);
    if (stop) return tail.slice(stop.index + stop[0].length);
    const sp = tail.search(/\s/);
    return sp >= 0 ? tail.slice(sp + 1) : tail;
  };
  const nextWithinSection = () => {
    emit();
    buf = carry(buf);
    fresh = 0;
  };
  for (const line of lines) {
    const known = line.length <= 160 ? headings.get(normHeading(line)) : undefined;
    if (known) { emit(); buf = ''; fresh = 0; heading = known; } // new section: close the chunk, no overlap across sections
    // a single very long line is cut so no chunk balloons past the budget
    for (let p = 0; p < line.length || p === 0; p += size) {
      const piece = line.slice(p, p + size);
      if (buf.length + piece.length + 1 > size && buf.length > 0) nextWithinSection();
      buf += (buf ? '\n' : '') + piece;
      fresh += piece.length;
      if (line.length <= size) break;
    }
  }
  emit();
  return chunks;
}

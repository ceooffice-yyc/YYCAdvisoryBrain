// Chunking version 2: tolerant headings, tables kept as labelled rows, and the company name in every chunk.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chunkDocument, foldTables, readTables, normHeading, CHUNK_VERSION } from '../server/chunking.js';
import { chunkEmbeddingText } from '../server/embeddings.js';

const TABLE_HTML = '<h2>Profiling Debtors</h2><table><thead><tr><th><p><strong>Debtor Type</strong></p></th><th><p>Behaviour</p></th><th><p>Recommended Approach</p></th></tr></thead>'
  + '<tbody><tr><td><p>Avoider</p></td><td><p>Does not answer</p></td><td><p>Alternative contacts &amp; a formal letter</p></td></tr>'
  + '<tr><td><p>Disputer</p></td><td><p>Challenges the invoice</p></td><td><p>Separate disputed and undisputed amounts</p></td></tr></tbody></table>';
const TABLE_LINES = ['Profiling Debtors', 'Debtor Type', 'Behaviour', 'Recommended Approach', 'Avoider', 'Does not answer', 'Alternative contacts & a formal letter', 'Disputer', 'Challenges the invoice', 'Separate disputed and undisputed amounts'];

test('CHUNK-01 numbered, marked-up and colon-ended headings are recognised', () => {
  for (const line of ['4. Acquisition Criteria', '## Acquisition Criteria', 'Acquisition Criteria:', '**Acquisition Criteria**', 'IV) Acquisition Criteria', '2.1 Acquisition Criteria', 'ACQUISITION  CRITERIA']) {
    assert.equal(normHeading(line), 'acquisition criteria', line);
  }
  assert.equal(normHeading('Civil litigation costs'), 'civil litigation costs', 'a word is never cut');
});

test('CHUNK-02 a numbered heading in the text opens its section, and the section spells it as the document does', () => {
  const doc = {
    id: 'l', title: 'Lifco', industry: 'Serial acquirer', sections: [{ heading: 'Acquisition Criteria' }, { heading: 'Post-Acquisition Strategy' }],
    full_text: ['Lifco buys small family firms with strong cash flow and a founder who stays on afterwards.', '4. Acquisition Criteria', 'Return on capital above twenty percent and a clear market niche for the business.', '5. Post-Acquisition Strategy', 'The founder keeps running the company and head office stays small and does not interfere.'].join('\n'),
  };
  const chunks = chunkDocument(doc);
  assert.deepEqual(chunks.map((c) => c.heading), ['', 'Acquisition Criteria', 'Post-Acquisition Strategy']);
  assert.ok(chunks[1].text.startsWith('4. Acquisition Criteria'));
});

test('CHUNK-03 a table is read from the HTML with its column labels', () => {
  const [t] = readTables(TABLE_HTML);
  assert.deepEqual(t.header, ['Debtor Type', 'Behaviour', 'Recommended Approach']);
  assert.equal(t.rows.length, 2);
  assert.deepEqual(t.rows[0][2], ['Alternative contacts & a formal letter']);
});

test('CHUNK-04 a table flattened to one cell per line becomes one labelled line per row', () => {
  const out = foldTables(TABLE_LINES, TABLE_HTML);
  assert.deepEqual(out, [
    'Profiling Debtors',
    'Debtor Type: Avoider; Behaviour: Does not answer; Recommended Approach: Alternative contacts & a formal letter',
    'Debtor Type: Disputer; Behaviour: Challenges the invoice; Recommended Approach: Separate disputed and undisputed amounts',
  ]);
});

test('CHUNK-05 a table that does not match the text is left exactly as it was', () => {
  const lines = ['Something else', 'entirely different', 'text'];
  assert.deepEqual(foldTables(lines, TABLE_HTML), lines);
  assert.deepEqual(foldTables(TABLE_LINES, ''), TABLE_LINES);
  assert.deepEqual(foldTables(TABLE_LINES, '<table><tr><td>one</td><td><table><tr><td>nested</td></tr></table></td></tr></table>'), TABLE_LINES);
});

test('CHUNK-06 a row cut off from its table still says what each value means', () => {
  const rows = Array.from({ length: 30 }, (_, i) => `<tr><td><p>Client ${i}</p></td><td><p>Pays after ${30 + i} days</p></td></tr>`).join('');
  const html = `<table><thead><tr><th>Debtor</th><th>Behaviour</th></tr></thead><tbody>${rows}</tbody></table>`;
  const lines = ['Debtor', 'Behaviour', ...Array.from({ length: 30 }, (_, i) => [`Client ${i}`, `Pays after ${30 + i} days`]).flat()];
  const chunks = chunkDocument({ id: 'x', title: 'AR case', industry: 'Services', sections: [], full_text: lines.join('\n'), html });
  assert.ok(chunks.length > 1, 'the table is long enough to be split');
  for (const c of chunks) {
    for (const l of c.text.split('\n')) assert.match(l, /^Debtor: Client \d+; Behaviour: Pays after \d+ days$/, 'every line is a whole, labelled row');
  }
});

test('CHUNK-07 every chunk carries the material title and industry, and the embedding text starts with them', () => {
  const doc = { id: 'g', title: 'Gymshark', industry: 'Sportswear', sections: [{ heading: 'Pricing' }], full_text: 'Pricing\nThe brand held its prices through every sale season and told customers why it did so.' };
  const [c] = chunkDocument(doc);
  assert.equal(c.context, 'Gymshark - Sportswear');
  assert.ok(chunkEmbeddingText(c).startsWith('Gymshark - Sportswear - Pricing\n'));
  assert.equal(CHUNK_VERSION, 2);
});

test('CHUNK-08 a chunk that is only the overlap of the one before it is not stored again', () => {
  const body = Array.from({ length: 12 }, (_, i) => `Sentence number ${i} explains one strategy in some detail here.`).join('\n');
  const doc = { id: 'd', title: 'T', sections: [{ heading: 'Next' }], full_text: `${body}\nNext\nShort follow-on text that is long enough to be kept as its own chunk.` };
  const chunks = chunkDocument(doc);
  const texts = chunks.map((c) => c.text);
  assert.equal(new Set(texts).size, texts.length, 'no chunk is a duplicate');
  assert.equal(chunks.at(-1).heading, 'Next');
  assert.ok(!chunks.at(-1).text.includes('Sentence number'), 'nothing carried across a section');
});

test('CHUNK-09 a layout table that holds the sections themselves is left alone, so its headings still open their sections', () => {
  const html = '<table><tr><td><p>Pricing</p></td><td><p>Differentiate through a different formula proposition and position the brand as a premium European-style product.</p></td></tr>'
    + '<tr><td><p>Overhead</p></td><td><p>Keep head office small and let the contract manufacturer carry the heavy fixed cost of the plants.</p></td></tr></table>';
  const lines = ['Pricing', 'Differentiate through a different formula proposition and position the brand as a premium European-style product.', 'Overhead', 'Keep head office small and let the contract manufacturer carry the heavy fixed cost of the plants.'];
  assert.deepEqual(foldTables(lines, html, new Set(), new Set(['pricing', 'overhead'])), lines, 'cells that are section headings');
  assert.deepEqual(foldTables(lines, html), lines, 'cells that are long prose, even when no heading is known');
  const chunks = chunkDocument({ id: 'b', title: 'Bobbie', sections: [{ heading: 'Pricing' }, { heading: 'Overhead' }], full_text: lines.join('\n'), html });
  assert.deepEqual(chunks.map((c) => c.heading), ['Pricing', 'Overhead']);
});

test('CHUNK-10 a small table with no header row of short cells is still kept row by row', () => {
  const html = '<table><tr><td>Avoider</td><td>Does not answer</td></tr><tr><td>Disputer</td><td>Challenges the invoice</td></tr></table>';
  const lines = ['Avoider', 'Does not answer', 'Disputer', 'Challenges the invoice'];
  assert.deepEqual(foldTables(lines, html), ['Avoider | Does not answer', 'Disputer | Challenges the invoice']);
});

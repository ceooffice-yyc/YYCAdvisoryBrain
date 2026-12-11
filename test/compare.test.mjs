// Comparing several materials: each gets its share of what the AI reads, and the answer carries numbered references.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rankRecords, buildContext } from '../server/ask/context.js';
import { buildAnswerPrompt } from '../server/ask/prompt.js';
import { finalizeAnswer } from '../server/ask/postprocess.js';
import { partialAnswer } from '../server/ask/draft.js';

const ids = ['a', 'b', 'c'];
const docs = new Map(ids.map((id) => [id, { id, title: `Company ${id.toUpperCase()}`, sections: Array.from({ length: 6 }, (_, i) => ({ heading: `Part ${i}`, summary_en: 'x'.repeat(160) })) }]));
const titleOf = (id) => docs.get(id)?.title;
const records = [
  ...Array.from({ length: 5 }, (_, i) => ({ id: `a${i}`, doc_id: 'a', lever: 'talent_strategy', claim_en: `talent hiring plan ${i}` })),
  { id: 'b0', doc_id: 'b', lever: 'talent_strategy', claim_en: 'talent hiring' },
  { id: 'c0', doc_id: 'c', lever: 'price', claim_en: 'talent is mentioned in this price talent talent record' },
  { id: 'c1', doc_id: 'c', lever: 'talent_strategy', claim_en: 'pairs new people with mentors' }, // shares no word with the question
];

test('records: every compared material gets a turn, its records on the topic first', () => {
  const out = rankRecords({ question: 'compare talent', keywordText: '', records, titleOf, limit: 6, focusIds: ids, topic: 'talent_strategy' });
  assert.deepEqual(out.slice(0, 3).map((r) => r.doc_id), ids);
  assert.equal(out[2].id, 'c1');
  assert.deepEqual(ids.map((id) => out.filter((r) => r.doc_id === id).length), [3, 1, 2]);
});

test('passages: one long material does not push the others out', () => {
  const chunks = ids.flatMap((id) => Array.from({ length: id === 'a' ? 12 : 3 }, (_, pos) => ({ doc_id: id, pos, heading: 'Talent', text: `${id}-${pos} ${'y'.repeat(780)}`, score: 1 - pos / 100 })));
  const c = buildContext({ chunks, docs, records: [], focusIds: ids });
  for (const id of ids) assert.ok(c.usedChunks.some((x) => x.doc_id === id), `${id} is missing`);
  assert.ok(c.sourcesBlock.length <= 11000);
  assert.deepEqual(c.usedChunks, [...c.chunkTags.values()]);
});

test('the comparison layout is asked for only when two or more materials are named', () => {
  const base = { question: 'q', history: '', sourcesBlock: '', recordsBlock: '', intent: 'question', count: 10 };
  assert.match(buildAnswerPrompt({ ...base, about: ['Company A', 'Company B'] }), /COMPARISON: .*Company A, Company B/);
  assert.doesNotMatch(buildAnswerPrompt({ ...base, about: ['Company A'] }), /COMPARISON/);
});

test('references: numbered in a separate copy; the plain text stays clean', () => {
  const chunk = { doc_id: 'b', pos: 0, heading: 'Talent', text: 'Mentors for new people.', score: 0.03 };
  const context = buildContext({ chunks: [chunk], docs, records: [records[0]] });
  const raw = { answerable: true, answer: '### Company A\n- Hires early [R1].\n- Hires again [R1] [R1]\n### Company B\n- Uses mentors. [C1][C9]' };
  const out = finalizeAnswer({ raw, context, question: 'compare talent', docs, mode: 'hybrid', allChunks: [chunk] });
  assert.equal(out.text, '### Company A\n- Hires early.\n- Hires again\n### Company B\n- Uses mentors.');
  assert.equal(out.marked, '### Company A\n- Hires early [S1].\n- Hires again [S1]\n### Company B\n- Uses mentors. [S2]');
  assert.deepEqual(out.citations.map((c) => c.doc_id), ['a', 'b']);
});

test('while writing, half-written bold and headings show no marks', () => {
  const at = (answer) => partialAnswer(`{"answerable":true,"answer":"${answer}`);
  assert.equal(at('Raised to **US$3'), 'Raised to US$3');
  assert.equal(at('Raised to **US$350**'), 'Raised to **US$350**');
  assert.equal(at('Raised to **US$350*'), 'Raised to US$350');
  assert.equal(at('Done.\\n\\n###'), 'Done.\n\n');
});

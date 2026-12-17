// The source tags in an answer are read in whatever brackets the AI used: [C2], 【C2】, [C2, R3] and so on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTags } from '../server/ask/tags.js';
import { buildContext } from '../server/ask/context.js';
import { buildAnswerPrompt } from '../server/ask/prompt.js';
import { finalizeAnswer } from '../server/ask/postprocess.js';
import { partialAnswer } from '../server/ask/draft.js';
import { cleanFollowups } from '../server/ask/followups.js';

test('TAG-01 every bracket style becomes the plain form, one tag per pair', () => {
  assert.equal(normalizeTags('Grew fast【C2】【C3】 and cheaper【R6】.'), 'Grew fast [C2][C3] and cheaper [R6].');
  assert.equal(normalizeTags('One [C2, R3] two [c4;r5] three [C1 R2] four ［C7］ five 〔R8〕'), 'One [C2][R3] two [C4][R5] three [C1][R2] four [C7] five [R8]');
  assert.equal(normalizeTags('Already fine [C2] and [R10].'), 'Already fine [C2] and [R10].');
});

test('TAG-02 ordinary text in brackets is left alone', () => {
  const s = 'See [1] and (C2) and [Cash] and 【Note】 and [C] and [R123].';
  assert.equal(normalizeTags(s), s);
  assert.equal(normalizeTags(''), '');
  assert.equal(normalizeTags(undefined), '');
});

const docs = new Map([['a', { id: 'a', title: 'Company A', sections: [] }], ['b', { id: 'b', title: 'Company B', sections: [] }]]);
const records = [{ id: 'a0', doc_id: 'a', lever: 'price', claim_en: 'Raised prices.' }];
const chunk = { doc_id: 'b', pos: 0, heading: 'Talent', text: 'Mentors for new people.', score: 0.03 };
const finish = (answer) => finalizeAnswer({ raw: { answerable: true, answer }, context: buildContext({ chunks: [chunk], docs, records }), question: 'q', docs, mode: 'hybrid', allChunks: [chunk] });

test('TAG-03 an answer tagged with 【 】 gets its references and numbered links, and none of the brackets stay in the text', () => {
  const out = finish('- Raised prices【R1】.\n- Uses mentors【C1】.');
  assert.equal(out.text, '- Raised prices.\n- Uses mentors.');
  assert.equal(out.marked, '- Raised prices [S1].\n- Uses mentors [S2].');
  assert.deepEqual(out.citations.map((c) => c.doc_id), ['a', 'b']);
  assert.equal(out.uncited, false);
});

test('TAG-04 two tags in one pair of brackets give two references', () => {
  const out = finish('Both raised prices and use mentors [R1, C1].');
  assert.equal(out.text, 'Both raised prices and use mentors.');
  assert.equal(out.marked, 'Both raised prices and use mentors [S1][S2].');
  assert.equal(out.citations.length, 2);
  assert.equal(out.uncited, false);
});

test('TAG-05 while the answer is written, a 【 】 tag never shows, not even half written', () => {
  const at = (answer) => partialAnswer(`{"answerable":true,"answer":"${answer}`);
  assert.equal(at('Raised prices【R1】 and more'), 'Raised prices and more');
  assert.equal(at('Raised prices [C2, R3] and more'), 'Raised prices and more');
  assert.equal(at('Raised prices【R'), 'Raised prices');
  assert.equal(at('Raised prices【'), 'Raised prices');
  assert.equal(at('Raised prices [C2, '), 'Raised prices');
  assert.equal(at('Raised prices [C2, R'), 'Raised prices');
  assert.equal(at('Raised prices [Note'), 'Raised prices [Note'); // ordinary text in brackets stays
});

test('TAG-06 a suggested follow-up question carries no tag in any style', () => {
  assert.deepEqual(cleanFollowups(['What did Company A do about pricing【R1】?', 'How does Company B hire people [C2, R3]?'], 'something else'), ['What did Company A do about pricing?', 'How does Company B hire people?']);
});

test('TAG-07 the AI is told to use ordinary square brackets, one tag in each', () => {
  const p = buildAnswerPrompt({ question: 'q', history: '', sourcesBlock: '', recordsBlock: '', intent: 'question', count: 10, about: [] });
  assert.match(p, /ordinary square brackets/);
  assert.match(p, /never 【C2】/);
});

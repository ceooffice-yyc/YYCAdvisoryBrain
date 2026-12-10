// Questions the library can answer by itself, and "got more?".
import test from 'node:test';
import assert from 'node:assert/strict';
import { isMore, quickKind, quickAnswer } from '../server/ask/quick.js';
import { runAsk } from '../server/ask/pipeline.js';

const index = [{ id: 'a', title: 'Alpha', created: Date.UTC(2026, 0, 5) }, { id: 'b', title: 'Bravo', created: Date.UTC(2026, 5, 20) }];
const records = [
  { id: '1', doc_id: 'a', lever: 'price', claim_en: 'Raised the delivery price' },
  { id: '2', doc_id: 'b', lever: 'price', claim_en: 'Bundled the delivery price' },
  { id: '3', doc_id: 'b', lever: 'ar_days', claim_en: 'Collected faster' },
  { id: '4', doc_id: 'gone', lever: 'ar_days', claim_en: 'From a deleted material' },
];
const noAi = { llm: { json: async () => { throw new Error('the AI must not be called'); } }, retrieve: async () => { throw new Error('no search'); }, records: async () => records, docIndex: async () => index };

test('QUICK-01 questions about the library or the assistant are recognised', () => {
  for (const [q, kind] of [['Which lever has the highest record', 'levers'], ['what is the latest updated doc', 'latest'], ['who are you', 'about'], ['How many case studies do we have?', 'count'], ['how many records per lever', 'levers'], ['你是谁', 'about'], ['资料库里有多少份资料？', 'count']]) assert.equal(quickKind(q), kind, q);
});

test('QUICK-02 business questions are left alone', () => {
  for (const q of ['which pricing lever has the highest impact on profit?', 'how many staff did the bakery cut?', 'what is the latest strategy for pricing in F&B', 'who are you meeting about cash flow', 'help me raise prices', 'should i play price war?', 'how many strategies did FIGS use', 'got more cash flow problems this month', 'give me more pricing ideas for a bakery']) {
    assert.equal(quickKind(q), null, q);
    assert.equal(isMore(q), false, q);
  }
});

test('QUICK-03 the answers are counted from the library, without any AI call', async () => {
  const top = await runAsk({ question: 'which lever has the most records?' }, noAi);
  assert.equal(top.kind, 'library');
  assert.match(top.text, /\*\*Price\*\* has the most records \(2\)/);
  assert.match(top.text, /AR days: 1/); // the record of a deleted material is not counted
  assert.match((await runAsk({ question: 'how many materials are there' }, noAi)).text, /\*\*2\*\* materials and \*\*3\*\* strategy records/);
  assert.match((await runAsk({ question: 'latest document' }, noAi)).text, /1\. \*\*Bravo\*\* \(20 Jun 2026\)\n2\. \*\*Alpha\*\*/);
  assert.equal(quickAnswer('what did Alpha do?', { records, index }), null);
});

test('QUICK-04 "got more?" searches the question before it again, without what was already given', async () => {
  const seen = {};
  const deps = {
    records: async () => records,
    docIndex: async () => index,
    retrieve: async (q) => { seen.search = q.question; return { chunks: ['a', 'b'].map((id) => ({ doc_id: id, pos: 0, heading: '', text: `Delivery price at ${id}`, score: 1 })), docs: [], mode: 'hybrid' }; },
    llm: { json: async (p) => { if (p.startsWith('You prepare')) return { intent: 'list', keywords: [] }; seen.prompt = p; return { answerable: true, answer: 'Bravo bundled the price [C1].' }; } },
  };
  const history = [{ role: 'user', text: 'delivery price ideas' }, { role: 'ai', text: 'Alpha raised it.' }];
  const r = await runAsk({ question: 'got more?', history, seenIds: ['a'] }, deps);
  assert.equal(seen.search, 'delivery price ideas');
  assert.doesNotMatch(seen.prompt, /Delivery price at a|Raised the delivery price/);
  assert.match(seen.prompt, /Delivery price at b/);
  assert.equal(r.kind, 'answer');
  const none = await runAsk({ question: 'got more?', history, seenIds: ['a', 'b'] }, { ...deps, retrieve: async () => ({ chunks: [], docs: [] }) });
  assert.equal(none.kind, 'library');
  assert.match(none.text, /everything I found/);
  assert.match((await runAsk({ question: 'any more?' }, deps)).text, /More of what/);
});

// Asking about a tagged document, and the follow-up after it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { runAsk } from '../server/ask/pipeline.js';
import { rankRecords } from '../server/ask/context.js';

const index = [{ id: 'd-acme', title: 'Acme Coolers' }, { id: 'd-beta', title: 'Beta Foods' }];
const rec = (id, doc_id, claim_en) => ({ id, doc_id, lever: 'price', claim_en });
const records = [
  rec('b1', 'd-beta', 'price price price premium'), rec('b2', 'd-beta', 'price premium tier'),
  rec('a1', 'd-acme', 'price list raised'), rec('a2', 'd-acme', 'price bundle'), rec('a3', 'd-acme', 'discount removed'),
];
const titleOf = (id) => index.find((d) => d.id === id)?.title;

test('records of the tagged document come first, and more than two of them are allowed', () => {
  const out = rankRecords({ question: 'price strategies', keywordText: '', records, titleOf, limit: 4, lever: 'price', diverse: true, focusIds: ['d-acme'] });
  assert.deepEqual(out.slice(0, 3).map((r) => r.doc_id), ['d-acme', 'd-acme', 'd-acme']);
  assert.equal(out[3].doc_id, 'd-beta'); // others only fill what is left
});

test('a follow-up carries the document name into the search and the answer, even if the AI forgets it', async () => {
  const prompts = [];
  let seen;
  await runAsk({ question: 'what about the price?', history: [{ role: 'user', text: 'volume of @Acme Coolers' }, { role: 'ai', text: 'Demos.' }], taggedIds: ['d-acme'] }, {
    llm: { json: async (p) => { prompts.push(p); return p.startsWith('You prepare') ? { intent: 'question', standalone: 'What about the price?', keywords: [] } : { answerable: false, answer: '' }; } },
    retrieve: async (args) => { seen = args; return { chunks: [], docs: [], mode: 'hybrid' }; },
    records: async () => records,
    docIndex: async () => index,
  });
  assert.match(prompts[0], /asking about: Acme Coolers/);
  assert.equal(seen.standalone, 'What about the price? (about Acme Coolers)');
  assert.deepEqual(seen.taggedIds, ['d-acme']);
  assert.match(prompts[1], /THE ADVISOR IS ASKING ABOUT: Acme Coolers/);
});

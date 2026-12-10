// Materials named in a question without @. The titles here are invented on purpose: nothing may depend on today's library.
import test from 'node:test';
import assert from 'node:assert/strict';
import { findNames, namesOf } from '../server/ask/names.js';
import { runAsk } from '../server/ask/pipeline.js';

const index = [
  { id: 'a', title: 'Zenwick (Construction)' },
  { id: 'b', title: 'Zenwick (Power of a Week)' },
  { id: 'c', title: 'Northern Skin Cancer Clinics / Dr. Mary Tanfield (Medical Equipment, Saudi Arabia)' },
  { id: 'd', title: 'Hop-A-Long' },
  { id: 'e', title: 'Marmalade' },
  { id: 'f', title: 'Orchid Foods Sdn Bhd' },
  { id: 'g', title: 'AR collection case study' },
  { id: 'h', title: 'M&A (Acquisition)' },
  { id: 'i', title: '大成公司' },
];
const records = [{ id: '1', doc_id: 'a', lever: 'price', claim_en: 'Added marmalade to the breakfast set' }];
const ids = (q) => findNames(q, index, records).map((d) => d.id);

test('NAMES-01 a material is found by its title, a short form, or a name in its title', () => {
  assert.deepEqual(ids('what zenwick did?'), ['a', 'b']);
  assert.deepEqual(ids("What was Zenwick Construction's approach"), ['a']);
  assert.deepEqual(ids('What did the Northern Skin Care do?'), ['c']);
  assert.deepEqual(ids('what does Mary Tanfield suggest'), ['c']);
  assert.deepEqual(ids('inventory days for hopalong and Orchid Foods'), ['d', 'f']);
  assert.deepEqual(ids('大成公司做了什么'), ['i']);
});

test('NAMES-02 ordinary business questions name nothing', () => {
  for (const q of ['how can I improve AR collection?', 'M&A acquisition criteria', 'how to build a team', 'any construction cases?', 'ideas for a skin clinic', 'clients in Saudi Arabia', 'financing medical equipment', 'what goes well with marmalade?']) assert.deepEqual(ids(q), [], q);
  assert.deepEqual(ids('what did Marmalade do?'), ['e']); // an everyday word counts when written as a name
});

test('NAMES-03 "companies like X" and "other than X" are not about X', () => {
  assert.deepEqual(ids('any company like Zenwick?'), []);
  assert.deepEqual(ids('pricing ideas other than Hop-A-Long'), []);
  assert.deepEqual(ids('compare Zenwick Construction and Orchid Foods'), ['a', 'f']);
});

test('NAMES-04 a new material is recognised as soon as it is in the library', () => {
  assert.deepEqual(namesOf('Brightfern Logistics Berhad (Transport)').includes('brightfern logistics'), true);
  assert.deepEqual(findNames('what about brightfern logistics', [...index, { id: 'z', title: 'Brightfern Logistics Berhad (Transport)' }]).map((d) => d.id), ['z']);
});

test('NAMES-05 the question is read as being about the named material, unless something is tagged', async () => {
  let asked;
  const deps = {
    records: async () => records,
    docIndex: async () => index,
    retrieve: async (q) => { asked = q.taggedIds; return { chunks: [{ doc_id: 'd', pos: 0, heading: '', text: 'Hop raised prices', score: 1 }], docs: [], mode: 'hybrid' }; },
    llm: { json: async (p) => (p.startsWith('You prepare') ? { intent: 'question', keywords: [] } : { answerable: true, answer: 'It raised prices [C1].' }) },
  };
  const r = await runAsk({ question: 'what did hop a long do?' }, deps);
  assert.deepEqual(asked, ['d']);
  assert.deepEqual(r.named, [{ id: 'd', title: 'Hop-A-Long' }]);
  const t = await runAsk({ question: 'what did hop a long do?', taggedIds: ['f'] }, deps);
  assert.deepEqual(asked, ['f']);
  assert.equal(t.named, undefined);
});

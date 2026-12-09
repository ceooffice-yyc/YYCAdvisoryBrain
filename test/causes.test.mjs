// "Find solutions in our library" and the list of possible causes. Fake AI, search and web: no network. All names are invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { runCauses, cleanCauses } from '../server/ask/causes.js';
import { startOnline, finishOnline } from '../server/ask/web.js';

const index = [{ id: 'd-acme', title: 'Acme Coolers' }];
const records = [{ id: 'r1', doc_id: 'd-acme', lever: 'ar_days', claim_en: 'Take deposits so customers do not pay late' }];
const deps = (reply, seen = []) => ({
  records: async () => records,
  docIndex: async () => index,
  retrieve: async (args) => { seen.push(args.question); return { chunks: [], docs: [], mode: 'hybrid' }; },
  llm: { json: async (prompt) => { seen.push(prompt); return reply; } },
});
const causes = [{ text: 'Customers pay late', from: 'web' }, { text: 'Lost a big contract', from: 'you' }];

test('only solutions with a real library source are shown; the rest is said to be not covered', async () => {
  const seen = [];
  const out = await runCauses({ issue: 'cash flow', causes }, deps({ items: [
    { cause: 1, solutions: [{ text: 'Take deposits.', tags: ['R1'] }, { text: 'Invented advice.', tags: ['R9'] }] },
    { cause: 2, solutions: [{ text: 'General knowledge advice.', tags: [] }] },
  ] }, seen));
  assert.deepEqual(seen.slice(0, 2), ['cash flow: Customers pay late', 'cash flow: Lost a big contract']); // one search per cause
  assert.match(out.text, /\*\*Cause 1: Customers pay late\*\* \(found online\)\n- Take deposits\. \(Acme Coolers\)/);
  assert.match(out.text, /\*\*Cause 2: Lost a big contract\*\* \(added by you\)\nNothing in our materials covers this cause\./);
  assert.doesNotMatch(out.text, /Invented|General knowledge|\[R/);
  assert.deepEqual(out.citations.map((c) => c.doc_title), ['Acme Coolers']);
  assert.equal(out.uncited, false);
});

test('nothing usable: every cause is not covered and no source is made up', async () => {
  const out = await runCauses({ causes }, deps({ items: [] }));
  assert.equal(out.text.match(/Nothing in our materials/g).length, 2);
  assert.deepEqual(out.citations, []);
});

test('causes are limited and cleaned', () => {
  const many = Array.from({ length: 9 }, (_, i) => ({ text: `cause ${i} [R1] **x**\nsecond line`, from: 'elsewhere' }));
  const out = cleanCauses(many);
  assert.equal(out.length, 5);
  assert.deepEqual(out[0], { text: 'cause 0 x second line', from: 'you' });
  assert.deepEqual(cleanCauses('nope'), []);
});

test('online research gives the causes as a list; "Reported" needs a source', async () => {
  const text = 'MATCH: Acme Coolers, Malaysia, acme.example\nCONFIDENCE: high - only one\n### Background\n- Makes coolers.\n### Possible causes\n- Reported: slow paying retailers.\n- Reported: a claim nobody sourced.\n- Typical: too much stock before the season.';
  const end = Buffer.byteLength(text.slice(0, text.indexOf('slow paying retailers.') + 'slow paying retailers.'.length));
  const gemini = async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, groundingMetadata: { groundingChunks: [{ web: { title: 'acme.example', uri: 'https://acme.example/news' } }], groundingSupports: [{ segment: { endIndex: end }, groundingChunkIndices: [0] }], webSearchQueries: ['acme'] } }] }), { status: 200 });
  const state = await startOnline({ question: 'Acme Coolers has a cash flow problem', history: '', env: { WEB_SEARCH: 'on', GEMINI_SEARCH_API_KEY: 'k', GEMINI_SEARCH_MODEL: 'm' }, llm: { json: async () => ({ company: 'Acme Coolers', issue: 'cash flow' }) }, fetchImpl: gemini, sleep: async () => {}, log: () => {} });
  const out = await finishOnline(state, {});
  assert.deepEqual(out.causes, [
    { text: 'slow paying retailers.', kind: 'reported', sources: [1] },
    { text: 'a claim nobody sourced.', kind: 'typical', sources: [] },
    { text: 'too much stock before the season.', kind: 'typical', sources: [] },
  ]);
  assert.doesNotMatch(out.snapshot, /Possible causes|slow paying/);
  assert.match(out.snapshot, /Makes coolers/);
});

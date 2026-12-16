// The Ask log shows how the search did for each question. No network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { searchLine } from '../src/searchLine.js';
import { T } from '../src/i18n.js';
import { runAsk } from '../server/ask/pipeline.js';
import { makeLocalRetriever } from '../server/ask/localRetrieval.js';
import { authenticate, _test as authTest } from '../server/auth.js';
import { handleDb, _test as dbTest } from '../server/db.js';
import { docs, index, records } from './fixtures/library.mjs';

const en = T.en;
const SEARCH = { mode: 'hybrid', passages_found: 15, passages_used: 10, records_found: 6, records_used: 6, passage_scores: '0.0318, 0.0301', score_gap: 0.0017, tagged_materials: 1, nothing_found: false, search_ms: 2831 };

test('LOG-01 the line gives counts, the best score and gap, the tagged count and the time of each step', () => {
  assert.equal(searchLine({ search: SEARCH, timings: { analysis: 900, retrieve: 2831, answer: 4100, total: 7900 } }, en),
    '15 passages (10 used) · 6 records · top score 0.0318 · gap 0.0017 · tagged materials 1 · search 2.8s · answer 4.1s');
});

test('LOG-02 nothing found says so; a count equal to its "used" is not repeated; no tagged materials are not mentioned', () => {
  assert.equal(searchLine({ search: { nothing_found: true }, timings: { retrieve: 40, answer: 0 } }, en), 'nothing found · search 0.0s');
  const s = { ...SEARCH, passages_found: 5, passages_used: 5, records_found: 0, tagged_materials: 0 };
  assert.equal(searchLine({ search: s }, en), '5 passages · top score 0.0318 · gap 0.0017');
});

test('LOG-03 a question from before the numbers were saved still works: only the times, or nothing at all', () => {
  assert.equal(searchLine({ search: null, timings: { analysis: 1, retrieve: 1500, answer: 3000, total: 5000 } }, en), 'search 1.5s · answer 3.0s');
  assert.equal(searchLine({ search: null, timings: null }, en), '');
  assert.equal(searchLine({}, en), '');
  assert.equal(searchLine(null, en), '');
  // a search that found only tagged material has no score and no gap: none is made up
  assert.equal(searchLine({ search: { ...SEARCH, passage_scores: '', score_gap: null, tagged_materials: 2 } }, en), '15 passages (10 used) · 6 records · tagged materials 2');
});

test('LOG-04 every word the line uses exists in both languages', () => {
  const keys = ['askLogPassages', 'askLogRecords', 'askLogUsed', 'askLogTop', 'askLogGap', 'askLogTagged', 'askLogSearchTime', 'askLogAnswerTime', 'askLogNothing'];
  for (const lang of ['en', 'zh']) for (const k of keys) assert.ok(typeof T[lang][k] === 'string' && T[lang][k].length > 0, `${lang}.${k}`);
  assert.match(searchLine({ search: SEARCH, timings: { retrieve: 1000, answer: 1000 } }, T.zh), /最高分 0\.0318/);
});

const llm = { async json(prompt) { return prompt.startsWith('You prepare a question') ? { intent: 'question', count: 5, standalone: 'cooler brand founders', keywords: ['cooler'] } : { answerable: true, answer: 'Two brothers built it [C1].', followups: [] }; } };
const deps = (retrieve) => ({ llm, retrieve, records: async () => records, docIndex: async () => index });

test('LOG-05 the answer carries the search numbers in its trace (what the ask log keeps), and no question or material text', async () => {
  const retriever = makeLocalRetriever(async () => docs);
  const out = await runAsk({ question: 'cooler brand founders' }, deps(retriever.retrieve));
  const s = out.trace.search;
  assert.ok(s && s.passages_found > 0 && s.material_ids && s.mode === 'browser');
  assert.equal(s.tagged_materials, 0);
  assert.doesNotMatch(JSON.stringify(s), /cooler brand founders|Acme Coolers/); // IDs and numbers only (d-acme is an ID)
  assert.equal(typeof out.trace.ms.retrieve, 'number');
});

test('LOG-06 a refused question keeps the "nothing found" numbers too', async () => {
  const out = await runAsk({ question: 'qqqqzzzz xxyyww' }, { ...deps(async () => ({ chunks: [], docs: [], mode: 'keyword' })), records: async () => [] }); // no passages and no lever records
  assert.equal(out.answerable, false);
  assert.equal(out.trace.search.nothing_found, true);
  assert.equal(out.trace.search.mode, 'keyword');
});

test('LOG-07 an @-tagged material is counted in the saved numbers, and is not in the scores', async () => {
  const retriever = makeLocalRetriever(async () => docs);
  const out = await runAsk({ question: 'premium cooler brand and store demonstrations for snacks', taggedIds: ['d-gamma'] }, deps(retriever.retrieve));
  const s = out.trace.search;
  assert.equal(s.tagged_materials, 1);
  assert.ok(s.passages_found > 0);
  assert.ok(s.material_ids.split(', ').includes('d-gamma'));
});

// the admin list reads the saved numbers out of the (large) trace and sends only those
const ENV = { SUPABASE_URL: 'http://127.0.0.1:9', SUPABASE_SERVICE_ROLE_KEY: 'x', SUPABASE_ANON_KEY: 'y', ALLOWED_EMAIL_DOMAINS: 'yycadvisors.com', ADMIN_EMAILS: 'boss@yycadvisors.com' };
test('LOG-08 the admin list returns search and timings, not the whole trace; an older row has neither', async () => {
  const rows = [
    { id: 'l1', question: 'q1', answerable: true, unsupported: [], trace: { chunkRefs: ['d1#0'], recordRefs: ['r1'], promptChars: 9000, search: SEARCH, ms: { analysis: 1, retrieve: 2, answer: 3, total: 6 } } },
    { id: 'l2', question: 'q2', answerable: true, unsupported: [], trace: { chunkRefs: ['d1#0'], ms: { retrieve: 5, answer: 6 } } },
    { id: 'l3', question: 'q3', answerable: true, unsupported: [], trace: null },
  ];
  const chain = { select() { return chain; }, order() { return chain; }, limit() { return chain; }, eq() { return chain; }, then(res) { return Promise.resolve({ data: rows, error: null }).then(res); } };
  authTest.cache.clear();
  authTest.setClient({ auth: { getUser: async () => ({ data: { user: { id: 'a1', email: 'adm@yycadvisors.com', app_metadata: { role: 'admin' }, email_confirmed_at: '2026-01-01T00:00:00Z' } }, error: null }) } });
  dbTest.setClient({ from: () => chain });
  try {
    const r = await handleDb({ method: 'POST', headers: { authorization: 'Bearer t' }, body: { op: 'ask_log_list', filter: 'all' } }, { env: ENV, now: () => Date.now() });
    assert.equal(r.status, 200);
    const log = r.body.log;
    assert.equal(log.length, 3);
    assert.deepEqual(log[0].search, SEARCH);
    assert.deepEqual(log[0].timings, { analysis: 1, retrieve: 2, answer: 3, total: 6 });
    assert.equal(log[1].search, null);
    assert.deepEqual(log[2].timings, null);
    assert.ok(log.every((x) => !('trace' in x)), 'the big trace stays on the server');
  } finally { dbTest.setClient(null); authTest.setClient(null); authTest.cache.clear(); }
});

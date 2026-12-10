// Live progress for Ask the Brain: what each step reports, and how it travels to the screen line by line.
import test from 'node:test';
import assert from 'node:assert/strict';
import { runAsk } from '../server/ask/pipeline.js';
import { stepLog } from '../server/ask/steps.js';
import { respondAsk } from '../server/ask/respond.js';
import { readAskReply } from '../src/db.js';

const deps = (onStep) => ({
  onStep,
  llm: { json: async (p) => (p.startsWith('You prepare') ? { intent: 'question', standalone: 'How did the bakery handle delivery fees?', keywords: ['delivery', 'fee'] } : { answerable: true, answer: 'The bakery added a small delivery fee [C1].' }) },
  retrieve: async () => ({ chunks: [{ doc_id: 'b', pos: 0, heading: '', text: 'The bakery added a small delivery fee.', score: 1 }], docs: [], mode: 'hybrid' }),
  records: async () => [],
  docIndex: async () => [{ id: 'b', title: 'Bakery' }, { id: 'c', title: 'Cafe' }],
});

test('STEP-01 each stage reports a start and a finish, in order, with what it found', async () => {
  const events = [];
  const r = await runAsk({ question: 'delivery fees?' }, deps((e) => events.push(e)));
  assert.deepEqual(events.map((e) => `${e.id}:${e.state}`), ['understand:start', 'understand:done', 'search:start', 'search:done', 'write:start', 'write:done', 'check:start', 'check:done']);
  assert.deepEqual(r.steps.map((s) => s.id), ['understand', 'search', 'write', 'check']);
  const search = r.steps[1].info;
  assert.equal(search.library, 2);
  assert.equal(search.passages, 1);
  assert.deepEqual(search.materials, ['Bakery']);
  assert.equal(r.steps[0].info.standalone, 'How did the bakery handle delivery fees?');
  assert.ok(r.steps.every((s) => typeof s.ms === 'number' && s.ms >= 0));
});

test('STEP-02 a listener that throws never breaks the answer', async () => {
  const r = await runAsk({ question: 'delivery fees?' }, deps(() => { throw new Error('screen gone'); }));
  assert.match(r.text, /delivery fee/);
  assert.equal(stepLog().done.length, 0);
});

/* a stand-in for the server's response object */
function fakeRes() {
  const res = { headers: {}, lines: [], code: null, body: null, ended: false };
  res.setHeader = (k, v) => { res.headers[k] = v; };
  res.write = (s) => { res.lines.push(s); };
  res.end = () => { res.ended = true; };
  res.status = (c) => { res.code = c; return res; };
  res.json = (b) => { res.body = b; };
  return res;
}
const handle = async (req, { onStep }) => { onStep?.({ id: 'search', state: 'start' }); return { status: 200, body: { text: 'done' } }; };

test('STEP-03 when asked to stream, progress goes first and the answer last, one JSON object per line', async () => {
  const res = fakeRes();
  await respondAsk({ method: 'POST', body: { stream: true }, headers: {} }, res, { handle });
  assert.match(res.headers['Content-Type'], /ndjson/);
  assert.match(res.headers['Cache-Control'], /no-transform/);
  assert.deepEqual(res.lines.map((l) => JSON.parse(l)), [{ step: { id: 'search', state: 'start' } }, { done: { status: 200, body: { text: 'done' } } }]);
  assert.equal(res.ended, true);
});

test('STEP-04 without stream, or when refused before any step, the reply is an ordinary one with its own status', async () => {
  const plain = fakeRes();
  await respondAsk({ method: 'POST', body: {}, headers: {} }, plain, { handle });
  assert.equal(plain.code, 200);
  assert.deepEqual(plain.body, { text: 'done' });
  const refused = fakeRes();
  await respondAsk({ method: 'POST', body: { stream: true }, headers: {} }, refused, { handle: async () => ({ status: 429, body: { error: 'slow down' }, headers: { 'Retry-After': '5' } }) });
  assert.equal(refused.code, 429);
  assert.equal(refused.headers['Retry-After'], '5');
  assert.equal(refused.lines.length, 0);
});

const reply = (chunks, type = 'application/x-ndjson') => new Response(new ReadableStream({ start(c) { chunks.forEach((x) => c.enqueue(new TextEncoder().encode(x))); c.close(); } }), { headers: { 'content-type': type } });

test('STEP-05 the screen reads lines even when they arrive in pieces, and notices a lost connection', async () => {
  const seen = [];
  const out = await readAskReply(reply(['{"step":{"id":"search"}}\n{"do', 'ne":{"status":200,"body":{"text":"hi"}}}\n']), (s) => seen.push(s.id));
  assert.deepEqual(seen, ['search']);
  assert.deepEqual(out, { status: 200, data: { text: 'hi' } });
  assert.equal((await readAskReply(reply(['{"step":{"id":"search"}}\n']))).status, 502);
  assert.deepEqual(await readAskReply(reply(['{"text":"plain"}'], 'application/json')), { status: 200, data: { text: 'plain' } });
});

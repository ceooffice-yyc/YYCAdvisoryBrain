// The answer shown as it is written, and the "Ask next" buttons. Nothing reaches a real service.
import test from 'node:test';
import assert from 'node:assert/strict';
import { partialAnswer, draftSender } from '../server/ask/draft.js';
import { cleanFollowups, fallbackFollowups } from '../server/ask/followups.js';
import { createReveal } from '../src/lib/reveal.js';
import { makeLlm } from '../server/ask/llm.js';
import { forwardToGroq, _test } from '../server/groqProxy.js';
import { runAsk } from '../server/ask/pipeline.js';

const reply = '{"answerable": true, "answer": "Acme \\"raised\\" the price [R1].\\n- Then it grew [C2].", "followups": ["What about cost?"]}';
const noBudget = { reserve: async () => ({ entry: {} }), settle: () => {} };

test('LIVE-01 the answer is read from an unfinished reply, without tags, and only when the AI can answer', () => {
  const seen = [...reply].map((_, i) => partialAnswer(reply.slice(0, i + 1)));
  assert.equal(seen.at(-1), 'Acme "raised" the price.\n- Then it grew.');
  for (const text of seen) assert.doesNotMatch(text, /\[|\\|followups/);
  assert.equal(partialAnswer('{"answerable": false, "answer": "no"}'), '');
  assert.equal(partialAnswer('{"answer": "text before the verdict'), '');
});

test('LIVE-02 only what changed is sent, and the screen can rebuild the text from it', () => {
  let text = '';
  const send = draftSender(({ at, add }) => { text = text.slice(0, at) + add; });
  for (let i = 1; i <= reply.length; i += 3) send(reply.slice(0, i));
  send(reply);
  assert.equal(text, partialAnswer(reply));
  send('{"answerable": true, "answer": "Another'); // a retry starts again
  assert.equal(text, 'Another');
});

test('LIVE-03 words are revealed bit by bit, whole words, until all are shown', async () => {
  const shown = [];
  let tick;
  const reveal = createReveal((s) => shown.push(s), { every: (f) => { tick = f; return 1; }, stopEvery: () => { tick = null; } });
  const text = 'The bakery added a small delivery fee and kept its regular customers happy.';
  reveal.push({ at: 0, add: text });
  const done = reveal.finish();
  while (tick) tick();
  await done;
  assert.ok(shown.length > 5);
  assert.equal(shown.at(-1), text);
  for (const s of shown) assert.ok(s === text || /\s/.test(text[s.length]), s);
});

test('LIVE-04 a streamed reply is read to the end and handed on like an ordinary one', async () => {
  _test.benchedUntil.clear();
  const events = [{ choices: [{ delta: { reasoning: 'hm' } }] }, { choices: [{ delta: { content: '{"a":' } }] }, { choices: [{ delta: { content: '1}' }, finish_reason: 'stop' }], x_groq: { usage: { total_tokens: 7 } } }];
  const sse = `${events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('')}data: [DONE]\n\n`;
  const seen = [];
  const out = await forwardToGroq({ stream: true, messages: [] }, { keys: ['k'], onContent: (c) => seen.push(c), fetchImpl: async () => new Response(sse) });
  assert.deepEqual(seen, ['{"a":', '{"a":1}']);
  assert.equal(JSON.parse(out.text).choices[0].message.content, '{"a":1}');
  assert.equal(JSON.parse(out.text).usage.total_tokens, 7);
  const cut = await forwardToGroq({ stream: true, messages: [] }, { keys: ['k'], onContent: () => {}, log: () => {}, fetchImpl: async () => new Response(`data: ${JSON.stringify(events[1])}\n\n`) });
  assert.equal(cut.status, 502);
});

test('LIVE-05 if writing it live does not work, the answer is asked for the ordinary way', async () => {
  const ok = { status: 200, text: JSON.stringify({ choices: [{ message: { content: '{"a":1}' } }] }), retryAfter: null };
  for (const bad of [{ status: 502, text: 'cut', retryAfter: null }, { status: 200, text: JSON.stringify({ choices: [{ message: { content: 'not json' } }] }), retryAfter: null }]) {
    const sent = [];
    const llm = makeLlm({ keys: ['k'], budget: noBudget, log: () => {}, forward: async (body) => { sent.push(!!body.stream); assert.equal(!!body.response_format, !body.stream); return body.stream ? bad : ok; } });
    assert.deepEqual(await llm.json('p', { retries: 0, onContent: () => {} }), { a: 1 });
    assert.deepEqual(sent, [true, false]);
  }
  const broken = { status: 200, text: JSON.stringify({ choices: [{ message: { content: '{"a":"one\ntwo"}' } }] }), retryAfter: null };
  const llm = makeLlm({ keys: ['k'], budget: noBudget, forward: async () => broken });
  assert.deepEqual(await llm.json('p', { onContent: () => {} }), { a: 'one\ntwo' });
});

test('NEXT-01 suggestions are checked: no figures, repeats or half sentences, at most three', () => {
  assert.deepEqual(cleanFollowups(['What did it do about cost? [R1]', 'How did sales grow 40%?', 'ok', 'How did they raise prices', 'What did it do about cost?', 'Who else did this?', 'And what about talent?', 'One more question here?', 7], 'how did they raise prices?'),
    ['What did it do about cost?', 'Who else did this?', 'And what about talent?']);
  assert.deepEqual(cleanFollowups(undefined, 'q'), []);
});

test('NEXT-02 without suggestions, plain ones come from what the search found', () => {
  const found = { question: 'delivery fees?', titles: ['Acme Bakery', 'Northwind (Food)', 'AR collection case study'], used: ['Acme Bakery'], levers: ['price', 'volume', 'others'], asked: 'price' };
  assert.deepEqual(fallbackFollowups(found), ['What did Northwind do about this?', 'Any volume ideas for this?']);
  assert.match(fallbackFollowups({ ...found, question: '配送费怎么办？' })[0], /Northwind 在这方面/);
  assert.deepEqual(fallbackFollowups({ question: 'q', titles: [], levers: [] }), []);
});

test('NEXT-03 the pipeline returns the suggestions, or the fallback, and none for a refusal', async () => {
  let raw;
  const deps = {
    records: async () => [], docIndex: async () => [{ id: 'a', title: 'Alpha' }, { id: 'b', title: 'Bravo' }],
    retrieve: async () => ({ chunks: ['a', 'b'].map((id, i) => ({ doc_id: id, pos: 0, heading: '', text: `Delivery fee at ${id}`, score: 2 - i })), docs: [], mode: 'hybrid' }),
    llm: { json: async (p) => (p.startsWith('You prepare') ? { intent: 'question', keywords: [] } : raw) },
  };
  raw = { answerable: true, answer: 'A fee was added [C1].', followups: ['How did customers react?'] };
  assert.deepEqual((await runAsk({ question: 'delivery fees?' }, deps)).followups, ['How did customers react?']);
  raw = { answerable: true, answer: 'A fee was added [C1].' };
  assert.deepEqual((await runAsk({ question: 'delivery fees?' }, deps)).followups, ['What did Bravo do about this?']);
  raw = { answerable: false, answer: '', followups: ['How did customers react?'] };
  assert.equal((await runAsk({ question: 'delivery fees?' }, deps)).followups, undefined);
});

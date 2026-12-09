// AI usage monitoring: off without keys, token counts but no content by default, and it never breaks the work. No network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { withTrace, observe } from '../server/trace.js';
import { forwardToGroq, stepOf, _test } from '../server/groqProxy.js';

const ENV = { LANGFUSE_PUBLIC_KEY: 'pk-test', LANGFUSE_SECRET_KEY: 'sk-test', LANGFUSE_BASE_URL: 'https://lf.example/' };
const collect = (status = 200) => { const sent = []; return { sent, fetchImpl: async (url, init) => { sent.push({ url, headers: init.headers, body: JSON.parse(init.body), raw: init.body }); return { ok: status < 300, status }; } }; };
const attrs = (span) => Object.fromEntries(span.attributes.map((a) => [a.key, a.value.stringValue ?? a.value.boolValue]));
const spansOf = (s) => s.body.resourceSpans[0].scopeSpans[0].spans;
const groq = (env, lf) => withTrace('ask-the-brain', { env, userId: 'u1', fetchImpl: lf.fetchImpl }, () => {
  _test.benchedUntil.clear();
  return forwardToGroq({ model: 'm', max_tokens: 10, messages: [{ role: 'user', content: 'You prepare a question about SECRET client Zentora' }] }, {
    keys: ['k'], log: () => {},
    fetchImpl: async () => new Response(JSON.stringify({ usage: { prompt_tokens: 7, completion_tokens: 3, total_tokens: 10 }, choices: [{ message: { content: 'SECRET reply' } }] }), { status: 200 }),
  });
});

test('without keys nothing is sent', async () => {
  const lf = collect();
  const out = await groq({}, lf);
  assert.equal(out.status, 200);
  assert.equal(lf.sent.length, 0);
});

test('a call is recorded with its step and tokens, and without any content', async () => {
  const lf = collect();
  await groq(ENV, lf);
  assert.equal(lf.sent.length, 1);
  assert.equal(lf.sent[0].url, 'https://lf.example/api/public/otel/v1/traces');
  assert.equal(lf.sent[0].headers.Authorization, `Basic ${Buffer.from('pk-test:sk-test').toString('base64')}`);
  assert.doesNotMatch(lf.sent[0].raw, /SECRET|Zentora|sk-test/);
  const [root, call] = spansOf(lf.sent[0]);
  assert.equal(call.name, 'question-analysis');
  assert.equal(call.parentSpanId, root.spanId);
  assert.equal(call.traceId, root.traceId);
  assert.deepEqual(JSON.parse(attrs(call)['langfuse.observation.usage_details']), { input: 7, output: 3, total: 10 });
  assert.equal(attrs(call)['langfuse.user.id'], 'u1');
});

test('content is sent only when asked for', async () => {
  const lf = collect();
  await groq({ ...ENV, LANGFUSE_CAPTURE_CONTENT: 'on' }, lf);
  assert.match(lf.sent[0].raw, /SECRET reply/);
});

test('monitoring failing never breaks the work, and work with no AI call sends nothing', async () => {
  const broken = async () => { throw new Error('offline'); };
  const out = await withTrace('x', { env: ENV, fetchImpl: broken }, async () => { observe({ name: 'a', start: Date.now() }); return 'done'; });
  assert.equal(out, 'done');
  await assert.rejects(withTrace('x', { env: ENV, fetchImpl: broken }, async () => { throw new Error('real error'); }), /real error/);
  const lf = collect();
  await withTrace('library-save', { env: ENV, fetchImpl: lf.fetchImpl }, async () => 1);
  assert.equal(lf.sent.length, 0);
});

test('the main prompts are recognised', async () => {
  const { buildAnswerPrompt } = await import('../server/ask/prompt.js');
  const { buildAnalysisPrompt } = await import('../server/ask/router.js');
  const { buildCausesPrompt } = await import('../server/ask/causes.js');
  assert.equal(stepOf(buildAnswerPrompt({ question: 'q' })), 'write-answer');
  assert.equal(stepOf(buildAnalysisPrompt('q', '')), 'question-analysis');
  assert.equal(stepOf(buildCausesPrompt({ causes: [] })), 'library-solutions');
});

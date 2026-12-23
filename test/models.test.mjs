// The AI model of Ask the Brain: the fixed list, the saved choice, how one message uses it, the fallback, Gemini's error answers, and the admin Test.
import test from 'node:test';
import { normalizeCatalog } from '../server/ask/catalog.js';
import assert from 'node:assert/strict';
import { MODELS, DEFAULT_CHOICE, normalizeChoice, loadChoice, saveChoice, describeChoice, providerReady, SettingError } from '../server/ask/models.js';
import { makeLlm, LlmError } from '../server/ask/llm.js';
import { geminiProblem, geminiCall } from '../server/ask/gemini.js';
import { testModel } from '../server/ask/modelTest.js';
import { handleAsk } from '../server/ask/handler.js';

const noBudget = { reserve: async () => ({ entry: {} }), settle: () => {} };
const groqOk = (content) => ({ status: 200, text: JSON.stringify({ choices: [{ message: { content } }] }), retryAfter: null });
const ENV = { GEMINI_API_KEY: 'g', GROQ_API_KEY: 'k' };

/* a tiny stand-in for the Supabase client: one app_settings row */
function fakeSb({ row = null, fail = false, upsertError = null } = {}) {
  const state = { row, upserts: [], events: [] };
  return {
    state,
    from: (table) => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => (fail ? { data: null, error: { message: 'relation "app_settings" does not exist' } } : { data: state.row ? { value: state.row } : null, error: null }) }) }),
      upsert: async (r) => { state.upserts.push(r); if (!upsertError) state.row = r.value; return { error: upsertError }; },
      insert: async (r) => { state.events.push({ table, ...r }); return {}; },
    }),
  };
}

test('MDL-04: the list is fixed: gpt-oss-120b, Qwen on Groq and Gemini 3.5 Flash-Lite', () => {
  assert.deepEqual(MODELS.map((m) => m.model), ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'gemini-3.5-flash-lite']);
  assert.deepEqual(DEFAULT_CHOICE, { primary: 'gpt-oss-120b', fallback: null });
});

test('MDL-20: anything unknown, damaged or missing becomes the default; a fallback equal to the main model is dropped', async () => {
  assert.deepEqual(normalizeChoice(undefined), { primary: 'gpt-oss-120b', fallback: null });
  assert.deepEqual(normalizeChoice({ primary: 'made-up', fallback: 'also-made-up' }), { primary: 'gpt-oss-120b', fallback: null });
  assert.deepEqual(normalizeChoice({ primary: 'qwen3.8-27b', fallback: 'qwen3.8-27b' }), { primary: 'qwen3.8-27b', fallback: null });
  assert.deepEqual(normalizeChoice({ primary: 'qwen3.8-27b', fallback: 'gemini-3.5-flash-lite' }), { primary: 'qwen3.8-27b', fallback: 'gemini-3.5-flash-lite' });
  assert.equal((await loadChoice(fakeSb())).source, 'default'); // no row
  assert.equal((await loadChoice(fakeSb({ fail: true }))).primary, 'gpt-oss-120b'); // table missing: still answers
  assert.equal((await loadChoice({ from: () => { throw new Error('down'); } })).primary, 'gpt-oss-120b'); // database down
  const saved = await loadChoice(fakeSb({ row: { primary: 'gemini-3.5-flash-lite', fallback: 'gpt-oss-120b' } }));
  assert.deepEqual([saved.primary, saved.fallback, saved.source], ['gemini-3.5-flash-lite', 'gpt-oss-120b', 'saved']);
});

test('MDL-01/08: describeChoice tells which models are set up, without any key', async () => {
  const d = await describeChoice(fakeSb(), { GROQ_API_KEY: 'secret-key' });
  assert.deepEqual(d.models.map((m) => [m.id, m.ready]), [['gpt-oss-120b', true], ['qwen3.8-27b', true], ['gemini-3.5-flash-lite', false]]);
  assert.ok(!JSON.stringify(d).includes('secret-key'));
  assert.equal(providerReady(MODELS[2], { GEMINI_API_KEY: 'x' }), true);
});

test('MDL-06/07/21: saving refuses unknown ids, an equal pair, a missing key and a failed test; a passing pair is saved and put on the trail', async () => {
  const user = { email: 'admin@yyc.test' };
  const pass = async () => ({ ok: true });
  const reject = async (input, opts) => { const sb = fakeSb(); await assert.rejects(() => saveChoice(sb, user, input, { env: ENV, test: pass, ...opts }), SettingError); assert.equal(sb.state.upserts.length, 0); };
  await reject({ primary: 'made-up' });
  await reject({ primary: 'qwen3.8-27b', fallback: 'qwen3.8-27b' });
  await reject({ primary: 'gemini-3.5-flash-lite' }, { env: { GROQ_API_KEY: 'k' } }); // no Gemini key
  await reject({ primary: 'qwen3.8-27b' }, { test: async () => ({ ok: false, error: 'its rate limit is reached right now' }) });
  await reject({ primary: 'gpt-oss-120b', fallback: 'qwen3.8-27b' }, { test: async (id) => (id === 'qwen3.8-27b' ? { ok: false, error: 'x' } : { ok: true }) }); // the fallback fails too

  const sb = fakeSb({ row: { primary: 'gpt-oss-120b', fallback: null } });
  const out = await saveChoice(sb, user, { primary: 'qwen3.8-27b', fallback: 'gemini-3.5-flash-lite' }, { env: ENV, test: pass });
  assert.deepEqual(out, { primary: 'qwen3.8-27b', fallback: 'gemini-3.5-flash-lite' });
  assert.deepEqual(sb.state.upserts[0].value, { primary: 'qwen3.8-27b', fallback: 'gemini-3.5-flash-lite' });
  assert.equal(sb.state.upserts[0].updated_by, 'admin@yyc.test');
  const ev = sb.state.events.find((e) => e.action === 'ai_model_change');
  assert.ok(ev && ev.actor === 'admin@yyc.test' && ev.detail.from === 'gpt-oss-120b' && ev.detail.to === 'qwen3.8-27b'); // who, old and new
});

test('MDL-08: a missing settings table says what to run, not a raw database error', async () => {
  const sb = fakeSb({ upsertError: { message: 'relation "public.app_settings" does not exist' } });
  await assert.rejects(() => saveChoice(sb, { email: 'a@b' }, { primary: 'gpt-oss-120b' }, { env: ENV, test: async () => ({ ok: true }) }), /supabase\/schema\.sql/);
});

test('MDL-09/14: Groq models send their own name; Qwen and gpt-oss both get JSON mode', async () => {
  const bodies = [];
  const forward = async (body) => { bodies.push(body); return groqOk('{"ok":true}'); };
  for (const id of ['gpt-oss-120b', 'qwen3.8-27b']) await makeLlm({ keys: ['k'], budget: noBudget, log() {}, forward, choice: { primary: id } }).json('x');
  assert.deepEqual(bodies.map((b) => b.model), ['openai/gpt-oss-120b', 'qwen/qwen3.8-27b']);
  assert.ok(bodies.every((b) => b.response_format && b.response_format.type === 'json_object'));
  const none = []; await makeLlm({ keys: ['k'], budget: noBudget, log() {}, forward: async (b) => { none.push(b); return groqOk('{"ok":true}'); } }).json('x'); // no choice at all
  assert.equal(none[0].model, 'openai/gpt-oss-120b');
});

test('MDL-14: a reply with a thinking block in front is still read', async () => {
  const llm = makeLlm({ keys: ['k'], budget: noBudget, log() {}, forward: async () => groqOk('<think>hmm, {not json}</think>\n{"answer":"ok"}'), choice: { primary: 'qwen3.8-27b' } });
  assert.deepEqual(await llm.json('x'), { answer: 'ok' });
});

test('MDL-09/15: Gemini answers through its own client, with no Groq budget or key', async () => {
  const calls = [];
  const gemini = async (a) => { calls.push(a); return { text: '{"hello":"world"}' }; };
  const llm = makeLlm({ keys: [], budget: { reserve: async () => { throw new Error('the Groq budget must not be used'); }, settle() {} }, env: { GEMINI_API_KEY: 'gk' }, log() {}, gemini, choice: { primary: 'gemini-3.5-flash-lite' } });
  assert.deepEqual(await llm.json('hi', { maxTokens: 900 }), { hello: 'world' });
  assert.equal(calls[0].model, 'gemini-3.5-flash-lite');
  assert.equal(calls[0].key, 'gk');
  assert.deepEqual(llm.info().used, ['gemini-3.5-flash-lite']);
});

test('MDL-12: when the main model cannot answer, the fallback writes that message and stays for the rest of it', async () => {
  const forwardCalls = [];
  const gemini = async () => ({ text: '{"from":"gemini"}' });
  const forward = async (b) => { forwardCalls.push(b.model); return { status: 429, text: 'Please try again in 5m0s (TPD)', retryAfter: '300' }; };
  const llm = makeLlm({ keys: ['k'], budget: noBudget, env: { GEMINI_API_KEY: 'g' }, log() {}, sleep: async () => {}, forward, gemini, choice: { primary: 'gpt-oss-120b', fallback: 'gemini-3.5-flash-lite' } });
  assert.deepEqual(await llm.json('first'), { from: 'gemini' });
  assert.deepEqual(await llm.json('second'), { from: 'gemini' });
  assert.equal(forwardCalls.length, 1, 'the failing main model is not asked again during the same message');
  const info = llm.info();
  assert.deepEqual([info.fellBack, info.reason, info.used], [true, 'daily', ['gemini-3.5-flash-lite']]);
  // the next message is a new client and tries the main model again
  const next = makeLlm({ keys: ['k'], budget: noBudget, log() {}, forward: async () => groqOk('{"from":"groq"}'), gemini, choice: { primary: 'gpt-oss-120b', fallback: 'gemini-3.5-flash-lite' } });
  assert.deepEqual(await next.json('third'), { from: 'groq' });
  assert.equal(next.info().fellBack, false);
});

test('MDL-12: without a fallback the problem is reported as before, and the fallback does not hide a failing fallback', async () => {
  const limited = async () => ({ status: 429, text: 'Please try again in 40s', retryAfter: '40' });
  await assert.rejects(() => makeLlm({ keys: ['k'], budget: noBudget, log() {}, sleep: async () => {}, forward: limited }).json('x'), (e) => e instanceof LlmError && e.kind === 'minute');
  const both = makeLlm({ keys: ['k'], budget: noBudget, env: { GEMINI_API_KEY: 'g' }, log() {}, sleep: async () => {}, forward: limited, gemini: async () => { throw new LlmError('http', 'down'); }, choice: { primary: 'gpt-oss-120b', fallback: 'gemini-3.5-flash-lite' } });
  await assert.rejects(() => both.json('x'), (e) => e.kind === 'http');
});

test('MDL-10: the model of a message is fixed when its client is made; a setting saved afterwards does not reach it', async () => {
  const seen = [];
  const forward = async (b) => { seen.push(b.model); return groqOk('{"ok":1}'); };
  const llm = makeLlm({ keys: ['k'], budget: noBudget, log() {}, forward, choice: { primary: 'gpt-oss-120b' } });
  await llm.json('analysis');
  // an admin saves a new model here; this message's second call (the answer) is already tied to its client
  await llm.json('answer');
  assert.deepEqual(seen, ['openai/gpt-oss-120b', 'openai/gpt-oss-120b']);
});

test('Gemini errors become the same kinds the pipeline already handles', () => {
  assert.equal(geminiProblem(429, { error: { status: 'RESOURCE_EXHAUSTED', message: 'Please retry in 12.3s.' } }, '').kind, 'minute');
  assert.equal(geminiProblem(429, { error: { status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded per day' } }, '').kind, 'daily');
  assert.equal(geminiProblem(403, null, '').kind, 'config');
  assert.equal(geminiProblem(400, { error: { message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT' } }, '').kind, 'config'); // Google answers a bad key with 400
  assert.equal(geminiProblem(503, null, '').kind, 'http');
});

test('Gemini: the key goes in a header, JSON is requested, the answer text is read, and no key means a clear error', async () => {
  let seen;
  const fetchImpl = async (url, init) => { seen = { url, init }; return { ok: true, status: 200, text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"a":1}' }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 5 } }) }; };
  const r = await geminiCall({ model: 'gemini-3.5-flash-lite', key: 'SECRET', system: 's', prompt: 'p', maxTokens: 800, fetchImpl });
  assert.equal(r.text, '{"a":1}');
  assert.ok(!seen.url.includes('SECRET'));
  assert.equal(seen.init.headers['x-goog-api-key'], 'SECRET');
  assert.equal(JSON.parse(seen.init.body).generationConfig.responseMimeType, 'application/json');
  await assert.rejects(() => geminiCall({ model: 'm', key: '', system: 's', prompt: 'p', maxTokens: 1 }), (e) => e.kind === 'config');
});

test('MDL-07: the Test passes only for JSON that tags the source and matches it; failures are in plain words', async () => {
  const make = (reply) => () => ({ json: async () => { if (reply instanceof Error) throw reply; return reply; } });
  assert.deepEqual((await testModel(ENV, 'qwen3.8-27b', { make: make({ answer: 'Prices rose 8 percent [C1].' }) })).ok, true);
  assert.match((await testModel(ENV, 'qwen3.8-27b', { make: make({ answer: 'Prices rose 8 percent.' }) })).error, /source/);
  assert.match((await testModel(ENV, 'qwen3.8-27b', { make: make({ answer: 'Prices rose 5 percent [C1].' }) })).error, /match/);
  assert.match((await testModel(ENV, 'qwen3.8-27b', { make: make({}) })).error, /JSON/);
  const limited = await testModel(ENV, 'qwen3.8-27b', { make: make(new LlmError('minute', 'raw upstream text', 9)) });
  assert.equal(limited.ok, false); assert.ok(!/raw upstream/.test(limited.error));
});

test('MDL-09/11/13: the Ask handler reads the choice for each message, uses it for both calls, and tells which model wrote the answer', async () => {
  const sent = [];
  const forward = async (body) => {
    sent.push(body.model);
    const analysis = /You prepare a question/.test(body.messages[1].content);
    return groqOk(JSON.stringify(analysis ? { intent: 'question', count: null, lever: null, standalone: 'How were prices raised?', keywords: ['pricing'] } : { answerable: true, answer: 'Prices rose 8 percent [C1].', followups: [] }));
  };
  const index = [{ id: 'd1', title: 'Acme Bakery', doc_type: 'case_study', industry: 'Food' }];
  const makeDeps = (_sb, _env, llm) => ({ llm, records: async () => [], docIndex: async () => index, retrieve: async () => ({ chunks: [{ doc_id: 'd1', pos: 0, heading: 'Pricing', text: 'Acme raised prices by 8 percent in 2025.', score: 0.03 }], docs: index, mode: 'hybrid' }) });
  const loads = [];
  const ask = async (choice) => handleAsk({ method: 'POST', headers: {}, body: { question: 'How were prices raised?' } }, {
    env: { SUPABASE_URL: 'u', SUPABASE_SERVICE_ROLE_KEY: 's', GROQ_API_KEY: 'k', GEMINI_API_KEY: 'g' }, now: Date.now,
    sb: { from: () => ({ insert: () => ({ select: () => ({ single: async () => ({ data: { id: 'log1' } }) }) }) }) },
    authenticate: async () => ({ ok: true, user: { id: 'u1', email: 'a@b' } }), makeDeps,
    loadCatalog: async () => { loads.push(choice); return normalizeCatalog({ recommended: choice.primary, fallback: choice.fallback }); },
    llmOptions: { keys: ['k'], budget: noBudget, log() {}, forward, sleep: async () => {} },
  });
  const a = await ask({ primary: 'qwen3.8-27b', fallback: null });
  assert.equal(a.status, 200);
  assert.deepEqual(sent, ['qwen/qwen3.8-27b', 'qwen/qwen3.8-27b'], 'both AI calls of one message use the one chosen model');
  assert.deepEqual(a.body.model, { id: 'qwen3.8-27b', label: 'Qwen 3.8 27B', fellBack: false });
  sent.length = 0;
  const b = await ask({ primary: 'gpt-oss-120b', fallback: null }); // the setting changed between two messages
  assert.deepEqual(sent, ['openai/gpt-oss-120b', 'openai/gpt-oss-120b']);
  assert.equal(b.body.model.id, 'gpt-oss-120b');
  assert.equal(loads.length, 2, 'the choice is read again for every message');
});

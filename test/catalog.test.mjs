// Phase 6: the list of AI models, who may choose which, and the admin's rules (server/ask/catalog.js). No network, no keys: a fake database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCatalog, loadCatalog, resolveChoice, effectiveRecommended, userView, setPref, adminView, saveCatalog, CatalogError, finder } from '../server/ask/catalog.js';
import { makeLlm } from '../server/ask/llm.js';
import { handleAsk } from '../server/ask/handler.js';

const ENV = { GROQ_API_KEY: 'g', GEMINI_API_KEY: 'k' };
const NO_GEMINI = { GROQ_API_KEY: 'g' };
const pass = async () => ({ ok: true, ms: 5 });

/* a stand-in for Supabase: app_settings rows by key */
function fakeSb({ rows = {}, fail = false, upsertError = null } = {}) {
  const state = { rows: { ...rows }, events: [], deleted: [] };
  const chain = (key) => ({
    maybeSingle: async () => (fail ? { data: null, error: { message: 'relation "app_settings" does not exist' } } : state.rows[key] !== undefined ? { data: { value: state.rows[key] }, error: null } : { data: null, error: null }),
  });
  return {
    state,
    from: (table) => ({
      select: () => ({ eq: (_c, key) => chain(key) }),
      upsert: async (r) => { if (upsertError) return { error: upsertError }; state.rows[r.key] = r.value; return { error: null }; },
      delete: () => ({ eq: async (_c, key) => { delete state.rows[key]; state.deleted.push(key); return { error: null }; } }),
      insert: async (r) => { state.events.push({ table, ...r }); return {}; },
    }),
  };
}
const admin = { id: 'a1', email: 'admin@x', isAdmin: true };
const person = { id: 'u1', email: 'u@x', isAdmin: false };

test('CAT-02/11: with nothing saved the three built-in models are on, and the Phase 5 choice decides Recommended and the fallback', async () => {
  const c = await loadCatalog(fakeSb());
  assert.deepEqual(c.models.map((m) => m.id), ['gpt-oss-120b', 'gemini-3.5-flash-lite', 'qwen3.8-27b']);
  assert.ok(c.models.every((m) => m.enabled));
  assert.equal(c.recommended, 'gpt-oss-120b'); assert.equal(c.fallback, null); assert.equal(c.source, 'default');
  const old = await loadCatalog(fakeSb({ rows: { ask_model: { primary: 'qwen3.8-27b', fallback: 'gemini-3.5-flash-lite' } } }));
  assert.equal(old.recommended, 'qwen3.8-27b'); assert.equal(old.fallback, 'gemini-3.5-flash-lite');
});

test('CAT-11: a missing table, a database that is down or a damaged value never break the list', async () => {
  assert.equal((await loadCatalog(fakeSb({ fail: true }))).recommended, 'gpt-oss-120b');
  assert.equal((await loadCatalog({ from: () => { throw new Error('down'); } })).recommended, 'gpt-oss-120b');
  const junk = await loadCatalog(fakeSb({ rows: { ai_catalog: { models: 'nope', recommended: 42, fallback: {} } } }));
  assert.equal(junk.models.length, 3); assert.equal(junk.recommended, 'gpt-oss-120b');
});

test('CAT-04: Recommended is a model that is on, the fallback differs, and at least one model is always on', () => {
  const all = (enabled) => ['gpt-oss-120b', 'gemini-3.5-flash-lite', 'qwen3.8-27b'].map((id) => ({ id, enabled }));
  const none = normalizeCatalog({ models: all(false), recommended: 'qwen3.8-27b' });
  assert.ok(none.models.some((m) => m.enabled), 'a list with everything off turns a built-in back on');
  const off = normalizeCatalog({ models: [{ id: 'qwen3.8-27b', enabled: false }], recommended: 'qwen3.8-27b', fallback: 'qwen3.8-27b' });
  assert.notEqual(off.recommended, 'qwen3.8-27b', 'a model that is off cannot be Recommended');
  const same = normalizeCatalog({ recommended: 'gemini-3.5-flash-lite', fallback: 'gemini-3.5-flash-lite' });
  assert.equal(same.fallback, null);
  const bad = normalizeCatalog({ models: [{ id: 'x', provider: 'openai', model: 'gpt-9' }, { id: 'ok-1', provider: 'groq', model: 'meta/llama-4' }, { id: 'bad id', provider: 'groq', model: 'm' }] });
  assert.deepEqual(bad.models.map((m) => m.id), ['ok-1', 'gpt-oss-120b', 'gemini-3.5-flash-lite', 'qwen3.8-27b'], 'only Groq and Gemini, with a clean id');
});

test('PICK-07/08: the server uses the wanted model only if it is in the list, on and set up; otherwise Recommended', () => {
  const cat = normalizeCatalog({ models: [{ id: 'qwen3.8-27b', enabled: false }], recommended: 'gemini-3.5-flash-lite', fallback: 'gpt-oss-120b' });
  assert.equal(resolveChoice(cat, 'gpt-oss-120b', ENV).primary, 'gpt-oss-120b');
  assert.equal(resolveChoice(cat, 'qwen3.8-27b', ENV).primary, 'gemini-3.5-flash-lite', 'switched off');
  assert.equal(resolveChoice(cat, 'made-up', ENV).primary, 'gemini-3.5-flash-lite', 'not in the list');
  assert.equal(resolveChoice(cat, { evil: 1 }, ENV).primary, 'gemini-3.5-flash-lite', 'not even a string');
  assert.equal(resolveChoice(cat, 'gemini-3.5-flash-lite', NO_GEMINI).primary, 'gpt-oss-120b', 'its key is missing: the fallback answers');
  assert.equal(effectiveRecommended(cat, NO_GEMINI), 'gpt-oss-120b');
});

test('PICK-11: the fallback covers the chosen model; choosing the fallback itself falls back to Recommended', () => {
  const cat = normalizeCatalog({ recommended: 'gemini-3.5-flash-lite', fallback: 'gpt-oss-120b' });
  assert.deepEqual(resolveChoice(cat, 'qwen3.8-27b', ENV), { primary: 'qwen3.8-27b', fallback: 'gpt-oss-120b', followed: false });
  const own = resolveChoice(cat, 'gpt-oss-120b', ENV);
  assert.equal(own.primary, 'gpt-oss-120b'); assert.equal(own.fallback, 'gemini-3.5-flash-lite');
  const plain = resolveChoice(cat, null, ENV);
  assert.equal(plain.primary, 'gemini-3.5-flash-lite'); assert.equal(plain.followed, true);
});

test('PICK-02/05/08/09: people see only models that are on and set up; admins also see the ones not set up; the remembered choice is checked', async () => {
  const sb = fakeSb({ rows: { ai_catalog: { models: [{ id: 'qwen3.8-27b', enabled: false }], recommended: 'gpt-oss-120b', fallback: null }, 'ai_pref:u1': { model: 'gemini-3.5-flash-lite' } } });
  const v = await userView(sb, ENV, person);
  assert.deepEqual(v.models.map((m) => m.id), ['gpt-oss-120b', 'gemini-3.5-flash-lite']);
  assert.equal(v.mine, 'gemini-3.5-flash-lite'); assert.equal(v.canManage, false);
  assert.ok(!JSON.stringify(v).includes('GROQ') && !JSON.stringify(v).includes('"k"'), 'no key ever reaches the screen');
  const noKey = await userView(sb, NO_GEMINI, person);
  assert.deepEqual(noKey.models.map((m) => m.id), ['gpt-oss-120b']); assert.equal(noKey.mine, null, 'a remembered model that is not usable is forgotten');
  const adm = await userView(sb, NO_GEMINI, admin);
  assert.equal(adm.models.find((m) => m.id === 'gemini-3.5-flash-lite').ready, false); assert.equal(adm.canManage, true);
});

test('PICK-05/07: saving the choice checks the model; null goes back to Recommended; a failure says so', async () => {
  const sb = fakeSb();
  assert.deepEqual(await setPref(sb, person, 'qwen3.8-27b', ENV), { mine: 'qwen3.8-27b' });
  assert.deepEqual(sb.state.rows['ai_pref:u1'], { model: 'qwen3.8-27b' });
  await assert.rejects(() => setPref(sb, person, 'made-up', ENV), (e) => e instanceof CatalogError && e.status === 400);
  await assert.rejects(() => setPref(sb, person, 'gemini-3.5-flash-lite', NO_GEMINI), /not available/);
  await assert.rejects(() => setPref(sb, { email: 'g' }, 'qwen3.8-27b', ENV), (e) => e.status === 401);
  assert.deepEqual(await setPref(sb, person, null, ENV), { mine: null });
  assert.ok(sb.state.deleted.includes('ai_pref:u1'));
  await assert.rejects(() => setPref(fakeSb({ upsertError: { message: 'x' } }), person, 'qwen3.8-27b', ENV), (e) => e.status === 502);
});

const start = async (sb = fakeSb()) => (await adminView(sb, ENV)).models.map(({ id, provider, model, label, desc, enabled, pin, pout }) => ({ id, provider, model, label, desc, enabled, pin, pout }));

test('CAT-03/04: saving checks the rules and tests what is Recommended, fallback or newly on', async () => {
  const sb = fakeSb(); const models = await start(sb); const tested = [];
  const test = async (w) => { tested.push(w.model); return { ok: true, ms: 1 }; };
  const rej = (input, re) => assert.rejects(() => saveCatalog(sb, admin, input, { env: ENV, test }), re);
  await rej({ models, recommended: 'nope' }, /Recommended model from the list/);
  await rej({ models, recommended: 'gpt-oss-120b', fallback: 'gpt-oss-120b' }, /different model/);
  await rej({ models: models.map((m) => (m.id === 'gpt-oss-120b' ? { ...m, enabled: false } : m)), recommended: 'gpt-oss-120b' }, /must be switched on/);
  await rej({ models: models.map((m) => (m.id === 'qwen3.8-27b' ? { ...m, enabled: false } : m)), recommended: 'gpt-oss-120b', fallback: 'qwen3.8-27b' }, /fallback model must be switched on/);
  await rej({ models: models.map((m) => ({ ...m, enabled: false })), recommended: 'gpt-oss-120b' }, /must be switched on|At least one/);
  assert.equal(sb.state.rows.ai_catalog, undefined, 'nothing was written by a refused save');
  const out = await saveCatalog(sb, admin, { models, recommended: 'gemini-3.5-flash-lite', fallback: 'gpt-oss-120b' }, { env: ENV, test });
  assert.deepEqual(out, { recommended: 'gemini-3.5-flash-lite', fallback: 'gpt-oss-120b' });
  assert.deepEqual(tested.sort(), ['gemini-3.5-flash-lite', 'openai/gpt-oss-120b']);
  assert.equal(sb.state.rows.ai_catalog.recommended, 'gemini-3.5-flash-lite');
  const ev = sb.state.events.find((e) => e.action === 'ai_model_change');
  assert.equal(ev.detail.to, 'gemini-3.5-flash-lite'); assert.equal(ev.detail.from, 'gpt-oss-120b');
});

test('CAT-06/07: a model that fails its test or has no key is never switched on; nothing is saved', async () => {
  const sb = fakeSb(); const models = await start(sb);
  await assert.rejects(() => saveCatalog(sb, admin, { models, recommended: 'gemini-3.5-flash-lite' }, { env: NO_GEMINI, test: pass }), /not set up on this server/);
  await assert.rejects(() => saveCatalog(sb, admin, { models, recommended: 'qwen3.8-27b' }, { env: ENV, test: async () => ({ ok: false, error: 'its rate limit is reached right now' }) }), /did not pass the test: its rate limit/);
  assert.equal(sb.state.rows.ai_catalog, undefined);
});

test('CAT-05/08: a new Groq or Gemini model is added switched off; other providers, bad ids and duplicates are refused; nothing is deleted', async () => {
  const sb = fakeSb(); const models = await start(sb);
  const add = (extra) => saveCatalog(sb, admin, { models: [...models, extra], recommended: 'gpt-oss-120b' }, { env: ENV, test: pass });
  await assert.rejects(() => add({ provider: 'openai', model: 'gpt-9', label: 'x' }), /Only Groq and Gemini/);
  await assert.rejects(() => add({ provider: 'groq', model: 'bad model!', label: 'x' }), /model ID is not valid/);
  await assert.rejects(() => add({ provider: 'groq', model: 'qwen/qwen3.8-27b', label: 'dup' }), /twice/);
  await add({ provider: 'groq', model: 'meta-llama/llama-4-scout', label: 'Llama 4 Scout', desc: 'Light and fast', enabled: true, pin: '0.11', pout: 0.34 });
  const saved = sb.state.rows.ai_catalog.models.find((m) => m.model === 'meta-llama/llama-4-scout');
  assert.equal(saved.enabled, false, 'a new model starts off even if the browser says otherwise');
  assert.equal(saved.id, 'meta-llama-llama-4-scout'); assert.equal(saved.pin, 0.11);
  assert.equal(sb.state.events.at(-1).detail.changes[0], 'added Llama 4 Scout');
  const again = await saveCatalog(sb, admin, { models: models.slice(0, 2), recommended: 'gpt-oss-120b' }, { env: ENV, test: pass }); // the browser leaves some out
  assert.ok(again && sb.state.rows.ai_catalog.models.some((m) => m.id === 'qwen3.8-27b' && m.enabled === false), 'a model that is left out is switched off, not deleted');
  // an existing model keeps its provider and model name even if the browser sends others
  await saveCatalog(sb, admin, { models: models.map((m) => (m.id === 'qwen3.8-27b' ? { ...m, provider: 'gemini', model: 'evil', label: 'Qwen renamed' } : m)), recommended: 'gpt-oss-120b' }, { env: ENV, test: pass });
  const q = sb.state.rows.ai_catalog.models.find((m) => m.id === 'qwen3.8-27b');
  assert.equal(q.provider, 'groq'); assert.equal(q.model, 'qwen/qwen3.8-27b'); assert.equal(q.label, 'Qwen renamed');
});

test('CAT-10: a failed write says what to do when the table is missing', async () => {
  const sb = fakeSb({ upsertError: { message: 'relation "public.app_settings" does not exist' } });
  await assert.rejects(() => saveCatalog(sb, admin, { models: [], recommended: 'x' }, { env: ENV, test: pass }), /model list is missing|Choose/);
  const models = await start(fakeSb());
  await assert.rejects(() => saveCatalog(sb, admin, { models, recommended: 'gpt-oss-120b' }, { env: ENV, test: pass }), /app_settings/);
});

test('the AI client can run a model that only exists in the admin list, and a test candidate', async () => {
  const sent = [];
  const forward = async (body) => { sent.push(body.model); return { status: 200, text: JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }), retryAfter: null }; };
  const catalog = [{ id: 'llama', provider: 'groq', model: 'meta-llama/llama-4-scout', label: 'Llama' }];
  const llm = makeLlm({ env: ENV, choice: { primary: 'llama', fallback: null }, catalog, keys: ['k'], forward, budget: { reserve: async () => ({ entry: {} }), settle() {} }, log() {} });
  assert.deepEqual(await llm.json('hi'), { ok: true });
  assert.deepEqual(sent, ['meta-llama/llama-4-scout']);
  assert.equal(finder(catalog)('llama').via, 'Groq');
  const unknown = makeLlm({ env: ENV, choice: { primary: 'gone', fallback: null }, catalog, keys: ['k'], forward, budget: { reserve: async () => ({ entry: {} }), settle() {} }, log() {} });
  await unknown.json('hi');
  assert.equal(sent.at(-1), 'openai/gpt-oss-120b', 'an unknown model id never breaks an answer: the built-in default is used');
});

test('PICK-07: the Ask handler uses the model named in the message only when allowed, and a broken list still answers', async () => {
  const sent = [];
  const forward = async (body) => {
    sent.push(body.model);
    const analysis = /You prepare a question/.test(body.messages[1].content);
    return { status: 200, text: JSON.stringify({ choices: [{ message: { content: JSON.stringify(analysis ? { intent: 'question', count: null, lever: null, standalone: 'How were prices raised?', keywords: ['pricing'] } : { answerable: true, answer: 'Prices rose 8 percent [C1].', followups: [] }) } }] }), retryAfter: null };
  };
  const index = [{ id: 'd1', title: 'Acme Bakery', doc_type: 'case_study', industry: 'Food' }];
  const makeDeps = (_sb, _env, llm) => ({ llm, records: async () => [], docIndex: async () => index, retrieve: async () => ({ chunks: [{ doc_id: 'd1', pos: 0, heading: 'Pricing', text: 'Acme raised prices by 8 percent in 2024.' }], stats: {} }) });
  const base = { question: 'How were prices raised?' };
  const sb = fakeSb({ rows: { ai_catalog: { models: [{ id: 'qwen3.8-27b', enabled: false }], recommended: 'gpt-oss-120b', fallback: null } } });
  const ask = (body, over = {}) => handleAsk({ method: 'POST', headers: {}, body }, {
    env: { SUPABASE_URL: 'u', SUPABASE_SERVICE_ROLE_KEY: 's', ...ENV }, now: Date.now, sb: { ...sb, from: (t) => (t === 'app_settings' ? sb.from(t) : { insert: () => ({ select: () => ({ single: async () => ({ data: { id: 'l' } }) }) }) }) },
    authenticate: async () => ({ ok: true, user: { id: 'u1', email: 'a@b' } }), makeDeps, llmOptions: { keys: ['k'], budget: { reserve: async () => ({ entry: {} }), settle() {} }, log() {}, forward, sleep: async () => {} }, ...over,
  });
  const a = await ask({ ...base, model: 'gemini-3.5-flash-lite' }, { llmOptions: { keys: ['k'], budget: { reserve: async () => ({ entry: {} }), settle() {} }, log() {}, forward, sleep: async () => {}, gemini: async ({ model }) => { sent.push(model); return { text: JSON.stringify({ intent: 'question', count: null, lever: null, standalone: 'How were prices raised?', keywords: ['pricing'], answerable: true, answer: 'Prices rose 8 percent [C1].', followups: [] }) }; } } });
  assert.equal(a.status, 200); assert.equal(a.body.model.id, 'gemini-3.5-flash-lite'); assert.ok(sent.every((m) => m === 'gemini-3.5-flash-lite'));
  sent.length = 0;
  const b = await ask({ ...base, model: 'qwen3.8-27b' }); // switched off: Recommended answers
  assert.equal(b.status, 200); assert.equal(b.body.model.id, 'gpt-oss-120b'); assert.ok(sent.every((m) => m === 'openai/gpt-oss-120b'));
  sent.length = 0;
  const c = await ask({ ...base, model: ['x'] }, { loadCatalog: async () => { throw new Error('list unreadable'); } }); // a broken list: the built-in default answers
  assert.equal(c.status, 200); assert.equal(c.body.model.id, 'gpt-oss-120b');
});

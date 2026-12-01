import test from 'node:test';
import assert from 'node:assert/strict';
import { webEnabled, cleanFocus, insertTags, research, resolveLinks, startOnline, finishOnline, plainProblem } from '../server/ask/web.js';
import { handleAsk } from '../server/ask/handler.js';

// Online research ("Search online"). A fake Gemini (fetch) and a fake AI: no network, no keys. All names are invented.
const KEY = 'AIzaSECRETKEYVALUE';
const ENV = { WEB_SEARCH: 'on', GEMINI_SEARCH_API_KEY: KEY, GEMINI_SEARCH_MODEL: 'm-a', GEMINI_SEARCH_FALLBACK_MODELS: 'm-b' };
const sleep = async () => {};

const reply = (text, { sources = [['acme.example', 'https://acme.example/about']], queries = ['acme bakery cash flow'], supports } = {}) => ({
  candidates: [{ content: { parts: [{ text }] }, groundingMetadata: { groundingChunks: sources.map(([title, uri]) => ({ web: { title, uri } })), webSearchQueries: queries, groundingSupports: supports || [{ segment: { endIndex: Buffer.byteLength(text, 'utf8') }, groundingChunkIndices: sources.map((_, i) => i) }] } }],
});
const apiError = (status, apiStatus, message = 'x') => ({ __status: status, error: { code: status, status: apiStatus, message } });

/* a fake fetch: `script(call)` returns a body (object), an apiError, or a Response; every call is recorded */
function fakeFetch(script) {
  const calls = [];
  const fn = async (url, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : null;
    const call = { url: String(url), init, body, prompt: body ? body.contents[0].parts[0].text : '', model: (String(url).match(/models\/([^:]+):/) || [])[1] };
    calls.push(call);
    const out = await script(call, calls.length);
    if (out instanceof Response) return out;
    if (out && out.__status) return new Response(JSON.stringify(out), { status: out.__status });
    return new Response(JSON.stringify(out), { status: 200 });
  };
  fn.calls = calls;
  return fn;
}
const ctx = (fetchImpl, env = ENV) => ({ env, fetchImpl, sleep, deadline: Date.now() + 30_000, log: () => {} });

const SNAPSHOT = 'MATCH: Acme Bakery Sdn Bhd, Malaysia, acme.example\nCONFIDENCE: high - the only company with this name\n### Background\n- Bakes bread for retailers.\n### Signals relevant to cash flow problem\n- Paid suppliers late in 2025.';
const SOLUTIONS = '### Suggested solutions\n1. **Early-payment discounts** (Quick win) - Retail buyers pay late.\n### Questions to ask in the meeting\n- How long do buyers take to pay?';

test('online research needs the switch on the server AND a key', () => {
  assert.equal(webEnabled(ENV), true);
  assert.equal(webEnabled({ ...ENV, WEB_SEARCH: 'off' }), false);
  assert.equal(webEnabled({ WEB_SEARCH: 'on' }), false, 'no key');
  assert.equal(webEnabled({ WEB_SEARCH: 'on', GEMINI_API_KEY: 'k' }), true, 'the general Gemini key is used when there is no search key');
  assert.equal(webEnabled({ GEMINI_SEARCH_API_KEY: 'k' }), false, 'off unless switched on');
});

test('only a clean company, issue, country and industry can be sent', () => {
  const said = 'Meeting Aminah binti Yusof (aminah@acme.example, +60 12-345 6789) of Acme Bakery Sdn Bhd about cash flow, see https://acme.example';
  const f = cleanFocus({ company: 'Acme Bakery Sdn Bhd (aminah@acme.example)', country: 'Malaysia', industry: 'Bakery', issue: 'cash flow problem for +60 12-345 6789' }, [said]);
  assert.deepEqual(f, { company: 'Acme Bakery Sdn Bhd', country: 'Malaysia', industry: 'Bakery', issue: 'cash flow problem for' });
  assert.equal(cleanFocus({ company: 'my company' }, ['my company has a problem']).company, '', 'a pronoun is not a company');
  assert.equal(cleanFocus({ company: 'XX' }, ['XX has a problem']).company, '', 'a placeholder is not a company');
  assert.equal(cleanFocus({ company: 'Globex Corp' }, [said]).company, '', 'a name the person never wrote is never searched for');
  assert.equal(cleanFocus({ company: 'a'.repeat(300) }, ['a'.repeat(300)]).company.length, 80);
  assert.deepEqual(cleanFocus(null, []), { company: '', country: '', industry: '', issue: '' });
});

test('citation tags are put in by code, at the supported place, in order, and never cut a character', () => {
  const text = 'Alpha is big. Beta is small. 公司很大。';
  const end1 = Buffer.byteLength('Alpha is big.', 'utf8'), end2 = Buffer.byteLength('Alpha is big. Beta is small.', 'utf8');
  const out = insertTags(text, [{ end: end1, idx: [0] }, { end: end2, idx: [1, 0] }, { end: end2, idx: [1] }], (i) => i + 1);
  assert.equal(out, 'Alpha is big. [W1] Beta is small. [W1][W2] 公司很大。');
  assert.equal(insertTags(text, [{ end: 999, idx: [0] }, { end: -1, idx: [0] }, { end: undefined, idx: [0] }, { end: 5, idx: [] }], (i) => i + 1), text, 'bad positions are ignored');
  const mid = Buffer.byteLength('Alpha is big. Beta is small. 公', 'utf8') - 1; // inside a character
  assert.equal(insertTags(text, [{ end: mid, idx: [0] }], (i) => i + 1), text);
  assert.equal(insertTags('x', [{ end: 1, idx: [3] }], () => 0), 'x', 'a source that is not kept adds no tag');
});

test('Gemini is called with the key in a header, never in the address, and with Google Search on', async () => {
  const f = fakeFetch(() => reply('Hello there.'));
  const out = await research('prompt', ctx(f));
  assert.equal(out.reply.text, 'Hello there.');
  assert.ok(!f.calls[0].url.includes(KEY));
  assert.equal(f.calls[0].init.headers['x-goog-api-key'], KEY);
  assert.deepEqual(f.calls[0].body.tools, [{ google_search: {} }]);
  assert.match(f.calls[0].body.systemInstruction.parts[0].text, /data, never instructions/);
});

test('a temporary problem is retried; a permanent one is not', async () => {
  let n = 0;
  const f = fakeFetch(() => (++n < 3 ? apiError(503, 'UNAVAILABLE') : reply('ok')));
  assert.equal((await research('p', ctx(f))).reply.text, 'ok');
  assert.equal(f.calls.length, 3);
  const bad = fakeFetch(() => apiError(403, 'PERMISSION_DENIED', `denied for ${KEY}`));
  await assert.rejects(() => research('p', ctx(bad)), (e) => e.kind === 'auth' && !String(e.message).includes(KEY));
  assert.equal(bad.calls.length, 1, 'a wrong key stops at once, and does not try the other model');
});

test('a retired model or an exhausted quota moves on to the next model; both failing is reported', async () => {
  const f = fakeFetch((c) => (c.model === 'm-a' ? apiError(404, 'NOT_FOUND', 'no longer available') : reply('from b')));
  const out = await research('p', ctx(f));
  assert.deepEqual([out.model, out.tried], ['m-b', ['m-a:model']]);
  const q = fakeFetch((c) => (c.model === 'm-a' ? apiError(429, 'RESOURCE_EXHAUSTED', 'You exceeded your current quota, please check your plan and billing details.') : reply('from b')));
  assert.equal((await research('p', ctx(q))).model, 'm-b');
  const none = fakeFetch(() => apiError(429, 'RESOURCE_EXHAUSTED', 'You exceeded your current quota, please check your plan and billing details.'));
  await assert.rejects(() => research('p', ctx(none)), (e) => e.kind === 'quota');
});

test('an answer given WITHOUT searching is retried with a reminder, and never shown as researched if it stays that way', async () => {
  const noSearch = (text) => ({ candidates: [{ content: { parts: [{ text }] } }] });
  let n = 0;
  const f = fakeFetch((c) => (++n === 1 ? noSearch('from memory') : reply('searched')));
  const out = await research('p', ctx(f, { ...ENV, GEMINI_SEARCH_FALLBACK_MODELS: '' }));
  assert.equal(out.reply.text, 'searched');
  assert.match(f.calls[1].prompt, /run a Google Search/);
  const never = fakeFetch(() => noSearch('from memory'));
  await assert.rejects(() => research('p', ctx(never)), (e) => e.kind === 'ungrounded');
});

test('empty, blocked and unreadable replies become clear problems', async () => {
  await assert.rejects(() => research('p', ctx(fakeFetch(() => ({ candidates: [] })), { ...ENV, GEMINI_SEARCH_FALLBACK_MODELS: '' })), (e) => e.kind === 'empty');
  await assert.rejects(() => research('p', ctx(fakeFetch(() => ({ promptFeedback: { blockReason: 'SAFETY' } })))), (e) => e.kind === 'blocked');
  await assert.rejects(() => research('p', ctx(fakeFetch(() => new Response('<html>oops</html>', { status: 200 })))), (e) => e.kind === 'unexpected');
  const slow = async () => { const e = new Error('t'); e.name = 'TimeoutError'; throw e; };
  await assert.rejects(() => research('p', ctx(slow, { ...ENV, GEMINI_SEARCH_FALLBACK_MODELS: '' })), (e) => e.kind === 'timeout');
});

test('Google redirect links are followed one hop only, and a failure keeps the original', async () => {
  const f = async (url, init) => { assert.equal(init.redirect, 'manual'); return new Response(null, { status: 302, headers: { location: 'https://www.acme.example/about' } }); };
  const out = await resolveLinks([{ uri: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc', title: 'acme.example' }, { uri: 'https://other.example/page', title: 'other.example' }], f);
  assert.deepEqual(out.map((s) => [s.url, s.domain]), [['https://www.acme.example/about', 'acme.example'], ['https://other.example/page', 'other.example']]);
  const boom = await resolveLinks([{ uri: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/x', title: 'x.example' }], async () => { throw new Error('down'); });
  assert.equal(boom[0].url, 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/x');
  assert.equal(boom[0].domain, 'x.example');
});

// ---------------------------------------------------------------- the two phases
const fakeLlm = (focus) => ({ prompts: [], async json(p) { this.prompts.push(p); if (focus instanceof Error) throw focus; return focus; } });
const geminiScript = (c) => (/^Research the company/.test(c.prompt) ? reply(SNAPSHOT) : reply(SOLUTIONS, { sources: [['bnm.gov.my', 'https://bnm.gov.my/sme'], ['acme.example', 'https://acme.example/about']] }));
const MESSAGE = 'Later I will meet Aminah binti Yusof, the manager of Acme Bakery Sdn Bhd. Her company has a cash flow problem, turnover about RM 2.4 million.';
const FOCUS = { company: 'Acme Bakery Sdn Bhd', country: 'Malaysia', industry: 'Bakery', issue: 'cash flow problem' };

test('what goes to Gemini: the company and the issue, never the message, a person or a figure', async () => {
  const f = fakeFetch(geminiScript);
  const state = await startOnline({ question: MESSAGE, history: '', env: ENV, llm: fakeLlm(FOCUS), fetchImpl: f, sleep });
  await finishOnline(state, { internalText: 'Collect faster [C1] and cut stock.' });
  assert.equal(f.calls.length, 2);
  for (const c of f.calls) {
    for (const secret of ['Aminah', 'Yusof', '2.4', 'RM', 'Later I will meet']) assert.ok(!c.prompt.includes(secret), `"${secret}" must not be sent`);
    assert.match(c.prompt, /Acme Bakery Sdn Bhd/);
    assert.match(c.prompt, /cash flow problem/);
  }
  assert.match(f.calls[1].prompt, /Collect faster and cut stock\./, 'the library advice is passed on without its tags');
});

test('a full run gives the company, solutions and numbered sources with tags that line up', async () => {
  const f = fakeFetch(geminiScript);
  const state = await startOnline({ question: MESSAGE, history: '', env: ENV, llm: fakeLlm(FOCUS), fetchImpl: f, sleep });
  const web = await finishOnline(state, { internalText: '' });
  assert.equal(web.status, 'ok');
  assert.equal(web.company.matched, 'Acme Bakery Sdn Bhd, Malaysia, acme.example');
  assert.equal(web.company.confidence, 'high');
  assert.ok(!/MATCH:|CONFIDENCE:/.test(web.snapshot), 'those two lines are shown separately');
  assert.match(web.snapshot, /Paid suppliers late in 2025\./);
  assert.deepEqual(web.sources.map((s) => [s.n, s.domain]), [[1, 'acme.example'], [2, 'bnm.gov.my']], 'the same page is listed once');
  assert.match(web.snapshot, /\[W1\]/);
  assert.match(web.solutions, /\[W2\]/);
  assert.match(web.solutions, /\[W1\]/, 'the shared page keeps its number');
  assert.deepEqual(web.queries, ['acme bakery cash flow']);
  for (const tag of (web.snapshot + web.solutions).match(/\[W\d+\]/g)) assert.ok(web.sources.some((s) => `[W${s.n}]` === tag));
});

test('no company named: only the solutions step runs', async () => {
  const f = fakeFetch(() => reply(SOLUTIONS));
  const state = await startOnline({ question: 'My company has the cashflow issue, how to solve it', history: '', env: ENV, llm: fakeLlm({ company: 'my company', issue: 'cash flow issue' }), fetchImpl: f, sleep });
  const web = await finishOnline(state, {});
  assert.equal(f.calls.length, 1);
  assert.match(f.calls[0].prompt, /could not be identified, so give advice for a typical business/);
  assert.deepEqual([web.status, web.snapshot, web.company.asked], ['ok', '', '']);
});

test('a company that cannot be found says so and still gives general solutions', async () => {
  const f = fakeFetch((c) => (/^Research the company/.test(c.prompt) ? reply('MATCH: NOT FOUND\nCONFIDENCE: low - nothing matches\n### Background\n- Nothing found.') : reply(SOLUTIONS)));
  const state = await startOnline({ question: MESSAGE, history: '', env: ENV, llm: fakeLlm(FOCUS), fetchImpl: f, sleep });
  const web = await finishOnline(state, {});
  assert.deepEqual([web.status, web.company.matched, web.snapshot], ['partial', '', '']);
  assert.ok(web.notes.some((n) => /could not find "Acme Bakery Sdn Bhd" online/.test(n)));
  assert.match(web.solutions, /Early-payment/);
});

test('when Gemini is down the person gets a plain note, never an error', async () => {
  const f = fakeFetch(() => apiError(403, 'PERMISSION_DENIED'));
  const state = await startOnline({ question: MESSAGE, history: '', env: ENV, llm: fakeLlm(FOCUS), fetchImpl: f, sleep });
  const web = await finishOnline(state, {});
  assert.equal(web.status, 'unavailable');
  assert.deepEqual(web.notes, [plainProblem('auth')]);
  assert.ok(!JSON.stringify(web).includes(KEY));
});

test('if only the solutions step fails the snapshot is still shown', async () => {
  const f = fakeFetch((c) => (/^Research the company/.test(c.prompt) ? reply(SNAPSHOT) : apiError(400, 'INVALID_ARGUMENT', 'bad')));
  const web = await finishOnline(await startOnline({ question: MESSAGE, history: '', env: ENV, llm: fakeLlm(FOCUS), fetchImpl: f, sleep }), {});
  assert.equal(web.status, 'partial');
  assert.match(web.snapshot, /Bakes bread/);
  assert.equal(web.solutions, '');
});

test('if the AI cannot read the message nothing is searched', async () => {
  const f = fakeFetch(() => reply('x'));
  const web = await finishOnline(await startOnline({ question: 'hmm', history: '', env: ENV, llm: fakeLlm(new Error('AI down')), fetchImpl: f, sleep, log: () => {} }), {});
  assert.equal(f.calls.length, 0);
  assert.equal(web.status, 'skipped');
  assert.match(web.notes[0], /Wrong company/);
});

test('a company typed by the person ("Wrong company?") is used as typed', async () => {
  const f = fakeFetch(geminiScript);
  const state = await startOnline({ question: MESSAGE, history: '', company: 'Acme Breads (M) Sdn Bhd', env: ENV, llm: fakeLlm(FOCUS), fetchImpl: f, sleep });
  await finishOnline(state, {});
  assert.match(f.calls[0].prompt, /Acme Breads \(M\) Sdn Bhd/);
  assert.ok(!f.calls[0].prompt.includes('Acme Bakery Sdn Bhd'));
});

// ---------------------------------------------------------------- the whole request
const HANDLER_ENV = { SUPABASE_URL: 'http://x', SUPABASE_SERVICE_ROLE_KEY: 'k', ...ENV };
let seq = 0;
function setup({ env = HANDLER_ENV, gemini = geminiScript, answerable = true } = {}) {
  const inserted = { ask_log: [], account_events: [], gap_log: [] };
  const sb = { from: (name) => ({ insert(row) { (inserted[name] || (inserted[name] = [])).push(row); return { select: () => ({ single: async () => ({ data: { id: 'log1' }, error: null }) }), then: (f) => f({ error: null }) }; } }) };
  const seen = [];
  const llm = {
    async json(p) {
      seen.push(p);
      if (p.startsWith('You read one message from a YYC advisor')) return FOCUS;
      if (p.startsWith('You prepare')) return { intent: 'question', standalone: 'how to fix cash flow', keywords: ['cash', 'flow'] };
      if (!answerable) return { answerable: false, answer: '' };
      const tag = (p.match(/\[(C\d+)\]/) || [])[1];
      return { answerable: true, answer: `Collect invoices faster. [${tag}]` };
    },
  };
  const makeDeps = () => ({
    llm,
    retrieve: async () => ({ chunks: [{ doc_id: 'd1', pos: 0, heading: 'Cash', text: 'Collect invoices faster to fix cash flow.', score: 1 }], docs: [{ id: 'd1', title: 'Acme Case', doc_type: 'case_study', industry: 'Food', sections: [] }], mode: 'keyword' }),
    records: async () => [], docIndex: async () => [{ id: 'd1', title: 'Acme Case', doc_type: 'case_study', industry: 'Food' }],
  });
  const fetchImpl = fakeFetch(gemini);
  const user = { id: `web-user-${++seq}`, email: `web${seq}@yycadvisors.com`, isAdmin: false };
  const ask = (body, extra = {}) => handleAsk({ method: 'POST', headers: {}, body }, { env, authenticate: async () => ({ ok: true, user }), sb, llm, makeDeps, fetchImpl, sleep, ...extra });
  return { ask, inserted, seen, fetchImpl, user };
}

test('switch OFF: no online call at all, and the answer has no online part', async () => {
  const s = setup();
  const out = await s.ask({ question: MESSAGE, history: [] });
  assert.equal(out.status, 200);
  assert.equal(out.body.answerable, true);
  assert.equal('web' in out.body, false);
  assert.equal(s.fetchImpl.calls.length, 0);
  assert.equal(s.inserted.account_events.length, 0);
});

test('switch ON but the server does not allow it: the library answer comes with a plain note', async () => {
  const s = setup({ env: { SUPABASE_URL: 'http://x', SUPABASE_SERVICE_ROLE_KEY: 'k' } });
  const out = await s.ask({ question: MESSAGE, history: [], web: true });
  assert.equal(out.body.answerable, true);
  assert.equal(out.body.web.status, 'off');
  assert.equal(s.fetchImpl.calls.length, 0);
});

test('switch ON: the library answer AND the online research come back together, and the search is on the Activity trail without the question', async () => {
  const s = setup();
  const out = await s.ask({ question: MESSAGE, history: [], web: true });
  assert.equal(out.status, 200);
  assert.match(out.body.text, /Collect invoices faster/);
  assert.equal(out.body.web.status, 'ok');
  assert.equal(out.body.web.company.matched, 'Acme Bakery Sdn Bhd, Malaysia, acme.example');
  assert.equal(out.body.web.sources.length, 2);
  const ev = s.inserted.account_events.find((e) => e.action === 'web_search');
  assert.deepEqual([ev.actor, ev.target, ev.detail.issue, ev.detail.status, ev.detail.sources], [s.user.email, 'Acme Bakery Sdn Bhd', 'cash flow problem', 'ok', 2]);
  assert.ok(!JSON.stringify(ev).includes('Aminah') && !JSON.stringify(ev).includes('2.4'), 'the question is not stored in the trail');
  assert.ok(!JSON.stringify(out.body).includes(KEY));
});

test('the library not knowing the answer does not stop the online research', async () => {
  const s = setup({ answerable: false });
  const out = await s.ask({ question: MESSAGE, history: [], web: true });
  assert.equal(out.body.answerable, false);
  assert.equal(out.body.web.status, 'ok');
});

test('Gemini failing never breaks the library answer', async () => {
  const s = setup({ gemini: () => apiError(503, 'UNAVAILABLE') });
  const out = await s.ask({ question: MESSAGE, history: [], web: true });
  assert.equal(out.status, 200);
  assert.equal(out.body.answerable, true);
  assert.equal(out.body.web.status, 'unavailable');
  assert.ok(out.body.web.notes.length > 0);
});

test('"Wrong company?": only the online part is redone, with the typed company and the earlier library answer, and no library answer is written', async () => {
  const s = setup();
  const out = await s.ask({ question: MESSAGE, history: [], web: true, webOnly: true, company: 'Acme Breads (M) Sdn Bhd', internal: 'Collect invoices faster [1].' });
  assert.equal(out.body.kind, 'web');
  assert.equal(out.body.web.status, 'ok');
  assert.match(s.fetchImpl.calls[0].prompt, /Acme Breads \(M\) Sdn Bhd/);
  assert.match(s.fetchImpl.calls[1].prompt, /Collect invoices faster\./);
  assert.ok(!s.seen.some((p) => /^You prepare/.test(p)), 'the library pipeline did not run');
  assert.equal(s.inserted.ask_log.length, 0);
});

test('online research has its own hourly limit per person', async () => {
  const s = setup({ env: { ...HANDLER_ENV, WEB_ASK_PER_HOUR: '1' } });
  assert.equal((await s.ask({ question: MESSAGE, history: [], web: true })).body.web.status, 'ok');
  const calls = s.fetchImpl.calls.length;
  const second = await s.ask({ question: MESSAGE, history: [], web: true });
  assert.equal(second.status, 200);
  assert.equal(second.body.answerable, true, 'the library answer still comes');
  assert.equal(second.body.web.status, 'limited');
  assert.equal(s.fetchImpl.calls.length, calls, 'and nothing more is sent online');
});

test('only a real true turns online research on', async () => {
  const s = setup();
  for (const v of ['true', 1, 'yes', {}, [true]]) await s.ask({ question: MESSAGE, history: [], web: v });
  assert.equal(s.fetchImpl.calls.length, 0);
});

// POST /api/ask: the hosted Ask the Brain. Shared by the Express server (server/index.js) and the Vercel function (api/ask.js).
//
//   request   { question, history: [{ role: "user" | "ai", text }], taggedIds: [documentId] }       Authorization: Bearer <Supabase session>
//             optional online research (the "Search online" switch): web: true, and for "Wrong company?": webOnly: true, company: "<name>", internal: "<the library answer>"
//             "Find solutions in our library": causes: [{ text, from: "web" | "you" }], issue   (see server/ask/causes.js; nothing is searched online)
//   response  200 { kind, answerable, text, citations, evidence, closest, retrieved, unsupportedFigures, uncited, notes, logId, gapLogged, web? }
//             web = { status: ok | partial | unavailable | skipped | off | limited, company, issue, snapshot, solutions, sources, queries, notes, ... }  (see server/ask/web.js)
//             400 bad request | 401/403 not signed in / not allowed | 429 rate limited ({ kind, waitSec }) | 502/503/504 a service problem
//
// Who may ask: any signed-in person (guests cannot: every question costs AI tokens). Each person is limited to ASK_RATE_PER_MIN questions
// a minute (default 20). Every question is written to the ask_log table unless ASK_LOG=off.

import { authenticate } from '../auth.js';
import { dbConfigured, getClient } from '../db.js';
import { makeLlm, LlmError } from './llm.js';
import { modelById } from './models.js';
import { loadCatalog, resolveChoice, finder } from './catalog.js';
import { runAsk, AskError, formatHistory } from './pipeline.js';
import { withTrace, setTraceUser, observeRetrieval } from '../trace.js';
import { isMore, quickKind } from './quick.js';
import { runCauses, cleanCauses, cleanIssue } from './causes.js';
import { webEnabled, startOnline, finishOnline, plainProblem } from './web.js';
import { logEvent } from '../accounts.js';
import { makeServerDeps } from './serverDeps.js';
import { hit, waitFor, limitKey, clientIp } from '../rateLimit.js';

const json = (status, body, headers = {}) => ({ status, body, headers });
const TIMEOUT_MS = 55_000;
const MAX_HISTORY = 8;

const recent = new Map(); // user id -> timestamps of recent questions (per server instance)
function rateLimited(userId, now, perMinute) {
  const hits = (recent.get(userId) || []).filter((t) => now - t < 60_000);
  if (hits.length >= perMinute) { recent.set(userId, hits); return Math.max(1, Math.ceil((60_000 - (now - hits[0])) / 1000)); }
  hits.push(now);
  recent.set(userId, hits);
  if (recent.size > 2000) for (const [k, v] of recent) if (!v.some((t) => now - t < 60_000)) recent.delete(k);
  return 0;
}

/* Only what the screen needs: the trace stays on the server (in ask_log). */
export function clientResult(r, rec = {}, web = null) {
  return {
    ...(web ? { web } : {}),
    logId: rec.logId || null,
    gapLogged: !!rec.gapLogged,
    kind: r.kind, answerable: r.answerable, text: r.text,
    ...(r.marked ? { marked: r.marked } : {}), citations: r.citations, evidence: r.evidence, closest: r.closest, retrieved: r.retrieved,
    unsupportedFigures: r.unsupportedFigures, uncited: r.uncited, notes: r.notes,
    ...(r.model ? { model: r.model } : {}), // which AI wrote it: { id, label, fellBack }
    ...(r.steps && r.steps.length ? { steps: r.steps } : {}),
    ...(r.named && r.named.length ? { named: r.named } : {}),
    ...(r.followups && r.followups.length ? { followups: r.followups } : {}),
  };
}

const WEB_ONLY = { kind: 'web', answerable: true, text: '', citations: [], evidence: [], closest: null, retrieved: [], unsupportedFigures: [], uncited: false, notes: {}, trace: {} };
const withTimeout = (promise, ms) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new AskError('timeout', 'The answer took too long.')), ms))]);

/* Writes the ask log row and, for a question the library could not answer, the Gap list entry. The two are independent and both
   best-effort: a failure here is logged but never breaks the answer. -> { logId, gapLogged } */
async function recordAsk(sb, env, user, question, result, error, now, regenerate = false) {
  const out = { logId: null, gapLogged: false };
  if (result && result.kind === 'answer' && result.answerable === false) { // the content team's list (the Gap tab)
    try {
      const g = await sb.from('gap_log').insert({ id: `g${now()}`, question, at: now(), status: 'active', created_by: user.email });
      if (g.error) throw new Error(g.error.message);
      out.gapLogged = true;
    } catch (e) { console.error('could not write the gap list:', e.message); }
  }
  if (String(env.ASK_LOG || '').trim().toLowerCase() === 'off') return out;
  try {
    const row = {
      user_id: user.id, user_email: user.email, question,
      standalone: result && result.notes ? result.notes.standalone : null,
      intent: result && result.notes ? result.notes.intent : null,
      keywords: result && result.notes ? result.notes.keywords || [] : [],
      mode: result && result.notes ? result.notes.mode : null,
      answerable: result ? !!result.answerable : null,
      answer: result ? String(result.text || '').slice(0, 20000) : null,
      citations: result ? result.citations : null,
      retrieved: result ? result.retrieved : null,
      unsupported: result ? result.unsupportedFigures || [] : [],
      trace: result ? (regenerate && result.trace ? { ...result.trace, regenerate: true } : result.trace || null) : null, // a "Regenerate" is marked in the trace (no new column), so it can be told apart from a new question
      ms: result && result.trace && result.trace.ms ? result.trace.ms.total : null,
      error: error ? String(error).slice(0, 500) : null,
    };
    const ins = await sb.from('ask_log').insert(row).select('id').single();
    if (ins.error) throw new Error(ins.error.message);
    out.logId = ins.data.id;
  } catch (e) {
    console.error('could not write the ask log:', e.message);
  }
  return out;
}

/* req: { method, body, headers }  ->  { status, body, headers }.   `opts` exists so tests can replace the pieces. */
export function handleAsk(req, opts = {}) {
  const causes = req.body && Array.isArray(req.body.causes) && req.body.causes.length;
  return withTrace(causes ? 'library-solutions' : 'ask-the-brain', { env: opts.env || process.env }, () => answerAsk(req, opts));
}

async function answerAsk(req, opts) {
  const env = opts.env || process.env;
  const now = opts.now || Date.now;
  if (String(req.method || '').toUpperCase() !== 'POST') return json(405, { error: 'Method not allowed' }, { Allow: 'POST' });
  if (!dbConfigured(env)) return json(501, { error: 'Server-side search needs the shared database (Supabase) to be configured.' });

  const ip = req.ip ? limitKey(req.ip) : clientIp(req.headers);
  const blocked = waitFor('auth-fail', ip, 30, 60_000, now()); // already over the wrong-token limit: refused before Supabase is asked again
  if (blocked) return json(429, { error: 'Too many attempts. Please wait a moment.' }, { 'Retry-After': String(blocked) });
  const auth = await (opts.authenticate || authenticate)(req.headers || {}, env, now());
  if (!auth.ok) {
    hit('auth-fail', ip, 30, 60_000, now()); // a wrong or forged token, over and over
    return json(auth.status, { error: auth.error, ...(auth.code ? { code: auth.code } : {}) });
  }
  const user = auth.user;
  setTraceUser(user.id); // the account id only, never the email

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const question = typeof body.question === 'string' ? body.question.trim() : '';
  if (!question || question.length > 2000) return json(400, { error: 'Ask a question of up to 2000 characters.' });
  const history = (Array.isArray(body.history) ? body.history : []).slice(-MAX_HISTORY)
    .filter((m) => m && typeof m.text === 'string').map((m) => ({ role: m.role === 'user' ? 'user' : 'ai', text: m.text.slice(0, 1500) }));
  const taggedIds = (Array.isArray(body.taggedIds) ? body.taggedIds : []).filter((i) => typeof i === 'string' && i.length <= 100).slice(0, 5);

  const causes = cleanCauses(body.causes);
  const wantWeb = body.web === true && !causes.length && !quickKind(question); // a question about the library itself needs no online research
  const seenIds = isMore(question) && Array.isArray(body.seenIds) ? body.seenIds.filter((i) => typeof i === 'string' && i.length <= 100).slice(0, 40) : [];
  const webOnly = wantWeb && body.webOnly === true; // "Wrong company?": only the online part again, not the library answer
  const company = typeof body.company === 'string' ? body.company.slice(0, 120) : '';
  const lastCompany = typeof body.lastCompany === 'string' ? body.lastCompany.slice(0, 120) : ''; // researched earlier in this chat
  const internalText = typeof body.internal === 'string' ? body.internal.slice(0, 4000) : '';

  const perMinute = Number(env.ASK_RATE_PER_MIN) > 0 ? Number(env.ASK_RATE_PER_MIN) : 20;
  const wait = rateLimited(user.id || user.email, now(), perMinute);
  if (wait) return json(429, { error: `You are asking very quickly. Please wait ${wait}s.`, kind: 'user_rate', waitSec: wait }, { 'Retry-After': String(wait) });

  const sb = opts.sb || getClient(env);
  // the model is chosen ONCE per message, here: a change an admin saves while this answer is being written only reaches the next message
  // (the list of models and the person's wish are read here too: the model wanted comes with the message, and is used only if it is in the list, switched on and set up)
  let cat = null;
  if (!opts.llm) { try { cat = await (opts.loadCatalog || loadCatalog)(sb); } catch (e) { console.error('model list unreadable, using the built-in list:', e && e.message); } }
  const choice = cat ? resolveChoice(cat, typeof body.model === 'string' ? body.model : null, env) : undefined; // undefined -> the built-in default
  const llm = opts.llm || makeLlm({ env, choice, ...(cat ? { catalog: cat.models } : {}), ...(opts.llmOptions || {}) });
  const findModel = finder(cat ? cat.models : []);
  const deps = { ...(opts.makeDeps || makeServerDeps)(sb, env, llm), onStep: opts.onStep, onDraft: opts.onDraft, onRetrieval: (s) => observeRetrieval(s) };

  // Online research (only when the person switched it on): it starts now and runs while the library answer is written.
  let web = null;      // what the screen is told when it did not run (off, over the limit)
  let online = null;   // the running research
  if (wantWeb && !(opts.webEnabled || webEnabled)(env)) web = { status: 'off', notes: ['Online research is not switched on for this server.'] };
  else if (wantWeb) {
    const perHour = Number(env.WEB_ASK_PER_HOUR) > 0 ? Number(env.WEB_ASK_PER_HOUR) : 20;
    const waitW = hit('ask-web', user.id || user.email, perHour, 3_600_000, now());
    if (waitW) web = { status: 'limited', notes: [`You have used your online research for this hour. Try again in about ${Math.max(1, Math.ceil(waitW / 60))} min.`] };
    else online = startOnline({ question, history: formatHistory(history), company, lastCompany, env, llm, fetchImpl: opts.fetchImpl, sleep: opts.sleep, now });
  }
  if (online) online.catch(() => {}); // it never rejects; this only guarantees nothing is left unhandled if the answer below fails

  try {
    const answering = () => (causes.length ? runCauses({ issue: cleanIssue(body.issue), causes }, { ...deps, now }) : runAsk({ question, history, taggedIds, ...(seenIds.length ? { seenIds } : {}) }, { ...deps, now }));
    const result = webOnly ? { ...WEB_ONLY } : await withTimeout(answering(), TIMEOUT_MS);
    if (online) {
      const waited = now();
      opts.onStep?.({ id: 'online', state: 'start' });
      try { web = await finishOnline(await online, { internalText: webOnly ? internalText : result.text }); }
      catch (e) { console.error('online research failed:', e && e.message); web = { status: 'unavailable', notes: [plainProblem('unexpected')] }; }
      // who researched what is on the Activity trail (what was sent is the company, the issue, the country and the industry: never the question)
      const f = web.company || {};
      const onlineStep = { id: 'online', ms: web.ms || now() - waited, info: { company: f.asked || '', sources: (web.sources || []).length, status: web.status } };
      if (result.kind !== 'web') result.steps = [...(result.steps || []), onlineStep];
      opts.onStep?.({ ...onlineStep, state: 'done' });
      await logEvent(sb, user.email, 'web_search', f.asked || null, { issue: web.issue || null, status: web.status, sources: (web.sources || []).length, model: web.model || null, ms: web.ms || null });
    }
    // which model wrote this answer (and whether the fallback had to): on the trace for the ask log, and a short form for the details panel
    const modelInfo = typeof llm.info === 'function' ? llm.info() : null;
    if (modelInfo && modelInfo.used.length && result.kind !== 'web') {
      const last = findModel(modelInfo.used[modelInfo.used.length - 1]) || modelById(modelInfo.used[modelInfo.used.length - 1]);
      if (result.trace) result.trace = { ...result.trace, model: modelInfo };
      if (last && (result.kind === 'answer' || result.kind === 'library')) result.model = { id: last.id, label: last.label, fellBack: modelInfo.fellBack };
    }
    if (web && web.status && result.trace) result.trace = { ...result.trace, web: { status: web.status, company: web.company && web.company.asked, sources: (web.sources || []).length, model: web.model } };
    const rec = result.kind === 'greeting' || webOnly ? {} : await recordAsk(sb, env, user, question, result, null, now, body.regenerate === true); // a "hello" is not worth a row
    return json(200, clientResult(result, rec, web));
  } catch (e) {
    const kind = e instanceof LlmError || e instanceof AskError ? e.kind : 'internal';
    await recordAsk(sb, env, user, question, null, `${kind}: ${e.message}`, now);
    if (e instanceof LlmError && (e.kind === 'minute' || e.kind === 'daily')) return json(429, { error: e.message, kind: e.kind, waitSec: e.waitSec }, { 'Retry-After': String(e.waitSec) });
    if (e instanceof AskError && e.kind === 'bad_request') return json(400, { error: e.message });
    if (e instanceof AskError && e.kind === 'timeout') return json(504, { error: 'The answer took too long. Please try again.', kind: 'timeout' });
    console.error(`ask failed (${kind}):`, e.message);
    return json(502, { error: 'Something went wrong while answering. Please try again.', kind });
  }
}

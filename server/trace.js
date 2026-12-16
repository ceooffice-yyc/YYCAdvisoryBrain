// AI usage monitoring with Langfuse (https://langfuse.com): which step called which model, how many tokens, how long, and whether it failed.
// Server only. OFF unless both LANGFUSE_PUBLIC_KEY and LANGFUSE_SECRET_KEY are set.
//
//   LANGFUSE_PUBLIC_KEY, LANGFUSE_SECRET_KEY   from the Langfuse project settings
//   LANGFUSE_BASE_URL                          default https://cloud.langfuse.com (EU); US: https://us.cloud.langfuse.com; or your own server (LANGFUSE_HOST works too)
//   LANGFUSE_CAPTURE_CONTENT=on                ALSO send the prompts and replies. Off by default: they hold questions, client names and documents.
//
// One request (a question, an extraction call, a library save) is one trace; each AI call inside it is one line of that trace.
// Sent with OpenTelemetry's JSON format over plain fetch, so there is nothing to install. Monitoring never breaks or delays an answer
// by more than SEND_TIMEOUT_MS, and never throws.

import { AsyncLocalStorage } from 'node:async_hooks';
import { randomBytes } from 'node:crypto';

const SEND_TIMEOUT_MS = 2000;
const MAX_CONTENT = 20_000;
const current = new AsyncLocalStorage();

export const tracingEnabled = (env = process.env) => !!(String(env.LANGFUSE_PUBLIC_KEY || '').trim() && String(env.LANGFUSE_SECRET_KEY || '').trim());
const captureContent = (env) => String(env.LANGFUSE_CAPTURE_CONTENT || '').trim().toLowerCase() === 'on';

const attr = (key, value) => ({ key, value: typeof value === 'boolean' ? { boolValue: value } : { stringValue: String(value) } });
const nanos = (ms) => `${Math.round(ms)}000000`;
const hex = (bytes) => randomBytes(bytes).toString('hex');

/* who this request is for, once sign-in has been checked */
export function setTraceUser(id) {
  const trace = current.getStore();
  if (trace && id) trace.userId = id;
}

/* Note what the search did (numbers and material IDs only, see server/ask/retrievalStats.js). One per trace, shown as a "retrieval" step with its scores. */
export function observeRetrieval(summary, { start = Date.now(), end = Date.now() } = {}) {
  const trace = current.getStore();
  if (trace && summary) trace.retrieval = { ...summary, start, end };
}

/* Note one AI call. Does nothing outside withTrace() or when monitoring is off.
   { type: 'generation' | 'embedding', name, model, start, usage: { input, output, total }, error, metadata: {}, input, output } */
export function observe(o) {
  const trace = current.getStore();
  if (!trace) return;
  trace.calls.push({ ...o, end: Date.now() });
}

function toSpan(trace, call, rootId) {
  const attributes = [attr('langfuse.trace.name', trace.name), attr('langfuse.observation.type', call.type || 'span')];
  if (trace.userId) attributes.push(attr('langfuse.user.id', trace.userId));
  if (call.model) attributes.push(attr('langfuse.observation.model.name', call.model));
  const usage = Object.fromEntries(Object.entries(call.usage || {}).filter(([, v]) => Number.isFinite(v)));
  if (Object.keys(usage).length) attributes.push(attr('langfuse.observation.usage_details', JSON.stringify(usage)));
  if (call.error) attributes.push(attr('langfuse.observation.level', 'ERROR'), attr('langfuse.observation.status_message', call.error));
  for (const [k, v] of Object.entries(call.metadata || {})) if (v !== undefined && v !== null && v !== '') attributes.push(attr(`langfuse.observation.metadata.${k}`, v));
  if (captureContent(trace.env)) {
    if (call.input) attributes.push(attr('langfuse.observation.input', String(call.input).slice(0, MAX_CONTENT)));
    if (call.output) attributes.push(attr('langfuse.observation.output', String(call.output).slice(0, MAX_CONTENT)));
  }
  return {
    traceId: trace.id, spanId: hex(8), ...(rootId ? { parentSpanId: rootId } : {}), name: call.name, kind: 1,
    startTimeUnixNano: nanos(call.start), endTimeUnixNano: nanos(call.end), attributes, status: call.error ? { code: 2 } : {},
  };
}

async function sendScores(trace, base, auth, fetchImpl) {
  const scores = Object.entries((trace.retrieval && trace.retrieval.scores) || {}).filter(([, v]) => Number.isFinite(v));
  await Promise.allSettled(scores.map(async ([name, value]) => {
    const res = await fetchImpl(`${base}/api/public/scores`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Basic ${auth}` },
      body: JSON.stringify({ traceId: trace.id, name, value, dataType: 'NUMERIC' }),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    if (!res.ok) console.error(`Langfuse did not accept the score ${name} (HTTP ${res.status})`);
  }));
}

async function send(trace, fetchImpl) {
  const { env } = trace;
  const base = String(env.LANGFUSE_BASE_URL || env.LANGFUSE_HOST || 'https://cloud.langfuse.com').trim().replace(/\/+$/, '');
  const rootId = hex(8);
  const root = { ...toSpan(trace, { type: 'span', name: trace.name, start: trace.start, end: Date.now() }, null), spanId: rootId };
  const search = trace.retrieval ? [toSpan(trace, { type: 'retriever', name: 'retrieval', start: trace.retrieval.start, end: trace.retrieval.end, metadata: trace.retrieval.metadata }, rootId)] : [];
  const body = { resourceSpans: [{ resource: { attributes: [attr('service.name', 'yyc-advisory-brain')] }, scopeSpans: [{ scope: { name: 'yyc' }, spans: [root, ...trace.calls.map((c) => toSpan(trace, c, rootId)), ...search] }] }] };
  const auth = Buffer.from(`${String(env.LANGFUSE_PUBLIC_KEY).trim()}:${String(env.LANGFUSE_SECRET_KEY).trim()}`).toString('base64');
  const res = await fetchImpl(`${base}/api/public/otel/v1/traces`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Basic ${auth}`, 'x-langfuse-ingestion-version': '4' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
  });
  if (!res.ok) console.error(`Langfuse did not accept the trace (HTTP ${res.status})`);
  await sendScores(trace, base, auth, fetchImpl);
}

/* Run `work` as one trace. It is sent before returning (a serverless function may be frozen right after its reply), and only if an AI was called. */
export async function withTrace(name, { env = process.env, userId = null, fetchImpl = fetch } = {}, work) {
  if (!tracingEnabled(env) || current.getStore()) return work();
  const trace = { id: hex(16), name, userId, env, start: Date.now(), calls: [] };
  try {
    return await current.run(trace, work);
  } finally {
    if (trace.calls.length) await send(trace, fetchImpl).catch((e) => console.error('Langfuse could not be reached:', e.message));
  }
}

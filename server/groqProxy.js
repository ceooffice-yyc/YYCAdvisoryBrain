// Shared by the local Express server (server/index.js) and the Vercel function (api/groq/chat.js).
//
// Several Groq keys can be configured; they are tried in order. When a key hits a rate limit (per-minute or
// per-day) it is benched until it recovers and the same request is retried on the next key, so the browser
// never sees the 429 unless EVERY key is limited. Keys never leave the server and are never logged.
//
// Keys are read from (any mix, duplicates ignored):
//   GROQ_API_KEY, GROQ_API_KEY_2 ... GROQ_API_KEY_9      one key per variable
//   GROQ_API_KEYS                                        comma / space / newline separated list

import { observe } from './trace.js';

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

/* what an AI call was for, told from the first words of its prompt (used by the usage monitor) */
const STEPS = [
  ['You prepare a question', 'question-analysis'],
  ['You are the closed-book Q&A engine', 'write-answer'],
  ['You are the closed-book engine', 'library-solutions'],
  ['You read one message from a YYC advisor', 'find-company-to-research'],
  ['You are the ingestion engine', 'extract-document'],
  ['You classify business strategies', 'classify-strategies'],
  ['Generate exactly 3 short example questions', 'example-questions'],
  ['Review this proposed knowledge-base lever category', 'review-category'],
];
export const stepOf = (prompt) => (STEPS.find(([start]) => String(prompt || '').startsWith(start)) || [null, 'other-ai-call'])[1];

const read = (text) => { try { return JSON.parse(text); } catch { return null; } };
function noteCall(body, out, start) {
  const sent = typeof body === 'string' ? read(body) : body;
  const messages = (sent && sent.messages) || [];
  const prompt = (messages[messages.length - 1] || {}).content || '';
  const got = out.status === 200 ? read(out.text) : null;
  const usage = (got && got.usage) || {};
  observe({
    type: 'generation', name: stepOf(prompt), model: sent && sent.model, start,
    usage: { input: usage.prompt_tokens, output: usage.completion_tokens, total: usage.total_tokens },
    error: out.status === 200 ? null : `Groq HTTP ${out.status}`,
    metadata: { max_tokens: sent && sent.max_tokens, reasoning: sent && sent.reasoning_effort, cut_off: got && got.choices && got.choices[0] && got.choices[0].finish_reason === 'length' ? true : undefined },
    input: prompt, output: got && got.choices && got.choices[0] && got.choices[0].message && got.choices[0].message.content,
  });
}

export function loadGroqKeys(env = process.env) {
  const keys = [];
  const add = (v) => { const k = String(v || '').trim().replace(/^["']|["']$/g, ''); if (k && !keys.includes(k)) keys.push(k); };
  add(env.GROQ_API_KEY);
  for (let i = 2; i <= 9; i++) add(env[`GROQ_API_KEY_${i}`]);
  String(env.GROQ_API_KEYS || '').split(/[\s,;]+/).forEach(add);
  return keys;
}

// "Please try again in 7m12.5s" / "in 850ms" / "in 2h3m1s" → milliseconds (0 when absent)
function waitFromMessage(text) {
  const m = /try again in\s+((?:\d+(?:\.\d+)?\s*(?:h|ms|m|s)\s*)+)/i.exec(text || '');
  if (!m) return 0;
  let ms = 0;
  for (const [, n, u] of m[1].matchAll(/(\d+(?:\.\d+)?)\s*(ms|h|m|s)/gi)) ms += parseFloat(n) * ({ ms: 1, s: 1000, m: 60000, h: 3600000 }[u.toLowerCase()]);
  return ms;
}

// per-process memory of benched keys: key index -> time (ms) when it may be used again
const benchedUntil = new Map();

/* Forwards one chat-completion body to Groq. Resolves to { status, text, retryAfter } exactly like a single upstream call;
   `fetchImpl` / `keys` / `now` exist so the failover can be tested without the network. */
export async function forwardToGroq(body, options) {
  const start = Date.now();
  const out = await sendToGroq(body, options);
  noteCall(body, out, start);
  return out;
}

/* A streamed reply (server-sent events) is read to the end, telling `onContent` the text so far, and handed on in the same shape as an
   ordinary reply, so nothing else needs to know how it arrived. */
async function readStream(body, onContent) {
  const decoder = new TextDecoder();
  let pending = '';
  let content = '';
  let finish = null;
  let usage;
  const take = (line) => {
    const data = line.startsWith('data:') ? line.slice(5).trim() : '';
    if (!data || data === '[DONE]') return;
    const event = read(data);
    if (!event) return;
    if (event.error) throw new Error(event.error.message || 'the stream reported an error');
    const choice = (event.choices && event.choices[0]) || {};
    if (choice.delta && choice.delta.content) { content += choice.delta.content; onContent(content); }
    if (choice.finish_reason) finish = choice.finish_reason;
    usage = event.usage || (event.x_groq && event.x_groq.usage) || usage;
  };
  for await (const chunk of body) {
    const lines = (pending + decoder.decode(chunk, { stream: true })).split('\n');
    pending = lines.pop();
    lines.forEach(take);
  }
  take(pending);
  if (!finish) throw new Error('the stream stopped early');
  return JSON.stringify({ choices: [{ message: { content }, finish_reason: finish }], usage });
}

async function sendToGroq(body, { keys = loadGroqKeys(), fetchImpl = fetch, now = Date.now, log = console.log, onContent } = {}) {
  if (!keys.length) return { status: 500, text: JSON.stringify({ error: 'No GROQ_API_KEY is configured on the server.' }), retryAfter: null };
  const payload = typeof body === 'string' ? body : JSON.stringify(body);
  const t = now();
  // keys that are not benched, in order (key 1 is always preferred as soon as it has recovered); benched ones go last, soonest-recovering first
  const order = keys.map((_, i) => i).sort((a, b) => {
    const ba = (benchedUntil.get(a) || 0) > t, bb = (benchedUntil.get(b) || 0) > t;
    if (ba !== bb) return ba ? 1 : -1;
    return ba ? benchedUntil.get(a) - benchedUntil.get(b) : a - b;
  });
  let limited = null; // the limited response that will recover soonest, returned if every key is limited
  for (const i of order) {
    let up;
    try {
      up = await fetchImpl(GROQ_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${keys[i]}` }, body: payload });
    } catch (err) {
      log(`Groq key #${i + 1}: network error (${err.message}); trying the next key`);
      continue;
    }
    let text;
    if (up.status === 200 && onContent && up.body) {
      try { text = await readStream(up.body, onContent); }
      catch (err) { log(`Groq stream failed (${err.message})`); return { status: 502, text: JSON.stringify({ error: 'The AI reply was cut off' }), retryAfter: null }; }
    } else text = await up.text();
    const header = up.headers.get('retry-after');
    if (up.status === 429) {
      const wait = Math.max(header ? parseFloat(header) * 1000 : 0, waitFromMessage(text)) || 60000;
      benchedUntil.set(i, now() + wait);
      log(`Groq key #${i + 1} is rate-limited (back in ~${Math.ceil(wait / 1000)}s)${i < keys.length - 1 ? '; trying the next key' : ''}`);
      if (!limited || wait < limited.wait) limited = { status: 429, text, retryAfter: header, wait };
      continue;
    }
    if (up.status === 401 || up.status === 403) { // a revoked / mistyped key: set it aside for a while and use another
      benchedUntil.set(i, now() + 10 * 60000);
      log(`Groq key #${i + 1} was rejected (HTTP ${up.status})${i < keys.length - 1 ? '; trying the next key' : ''}`);
      if (!limited) limited = { status: up.status, text, retryAfter: null, wait: 10 * 60000 };
      continue;
    }
    return { status: up.status, text, retryAfter: header };
  }
  return limited
    ? { status: limited.status, text: limited.text, retryAfter: limited.retryAfter }
    : { status: 502, text: JSON.stringify({ error: 'Upstream request to Groq failed' }), retryAfter: null };
}

export const _test = { benchedUntil, waitFromMessage };

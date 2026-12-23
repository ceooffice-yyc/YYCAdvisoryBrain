// Gemini as the answer model of Ask the Brain (one of the models an admin can choose; see server/ask/models.js). Server only: the key never leaves the server.
//
// It speaks the same way as the Groq client in llm.js: give it a prompt, get back the parsed JSON object, optionally told of the text as it is written.
// Differences it hides: Gemini's request shape, its own rate-limit and error answers (turned into the same LlmError kinds), and its server-sent-event stream.

import { observe } from '../trace.js';
import { LlmError } from './llmError.js';
import { stepOf } from '../groqProxy.js';

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const TIMEOUT_MS = 50_000;

const readJson = (text) => { try { return JSON.parse(text); } catch { return null; } };

/* an error answer -> the LlmError the rest of the pipeline already understands */
export function geminiProblem(status, data, raw) {
  const err = (data && data.error) || {};
  const message = String(err.message || raw || '').slice(0, 300);
  if (status === 429 || err.status === 'RESOURCE_EXHAUSTED') {
    const daily = /per day|daily|plan and billing|limit: 0/i.test(message);
    const m = /retry in ([\d.]+)s/i.exec(message);
    return new LlmError(daily ? 'daily' : 'minute', 'The AI service is rate-limited.', Math.ceil(m ? parseFloat(m[1]) : 30));
  }
  if (status === 401 || status === 403 || (status === 400 && /api key|API_KEY_INVALID/i.test(message + JSON.stringify((data && data.error && data.error.details) || '')))) return new LlmError('config', 'The Gemini key was rejected.');
  return new LlmError('http', `AI service error (HTTP ${status}).`);
}

const textOf = (data) => ((((data || {}).candidates || [])[0] || {}).content || { parts: [] }).parts.map((p) => (p && typeof p.text === 'string' && !p.thought ? p.text : '')).join('');

/* One call. Resolves to { text, usage, finish }. Throws LlmError. */
export async function geminiCall({ model, key, system, prompt, maxTokens, onContent, fetchImpl = fetch }) {
  if (!key) throw new LlmError('config', 'Gemini is not set up on this server.');
  const start = Date.now();
  const stream = typeof onContent === 'function';
  const url = `${BASE}/${encodeURIComponent(model)}:${stream ? 'streamGenerateContent?alt=sse' : 'generateContent'}`;
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.1, maxOutputTokens: maxTokens, responseMimeType: 'application/json' },
  };
  let res;
  try {
    res = await fetchImpl(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT_MS) }); // the key goes in a header, never in the address
  } catch (e) {
    const timedOut = e && (e.name === 'TimeoutError' || e.name === 'AbortError');
    note({ model, start, prompt, error: timedOut ? 'Gemini: timeout' : 'Gemini: network' });
    throw new LlmError('http', timedOut ? 'The AI service did not answer in time.' : 'The AI service could not be reached.');
  }
  if (!res.ok) {
    const raw = await res.text().catch(() => '');
    note({ model, start, prompt, error: `Gemini HTTP ${res.status}` });
    throw geminiProblem(res.status, readJson(raw), raw);
  }
  let text = '';
  let usage = null;
  let finish = null;
  if (stream && res.body) {
    const decoder = new TextDecoder();
    let pending = '';
    const take = (line) => {
      const data = line.startsWith('data:') ? line.slice(5).trim() : '';
      if (!data || data === '[DONE]') return;
      const event = readJson(data);
      if (!event) return;
      if (event.error) throw geminiProblem(Number(event.error.code) || 500, event, '');
      const piece = textOf(event);
      if (piece) { text += piece; onContent(text); }
      const cand = (event.candidates || [])[0];
      if (cand && cand.finishReason) finish = cand.finishReason;
      if (event.usageMetadata) usage = event.usageMetadata;
    };
    try {
      for await (const chunk of res.body) {
        const lines = (pending + decoder.decode(chunk, { stream: true })).split('\n');
        pending = lines.pop();
        lines.forEach(take);
      }
      take(pending);
    } catch (e) {
      note({ model, start, prompt, error: 'Gemini: stream failed' });
      throw e instanceof LlmError ? e : new LlmError('http', 'The AI reply was cut off.');
    }
  } else {
    const data = readJson(await res.text().catch(() => ''));
    text = textOf(data);
    usage = data && data.usageMetadata;
    finish = data && data.candidates && data.candidates[0] && data.candidates[0].finishReason;
  }
  note({ model, start, prompt, usage, output: text, finish });
  return { text, usage, finish };
}

/* what the usage monitor (Langfuse) is told: the same fields the Groq calls report */
function note({ model, start, prompt, usage, output, error, finish }) {
  const u = usage || {};
  observe({
    type: 'generation', name: stepOf(prompt), model, start, error: error || null,
    usage: usage ? { input: u.promptTokenCount, output: (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0), total: u.totalTokenCount } : {},
    metadata: { cut_off: finish === 'MAX_TOKENS' ? true : undefined }, input: prompt, output,
  });
}

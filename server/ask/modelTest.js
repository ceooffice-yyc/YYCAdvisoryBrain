// The "Test" of a model (Ask the Brain, admin): one real, small call that checks the three things the pipeline depends on: the service answers, its reply is valid JSON,
// and it tags a statement with its source the way the answer prompt asks. Saving a model runs this again, so a model that fails it can never be saved.

import { makeLlm } from './llm.js';
import { LlmError } from './llmError.js';

const PROMPT = `Model test. Answer using ONLY the numbered source, and tag the sentence with the source it came from.
Return ONLY JSON: {"answer": "<one sentence ending with the source tag, for example [C1]>"}

SOURCES:
[C1] In 2025 the company raised its prices by 8 percent and its margin rose by 3 points.

QUESTION: How much did the company raise its prices?`;

/* what an admin is told: plain words, never a key or a raw upstream message */
export function plainReason(e) {
  if (e instanceof LlmError) {
    if (e.kind === 'minute' || e.kind === 'daily') return 'its rate limit is reached right now';
    if (e.kind === 'config') return 'its key is missing or was refused';
    if (e.kind === 'json_output') return 'its reply could not be read as JSON';
    return e.message.replace(/\.$/, '');
  }
  return 'it could not be reached';
}

/* what: a built-in model id, or { provider, model } for a model that is not saved yet (the admin's "Add a model" form).  -> { ok, ms, error? } */
export async function testModel(env, what, { make = makeLlm, now = Date.now } = {}) {
  const t0 = now();
  try {
    const cand = what && typeof what === 'object' ? { id: '__test', provider: what.provider, model: what.model, label: what.model } : null;
    const llm = make({ env, choice: { primary: cand ? cand.id : what, fallback: null }, ...(cand ? { catalog: [cand] } : {}) }); // no fallback: the test must show THIS model, not the one that covers for it
    const out = await llm.json(PROMPT, { maxTokens: 300, retries: 0, expectedOutput: 60, waitOnLimit: false });
    const answer = out && typeof out.answer === 'string' ? out.answer : '';
    if (!answer) return { ok: false, ms: now() - t0, error: 'it did not return the JSON that was asked for' };
    if (!/\[C1\]/.test(answer)) return { ok: false, ms: now() - t0, error: 'it did not tag the sentence with its source' };
    if (!/\b8\b/.test(answer)) return { ok: false, ms: now() - t0, error: 'its answer did not match the source' };
    return { ok: true, ms: now() - t0 };
  } catch (e) {
    return { ok: false, ms: now() - t0, error: plainReason(e) };
  }
}

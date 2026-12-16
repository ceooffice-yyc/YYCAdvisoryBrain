// The search step reported to the usage monitor: numbers and material IDs only. No network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { retrievalSummary } from '../server/ask/retrievalStats.js';
import { withTrace, observe, observeRetrieval } from '../server/trace.js';
import { runAsk } from '../server/ask/pipeline.js';
import { makeLocalRetriever } from '../server/ask/localRetrieval.js';
import { docs, index, records } from './fixtures/library.mjs';

const ENV = { LANGFUSE_PUBLIC_KEY: 'pk-test', LANGFUSE_SECRET_KEY: 'sk-test', LANGFUSE_BASE_URL: 'https://lf.example' };
const collect = () => { const sent = []; return { sent, fetchImpl: async (url, init) => { sent.push({ url, body: JSON.parse(init.body), raw: init.body }); return { ok: true, status: 200 }; } }; };
const attrs = (span) => Object.fromEntries(span.attributes.map((a) => [a.key, a.value.stringValue ?? a.value.boolValue]));

test('the summary holds scores, counts and material IDs, best first', () => {
  const s = retrievalSummary({
    chunks: [{ doc_id: 'd2', score: 0.5 }, { doc_id: 'd1', score: 0.82 }, { doc_id: 'd1', score: 0.7 }],
    records: [{ doc_id: 'd3', _score: 3.1 }], mode: 'hybrid', used: { passages: 2, records: 1 }, ms: 41.6,
  });
  assert.equal(s.metadata.passage_scores, '0.82, 0.7, 0.5');
  assert.equal(s.metadata.record_scores, '3.1');
  assert.equal(s.metadata.material_ids, 'd1, d2, d3');
  assert.equal(s.metadata.score_gap, 0.12);
  assert.equal(s.metadata.search_ms, 42);
  assert.deepEqual(s.scores, { retrieval_top_score: 0.82, retrieval_score_gap: 0.12, retrieval_results_used: 3, retrieval_nothing_found: 0 });
});

test('nothing found is reported as such, and no score is made up', () => {
  const s = retrievalSummary({ chunks: [], records: [], mode: 'keyword' });
  assert.equal(s.metadata.nothing_found, true);
  assert.deepEqual(s.scores, { retrieval_results_used: 0, retrieval_nothing_found: 1 });
});

test('the search step and its scores are sent with the trace, and never any question text', async () => {
  const lf = collect();
  await withTrace('ask-the-brain', { env: ENV, userId: 'u1', fetchImpl: lf.fetchImpl }, async () => {
    observe({ type: 'generation', name: 'write-answer', model: 'm', start: Date.now(), usage: { input: 1, output: 1, total: 2 }, input: 'SECRET question about Zentora' });
    observeRetrieval(retrievalSummary({ chunks: [{ doc_id: 'd1', score: 0.9 }, { doc_id: 'd2', score: 0.6 }], mode: 'hybrid', used: { passages: 2, records: 0 }, ms: 10 }));
  });
  const [otel, ...scores] = lf.sent;
  assert.match(otel.url, /\/api\/public\/otel\/v1\/traces$/);
  const spans = otel.body.resourceSpans[0].scopeSpans[0].spans;
  const search = spans.find((s) => s.name === 'retrieval');
  assert.equal(attrs(search)['langfuse.observation.type'], 'retriever');
  assert.equal(attrs(search)['langfuse.observation.metadata.material_ids'], 'd1, d2');
  assert.equal(search.parentSpanId, spans[0].spanId);
  assert.deepEqual(scores.map((x) => x.body.name).sort(), ['retrieval_results_used', 'retrieval_nothing_found', 'retrieval_score_gap', 'retrieval_top_score'].sort());
  assert.ok(scores.every((x) => /\/api\/public\/scores$/.test(x.url) && x.body.traceId === search.traceId && x.body.dataType === 'NUMERIC'));
  assert.doesNotMatch(lf.sent.map((x) => x.raw).join(''), /SECRET|Zentora/);
});

test('a score that Langfuse refuses, or a Langfuse that is down, never breaks the answer', async () => {
  const down = async () => { throw new Error('offline'); };
  const out = await withTrace('x', { env: ENV, fetchImpl: down }, async () => { observe({ name: 'a', start: Date.now() }); observeRetrieval(retrievalSummary({ chunks: [{ doc_id: 'd', score: 1 }] })); return 'done'; });
  assert.equal(out, 'done');
  const refuse = async () => ({ ok: false, status: 401 });
  assert.equal(await withTrace('x', { env: ENV, fetchImpl: refuse }, async () => { observe({ name: 'a', start: Date.now() }); observeRetrieval(retrievalSummary({})); return 'ok'; }), 'ok');
});

test('without keys, or outside a trace, nothing happens', async () => {
  observeRetrieval(retrievalSummary({})); // outside a trace: no error
  const lf = collect();
  await withTrace('x', { env: {}, fetchImpl: lf.fetchImpl }, async () => { observe({ name: 'a', start: Date.now() }); observeRetrieval(retrievalSummary({})); });
  assert.equal(lf.sent.length, 0);
});

test('ask: the pipeline reports the search once, with real counts; a refused question reports nothing found', async () => {
  const llm = { async json(prompt) { return prompt.startsWith('You prepare a question') ? { intent: 'question', count: 5, standalone: 'delivery fee at Acme Bakery', keywords: ['delivery'] } : { answerable: true, answer: 'They added a fee [C1].', followups: [] }; } };
  const seen = [];
  const retriever = makeLocalRetriever(async () => docs);
  await runAsk({ question: 'delivery fee at Acme Bakery' }, { llm, retrieve: retriever.retrieve, records: async () => records, docIndex: async () => index, onRetrieval: (s) => seen.push(s) });
  assert.equal(seen.length, 1);
  assert.ok(seen[0].metadata.passages_found > 0 && seen[0].metadata.material_ids);
  const none = [];
  await runAsk({ question: 'qqqqzzzz xxyyww' }, { llm, retrieve: async () => ({ chunks: [], docs: [], mode: 'keyword' }), records: async () => [], docIndex: async () => index, onRetrieval: (s) => none.push(s) }).catch(() => {});
  assert.equal(none.length, 1);
  assert.equal(none[0].metadata.nothing_found, true);
});

test('a tagged material is counted but never makes the search look better than it was', () => {
  const s = retrievalSummary({
    chunks: [{ doc_id: 'd1', score: 0.0328, pinned: true }, { doc_id: 'd1', score: 0.0328, pinned: true }, { doc_id: 'd2', score: 0.0328, pinned: true }, { doc_id: 'd3', score: 0.0318 }, { doc_id: 'd4', score: 0.0301 }],
    mode: 'hybrid', used: { passages: 5, records: 0 },
  });
  assert.equal(s.metadata.tagged_materials, 2);
  assert.equal(s.metadata.passages_found, 5); // everything that went to the prompt is still counted
  assert.equal(s.metadata.passage_scores, '0.0318, 0.0301'); // but only what the search found is scored
  assert.equal(s.metadata.score_gap, 0.0017);
  assert.equal(s.scores.retrieval_top_score, 0.0318);
  assert.equal(s.metadata.material_ids, 'd1, d2, d3, d4'); // IDs only, as before
});

test('when only tagged material came back, no score is made up and it is not "nothing found"', () => {
  const s = retrievalSummary({ chunks: [{ doc_id: 'd1', score: 0.0328, pinned: true }], mode: 'hybrid', used: { passages: 1, records: 0 } });
  assert.equal(s.metadata.nothing_found, false);
  assert.equal(s.metadata.passage_scores, '');
  assert.equal(s.metadata.score_gap, null);
  assert.equal('retrieval_top_score' in s.scores, false);
  assert.equal('retrieval_score_gap' in s.scores, false);
  assert.equal(s.scores.retrieval_results_used, 1);
});

test('an untagged question has no tagged materials, and the scores are as before', () => {
  const s = retrievalSummary({ chunks: [{ doc_id: 'd1', score: 0.9 }, { doc_id: 'd2', score: 0.8 }] });
  assert.equal(s.metadata.tagged_materials, 0);
  assert.equal(s.metadata.passage_scores, '0.9, 0.8');
  assert.equal(s.scores.retrieval_top_score, 0.9);
});

test('the search marks the passages it put first because of an @ tag, and only those', async () => {
  const retriever = makeLocalRetriever(async () => docs);
  const tagId = 'd-gamma'; // the question below is about the other two
  const out = await retriever.retrieve({ question: 'premium cooler brand and store demonstrations for snacks', keywords: ['cooler', 'snack'], taggedIds: [tagId] });
  const pinned = out.chunks.filter((c) => c.pinned);
  assert.ok(pinned.length > 0 && pinned.every((c) => c.doc_id === tagId));
  assert.ok(out.chunks.some((c) => !c.pinned), 'the ordinary search results are not marked');
  const plain = await retriever.retrieve({ question: 'premium cooler brand and store demonstrations for snacks', keywords: ['cooler', 'snack'], taggedIds: [] });
  assert.ok(plain.chunks.every((c) => !c.pinned));
});

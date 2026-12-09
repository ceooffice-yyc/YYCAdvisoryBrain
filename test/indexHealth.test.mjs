// The search-index health check: which materials Ask the Brain can find by meaning, and the repair that fixes the rest.
import test from 'node:test';
import assert from 'node:assert/strict';
import { indexHealth, indexStatus, repairIndex, reindexDoc } from '../server/indexing.js';
import { CHUNK_VERSION } from '../server/chunking.js';
import { EMBEDDING_MODEL } from '../server/embeddings.js';

const docs = [{ id: 'a', title: 'Alpha' }, { id: 'b', title: 'Beta' }, { id: 'c', title: 'Gamma' }, { id: 'd', title: 'Delta' }, { id: 'e', title: 'Echo' }];
const chunk = (doc_id, embedding_model) => ({ doc_id, embedding_model });
const rows = [
  chunk('a', EMBEDDING_MODEL), chunk('a', EMBEDDING_MODEL),              // a: fully embedded
  chunk('b', null), chunk('b', null),                                    // b: stored, nothing embedded
  chunk('c', EMBEDDING_MODEL), chunk('c', null),                         // c: only some embedded
  chunk('e', 'older-model'),                                             // e: embedded by another model; d has no chunks at all
];
const stateOf = (list, id) => list.find((i) => i.id === id).state;

test('INDEX-01 every kind of index problem is told apart', () => {
  const h = indexHealth(docs, rows, true);
  assert.deepEqual(h.map((i) => i.state), ['ok', 'keyword', 'partial', 'missing', 'old']);
  assert.equal(h[2].chunks, 2);
  assert.equal(h[2].embedded, 1);
});

test('INDEX-02 without a Gemini key a keyword-only index is as good as it gets', () => {
  const h = indexHealth(docs, rows, false);
  assert.equal(stateOf(h, 'b'), 'ok');
  assert.equal(stateOf(h, 'c'), 'ok');
  assert.equal(stateOf(h, 'd'), 'missing'); // but a material with no chunks is never searchable
});

/* A small stand-in for Supabase: just the calls the index code makes. */
function fakeDb({ documents, chunks, oldSchema = false }) {
  const writes = { inserted: [], cleared: [] };
  const from = (table) => {
    const q = { table, op: 'select', filters: {} };
    const b = new Proxy({}, {
      get: (_, name) => {
        if (name === 'then') {
          return (ok, bad) => {
            try {
              if (q.op === 'delete') { writes.cleared.push(q.filters.doc_id); chunks = chunks.filter((c) => c.doc_id !== q.filters.doc_id); return Promise.resolve({ data: [], error: null }).then(ok, bad); }
              if (q.op === 'insert' && oldSchema && q.rows.some((r) => 'context' in r)) return Promise.resolve({ data: null, error: { message: 'Could not find the \'context\' column of \'doc_chunks\' in the schema cache' } }).then(ok, bad);
              if (q.op === 'insert') { writes.inserted.push(...q.rows); chunks = [...chunks, ...q.rows.map((r) => ({ doc_id: r.doc_id, embedding_model: r.embedding_model }))]; return Promise.resolve({ data: [], error: null }).then(ok, bad); }
              let data = table === 'documents' ? documents.filter((d) => !q.filters.id || d.id === q.filters.id) : chunks;
              if (q.range) data = data.slice(q.range[0], q.range[1] + 1);
              return Promise.resolve({ data, error: null }).then(ok, bad);
            } catch (e) { return Promise.reject(e).then(ok, bad); }
          };
        }
        return (...args) => {
          if (name === 'delete' || name === 'insert') { q.op = name; q.rows = args[0]; }
          if (name === 'eq') q.filters[args[0]] = args[1];
          if (name === 'range') q.range = args;
          return b;
        };
      },
    });
    return b;
  };
  return { from, writes, get chunks() { return chunks; } };
}

const fullDoc = (d) => ({ ...d, industry: 'Food', sections: [], full_text: `${d.title} sells nuts online.\n\nIt grew by adding a loyalty club, which lifted repeat orders.` });
const withVectors = () => { // every embedding request succeeds
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => ({ ok: true, json: async () => ({ embeddings: JSON.parse(init.body).requests.map(() => ({ values: Array(768).fill(0.1) })) }) });
  return () => { globalThis.fetch = realFetch; };
};
const ENV = { GEMINI_API_KEY: 'test-key' };

test('INDEX-03 the status lists only the materials that need repair', async () => {
  const sb = fakeDb({ documents: docs, chunks: rows });
  const s = await indexStatus(sb, ENV);
  assert.equal(s.total, 5);
  assert.equal(s.searchable, 1);
  assert.deepEqual(s.problems.map((p) => p.id), ['b', 'c', 'd', 'e']);
  assert.equal((await indexStatus(sb, {})).embeddings, false);
});

test('INDEX-04 repair re-embeds what is broken and leaves healthy materials alone', async () => {
  const off = withVectors();
  try {
    const sb = fakeDb({ documents: docs.map(fullDoc), chunks: rows });
    const out = await repairIndex(sb, ENV, { gapMs: 0 });
    assert.deepEqual(out.fixed.map((f) => f.id), ['b', 'c', 'd', 'e']);
    assert.equal(out.failed.length, 0);
    assert.equal(out.left, 0);
    assert.ok(!sb.writes.cleared.includes('a'), 'a healthy material is not rebuilt');
    assert.equal((await indexStatus(sb, ENV)).problems.length, 0);
  } finally { off(); }
});

test('INDEX-05 a failing embedding is reported, not hidden, and the chunks are still stored for keyword search', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 403, json: async () => ({ error: { message: 'key rejected' } }), text: async () => 'key rejected' });
  try {
    const sb = fakeDb({ documents: docs.map(fullDoc), chunks: [] });
    const out = await repairIndex(sb, ENV, { gapMs: 0, only: ['a'] });
    assert.equal(out.fixed.length, 0);
    assert.equal(out.failed.length, 1);
    assert.equal(out.failed[0].id, 'a');
    assert.ok(sb.chunks.some((c) => c.doc_id === 'a'), 'keyword search still works for it');
  } finally { globalThis.fetch = realFetch; }
});

test('INDEX-06 repair stops starting new materials when its time budget is spent, and says how many are left', async () => {
  const off = withVectors();
  try {
    let t = 0;
    const sb = fakeDb({ documents: docs.map(fullDoc), chunks: [] });
    const out = await repairIndex(sb, ENV, { gapMs: 0, budgetMs: 1000, now: () => (t += 600) });
    assert.ok(out.fixed.length >= 1 && out.fixed.length < 5);
    assert.equal(out.fixed.length + out.left, 5);
  } finally { off(); }
});

test('INDEX-07 a material cut by an older chunker is out of date, and a database without the version column is not flagged', () => {
  const old = [chunk('a', EMBEDDING_MODEL), chunk('a', EMBEDDING_MODEL)].map((r) => ({ ...r, chunk_version: CHUNK_VERSION - 1 }));
  assert.equal(indexHealth([docs[0]], old, true)[0].state, 'old');
  assert.equal(indexHealth([docs[0]], old, false)[0].state, 'old', 'even with no Gemini key the chunks should be cut again');
  const current = old.map((r) => ({ ...r, chunk_version: CHUNK_VERSION }));
  assert.equal(indexHealth([docs[0]], current, true)[0].state, 'ok');
  assert.equal(indexHealth([docs[0]], [chunk('a', EMBEDDING_MODEL)], true)[0].state, 'ok', 'no chunk_version column: nothing to compare');
});

test('INDEX-08 before the database has the new columns, a material is still stored (the old way)', async () => {
  const off = withVectors();
  try {
    const sb = fakeDb({ documents: docs.map(fullDoc), chunks: [], oldSchema: true });
    const out = await reindexDoc(sb, ENV, fullDoc(docs[0]));
    assert.equal(out.legacy, true);
    assert.ok(out.chunks > 0);
    assert.ok(sb.writes.inserted.length > 0);
    assert.ok(sb.writes.inserted.every((r) => !('context' in r) && !('chunk_version' in r)));
  } finally { off(); }
});

test('INDEX-09 a database with the new columns stores the context and the chunker version', async () => {
  const off = withVectors();
  try {
    const sb = fakeDb({ documents: docs.map(fullDoc), chunks: [] });
    const out = await reindexDoc(sb, ENV, fullDoc(docs[0]));
    assert.equal(out.legacy, false);
    assert.ok(sb.writes.inserted.every((r) => r.context.startsWith('Alpha') && r.chunk_version === CHUNK_VERSION));
  } finally { off(); }
});

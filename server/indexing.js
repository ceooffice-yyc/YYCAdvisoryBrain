// The "Ask the Brain" search index: documents cut into chunks (server/chunking.js), embedded (server/embeddings.js) and stored in
// public.doc_chunks (supabase/schema.sql). Used when a document is saved, by `npm run reindex`, and by the `search` operation.
//
// Embeddings are optional: without GEMINI_API_KEY, or if Gemini is unreachable, chunks are still stored and searched by keyword.

import { chunkDocument, CHUNK_VERSION } from './chunking.js';
import { embedTexts, embeddingsConfigured, chunkEmbeddingText, EMBEDDING_MODEL } from './embeddings.js';

const INSERT_BATCH = 100;
const withoutNewColumns = ({ context, chunk_version, ...rest }) => rest; // eslint-disable-line no-unused-vars
const must = (res, what) => { if (res.error) throw new Error(`Supabase ${what} failed: ${res.error.message || res.error}`); return res.data; };

/* Rebuild one document's chunks. `doc` needs id, title, industry, sections and full_text. The new chunks are prepared (and embedded)
   BEFORE the old ones are removed, so a failure while embedding never leaves a document without an index. */
export async function reindexDoc(sb, env, doc) {
  const parts = chunkDocument(doc);
  let vectors = [];
  let embedError = null;
  if (parts.length && embeddingsConfigured(env)) {
    try {
      vectors = await embedTexts(parts.map(chunkEmbeddingText), { taskType: 'RETRIEVAL_DOCUMENT', env });
    } catch (e) {
      embedError = e.message;
      vectors = [];
    }
  }
  must(await sb.from('doc_chunks').delete().eq('doc_id', doc.id), 'clear chunks');
  const rows = parts.map((p, i) => ({
    doc_id: doc.id, pos: p.pos, heading: p.heading || '', content: p.text, context: p.context || '', chunk_version: CHUNK_VERSION,
    embedding: vectors[i] ? JSON.stringify(vectors[i]) : null,
    embedding_model: vectors[i] ? EMBEDDING_MODEL : null,
  }));
  let legacy = false; // a database that has not had the chunking-version-2 columns added yet (supabase/schema.sql): store the chunks the old way
  for (let i = 0; i < rows.length; i += INSERT_BATCH) {
    const part = rows.slice(i, i + INSERT_BATCH).map((r) => (legacy ? withoutNewColumns(r) : r));
    let res = await sb.from('doc_chunks').insert(part);
    if (res.error && !legacy && /context|chunk_version/.test(String(res.error.message))) {
      legacy = true;
      res = await sb.from('doc_chunks').insert(part.map(withoutNewColumns));
    }
    must(res, 'write chunks');
  }
  return { chunks: rows.length, embedded: vectors.length, embedError, legacy };
}

export async function deleteDocChunks(sb, docId) {
  must(await sb.from('doc_chunks').delete().eq('doc_id', docId), 'clear chunks');
}

/* Saving a document must never fail because its search index could not be built: log it and carry on.
   `npm run reindex` repairs anything that was missed. */
export async function reindexDocSafe(sb, env, doc) {
  try {
    const out = await reindexDoc(sb, env, doc);
    if (out.embedError) console.error(`indexing ${doc.id}: chunks stored without embeddings (${out.embedError})`);
    return out;
  } catch (e) {
    console.error(`indexing ${doc.id} failed:`, e.message);
    return { chunks: 0, embedded: 0, embedError: e.message, failed: true };
  }
}

/* ── Index health ─────────────────────────────────────────────────────────────────────────────────────────────────────────────── */
const PAGE = 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function selectAll(build, what) {
  const out = [];
  for (let from = 0; ; from += PAGE) {
    const data = must(await build(from, from + PAGE - 1), what);
    out.push(...data);
    if (data.length < PAGE) return out;
  }
}

/* How well each document is indexed. `docs` are { id, title }, `chunkRows` are { doc_id, embedding_model } (one per chunk).
   state: ok | missing (no chunks at all) | keyword (chunks, none embedded) | partial (some embedded) | old (embedded by another model).
   With `withEmbeddings` false (no GEMINI_API_KEY) a keyword-only index is as good as it gets, so it counts as ok. */
export function indexHealth(docs, chunkRows, withEmbeddings, model = EMBEDDING_MODEL) {
  const by = new Map();
  for (const r of chunkRows) {
    const s = by.get(r.doc_id) || { chunks: 0, embedded: 0, old: 0 };
    s.chunks++;
    if (r.embedding_model) { s.embedded++; if (r.embedding_model !== model) s.old++; }
    if (typeof r.chunk_version === 'number' && r.chunk_version < CHUNK_VERSION) s.old++; // cut by an older chunker (undefined: the database has no such column yet)
    by.set(r.doc_id, s);
  }
  return docs.map((d) => {
    const s = by.get(d.id) || { chunks: 0, embedded: 0, old: 0 };
    let state = 'ok';
    if (!s.chunks) state = 'missing';
    else if (withEmbeddings && !s.embedded) state = 'keyword';
    else if (withEmbeddings && s.embedded < s.chunks) state = 'partial';
    else if (s.old) state = 'old';
    return { id: d.id, title: d.title, chunks: s.chunks, embedded: s.embedded, state };
  });
}

/* One row per chunk: which document, which embedding model, which chunker version. A database without the chunk_version column still works. */
export async function readChunkRows(sb) {
  try { return await selectAll((a, b) => sb.from('doc_chunks').select('doc_id,embedding_model,chunk_version').order('id').range(a, b), 'read chunks'); }
  catch (e) { if (!/chunk_version/.test(e.message)) throw e; }
  return selectAll((a, b) => sb.from('doc_chunks').select('doc_id,embedding_model').order('id').range(a, b), 'read chunks');
}

/* What the admin screen shows: every active material and whether it can be found by meaning. Reads no document text. */
export async function indexStatus(sb, env = process.env) {
  const withEmbeddings = embeddingsConfigured(env);
  const docs = await selectAll((a, b) => sb.from('documents').select('id,title').eq('status', 'active').order('created').order('id').range(a, b), 'read documents');
  const rows = await readChunkRows(sb);
  const items = indexHealth(docs, rows, withEmbeddings);
  const problems = items.filter((i) => i.state !== 'ok');
  return { embeddings: withEmbeddings, total: items.length, searchable: items.length - problems.length, problems, model: EMBEDDING_MODEL };
}

/* Rebuild the index of the materials that need it, oldest problem first. Stops starting new ones after `budgetMs` (a serverless call has
   a time limit) and reports how many are left, so the caller can ask again. `only` limits it to the given ids. */
export async function repairIndex(sb, env = process.env, { budgetMs = 18_000, only = null, gapMs = 700, now = Date.now } = {}) {
  const status = await indexStatus(sb, env);
  const todo = status.problems.filter((p) => !only || only.includes(p.id));
  const started = now();
  const fixed = [];
  const failed = [];
  let left = todo.length;
  for (const [i, p] of todo.entries()) {
    if (i && now() - started > budgetMs) break;
    left--;
    try {
      const doc = must(await sb.from('documents').select('id,title,industry,sections,full_text,html').eq('id', p.id).eq('status', 'active').limit(1), 'read document')[0];
      if (!doc) continue;
      const out = await reindexDoc(sb, env, doc);
      if (out.embedError) failed.push({ id: p.id, title: p.title, error: out.embedError });
      else fixed.push({ id: p.id, title: p.title, chunks: out.chunks });
    } catch (e) {
      failed.push({ id: p.id, title: p.title, error: e.message });
    }
    if (status.embeddings && left && gapMs) await sleep(gapMs); // stays under the free-tier 100 embedding requests a minute
  }
  return { fixed, failed, left };
}

/* Words for the keyword half of the search. The database joins them with OR, so a chunk needs only some of them. */
export function keywordQuery(question, keywords) {
  const words = `${question} ${(keywords || []).join(' ')}`.toLowerCase().match(/[a-z0-9]{2,}/g) || [];
  return [...new Set(words)].slice(0, 40).join(' or ');
}

/* Best chunks for a question: keyword + meaning when embeddings work, keyword only otherwise.
   `standalone` is a follow-up rewritten to make sense by itself ("what about 60/40?" -> the full question). The meaning search uses it,
   because a vector of the short follow-up has lost the subject. */
export async function searchChunks(sb, env, question, keywords, { standalone, count = 12, perDoc = 3 } = {}) {
  const full = standalone || question;
  let vector = null;
  if (embeddingsConfigured(env)) {
    try { [vector] = await embedTexts([full], { taskType: 'RETRIEVAL_QUERY', env }); }
    catch (e) { console.error('query embedding failed, using keyword search only:', e.message); }
  }
  const rows = must(await sb.rpc('search_chunks', {
    query_text: keywordQuery(full === question ? question : `${question} ${full}`, keywords), // the rewrite goes early: the word list is capped
    query_embedding: vector ? JSON.stringify(vector) : null,
    match_count: count,
    per_doc: perDoc,
  }), 'search chunks');
  const chunks = (rows || []).map((r) => ({ doc_id: r.doc_id, pos: r.pos, heading: r.heading || '', text: r.content, score: Number(r.score) || 0 }));
  const ids = [...new Set(chunks.map((c) => c.doc_id))];
  const docs = ids.length
    ? must(await sb.from('documents').select('id,title,doc_type,industry,sections').in('id', ids).eq('status', 'active'), 'read documents')
        .map((d) => ({ ...d, sections: (Array.isArray(d.sections) ? d.sections : []).slice(0, 6).map((s) => ({ heading: s.heading, summary_en: String(s.summary_en || '').slice(0, 160) })) }))
    : [];
  return { chunks, docs, mode: vector ? 'hybrid' : 'keyword' };
}

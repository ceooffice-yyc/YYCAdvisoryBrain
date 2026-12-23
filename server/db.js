// The shared-database API, used by the local Express server (server/index.js) and the Vercel function (api/db.js).
//
// The library lives in real Supabase tables (see supabase/schema.sql): documents, records (the lever records), levers (the lever
// definitions the extraction prompt is built from), gap_log, chats, suggestions. The browser never touches them: it calls this API
// with its Supabase Auth session token, and this module uses the service-role key (server only).
//
//   GET  /api/db?action=status   -> { mode: "supabase" | "local" | "error", url, anonKey, guest }   (no sign-in needed)
//   GET  /api/db?action=me       -> { id, email, isAdmin }
//   POST /api/db  { op, ...args } -> { ... }       op names are listed in OPS below
//
// Who can do what (401 = not signed in / session ended, 403 = signed in but not allowed):
//   anyone (no sign-in)                                      access_request: ask for an account (rate limited; answers the same for every address)
//   guest (nobody signed in, only if ALLOW_GUEST=true)      library, kb, document, documents  (read-only, rate limited per address)
//   any signed-in user                                       + gap_add, chat_get / chat_save (their own), suggestions_get
//   editor (app_metadata.role = "editor")                    + build the library: add / edit / delete / restore materials and lever records, lever categories, read the Gap Log
//   admin (ADMIN_EMAILS or app_metadata.role = "admin")      + everything else: people and roles, backups import, search index, the log of who asked what, clearing the Gap Log, reading any chat
//
// Nothing is ever hard-deleted: every row has status ('active' | 'deleted'), deleted_at, and who created / changed / deleted it.
// "Delete" only marks the row deleted; it then disappears from every read, and the data stays in the table.

import { createClient } from '@supabase/supabase-js';
import { withTrace } from './trace.js';
import { authConfigured, authenticate, clearAuthCache } from './auth.js';
import * as acct from './accounts.js';
import { webEnabled } from './ask/web.js';
import * as askModels from './ask/models.js';
import * as askCatalog from './ask/catalog.js';
import { testModel } from './ask/modelTest.js';
import { cleanDocHtml, cleanerReady } from './sanitize.js';
import { fitHtml } from './htmlCheck.js';
import { hit, waitFor, limitKey, clientIp as ipOf, limitFrom } from './rateLimit.js';
import { reindexDocSafe, deleteDocChunks, indexStatus, repairIndex } from './indexing.js';

export const dbConfigured = (env = process.env) => !!(String(env.SUPABASE_URL || '').trim() && String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim());
export const guestAllowed = (env = process.env) => String(env.ALLOW_GUEST || '').trim().toLowerCase() === 'true'; // off unless switched on: a missing setting must never open the library

const PAGE = 1000; // Supabase returns at most 1000 rows per request: bigger reads are fetched page by page
const MAX_BODY_CHARS = 3_500_000;
const CHUNK = 200;
const DOC_META = ['id', 'status', 'created_by', 'title', 'doc_type', 'industry', 'industry_main', 'industry_sub', 'language', 'problem_signature', 'created'];
const DOC_FULL = [...DOC_META, 'sections', 'full_text', 'html'];
const REC_COLS = ['id', 'doc_id', 'doc_title', 'lever', 'other_category', 'related_to', 'claim_en', 'claim_zh', 'quote', 'impact', 'section'];
const REC_SYSTEM = new Set([...REC_COLS, 'status', 'created_by', 'updated_by', 'deleted_by', 'deleted_at', 'position', 'extra', 'created_at', 'updated_at', '_score']);

let client = null;
export const getClient = (env) => (client ||= createClient(String(env.SUPABASE_URL).trim(), String(env.SUPABASE_SERVICE_ROLE_KEY).trim(), { auth: { persistSession: false, autoRefreshToken: false } }));

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const bad = (m) => new HttpError(400, m);
const must = (res, what) => { if (res.error) throw new Error(`Supabase ${what} failed: ${res.error.message || res.error}`); return res.data; };
const chunks = (arr, n = CHUNK) => { const out = []; for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n)); return out; };
const str = (v, max = 100000) => (v === undefined || v === null ? null : String(v).slice(0, max));
const nowIso = () => new Date().toISOString();

/* Reads every row of a query, page by page. `build(from, to)` returns the query for that range. */
async function selectAll(build, what) {
  const out = [];
  for (let from = 0; ; from += PAGE) {
    const rows = must(await build(from, from + PAGE - 1), what);
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

// ── row <-> app object ──
const prune = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined));
const docFromRow = (r) => prune(Object.fromEntries(DOC_FULL.filter((c) => c in r).map((c) => [c, r[c]])));
const indexFromRow = (r) => prune(Object.fromEntries(DOC_META.filter((c) => c in r).map((c) => [c, r[c]])));
function recordFromRow(r) {
  const base = prune(Object.fromEntries([...REC_COLS, 'status', 'created_by'].filter((c) => c in r).map((c) => [c, r[c]])));
  return { ...(r.extra && typeof r.extra === 'object' ? r.extra : {}), ...base };
}
/* One malformed entry here used to break search for the whole library, so only well-formed sections are kept. */
function cleanSections(v) {
  if (!Array.isArray(v)) return [];
  return v.filter((x) => x && typeof x === 'object' && !Array.isArray(x)).slice(0, 200).map((x) => {
    const out = { heading: str(x.heading, 500) || '' };
    for (const k of ['summary_en', 'summary_zh']) if (x[k] !== undefined && x[k] !== null) out[k] = str(x[k], 4000);
    return out;
  });
}

function docToRow(d, by) {
  if (!d || typeof d.id !== 'string' || !d.id || d.id.length > 100) throw bad('Bad document');
  return {
    id: d.id, title: str(d.title, 500) || '', doc_type: str(d.doc_type, 60), industry: str(d.industry, 300), industry_main: str(d.industry_main, 300),
    industry_sub: str(d.industry_sub, 300), language: str(d.language, 20), problem_signature: str(d.problem_signature, 3000),
    sections: cleanSections(d.sections), full_text: str(d.full_text, 400000) || '', // scripts and anything else unsafe are removed before the HTML copy is stored; if the cleaner is unavailable the column is left alone (an existing copy is kept, nothing unchecked is written)
    ...(cleanerReady() ? { html: fitHtml(cleanDocHtml(fitHtml(String(d.html ?? ''), 400000).html), 400000).html } : {}),
    created: Number.isFinite(Number(d.created)) ? Number(d.created) : Date.now(),
    status: 'active', deleted_at: null, deleted_by: null, updated_by: by, updated_at: nowIso(),
  };
}
function recordToRow(r, position, by) {
  if (!r || typeof r.id !== 'string' || !r.id || r.id.length > 100 || typeof r.doc_id !== 'string' || !r.doc_id || r.doc_id.length > 100 || typeof r.lever !== 'string' || !r.lever) throw bad('Bad record');
  const extra = Object.fromEntries(Object.entries(r).filter(([k, v]) => !REC_SYSTEM.has(k) && v !== undefined));
  return {
    id: r.id, doc_id: r.doc_id, doc_title: str(r.doc_title, 500), lever: str(r.lever, 200), other_category: str(r.other_category, 200), related_to: str(r.related_to, 1000),
    claim_en: str(r.claim_en), claim_zh: str(r.claim_zh), quote: str(r.quote), impact: str(r.impact), section: str(r.section, 1000),
    extra, position, status: 'active', deleted_at: null, deleted_by: null, updated_by: by, updated_at: nowIso(),
  };
}

// ── lever definitions <-> the app's config object ──
const trim = (v, max) => String(v === undefined || v === null ? '' : v).trim().slice(0, max);
function configFromRows(rows) {
  const cfg = { customLevers: [], leverOverrides: {}, customOtherCats: [], otherCatOverrides: {} };
  const sorted = [...rows].sort((a, b) => (a.sort_order - b.sort_order) || String(a.created_at || '').localeCompare(String(b.created_at || '')));
  for (const r of sorted) {
    if (r.kind === 'custom') cfg.customLevers.push({ id: r.id, name: r.name || '', description: r.definition || '', example: r.example || '', headings: r.headings || '' });
    else if (r.kind === 'builtin_override') cfg.leverOverrides[r.id] = prune({ name: r.name || undefined, description: r.definition || undefined, headings: r.headings || undefined });
    else if (r.kind === 'sub_custom') cfg.customOtherCats.push({ id: r.id, name: r.name || '', description: r.definition || '' });
    else if (r.kind === 'sub_override') cfg.otherCatOverrides[r.id] = prune({ name: r.name || undefined, description: r.definition || undefined });
  }
  return cfg;
}
function rowsFromConfig(cfg, by) {
  const out = [];
  const base = { status: 'active', deleted_at: null, deleted_by: null, updated_by: by, updated_at: nowIso() };
  const id = (v) => { const s = trim(v, 160); if (!s) throw bad('Bad lever id'); return s; };
  (Array.isArray(cfg.customLevers) ? cfg.customLevers : []).forEach((l, i) => out.push({ ...base, id: id(l.id), kind: 'custom', name: trim(l.name, 200), definition: trim(l.description, 4000), example: trim(l.example, 4000), headings: trim(l.headings, 1000), sort_order: i }));
  Object.entries(cfg.leverOverrides && typeof cfg.leverOverrides === 'object' ? cfg.leverOverrides : {}).forEach(([k, o], i) => out.push({ ...base, id: id(k), kind: 'builtin_override', name: trim(o && o.name, 200), definition: trim(o && o.description, 4000), example: '', headings: trim(o && o.headings, 1000), sort_order: i }));
  (Array.isArray(cfg.customOtherCats) ? cfg.customOtherCats : []).forEach((c, i) => out.push({ ...base, id: id(c.id), kind: 'sub_custom', name: trim(c.name, 200), definition: trim(c.description, 4000), example: '', headings: '', sort_order: i }));
  Object.entries(cfg.otherCatOverrides && typeof cfg.otherCatOverrides === 'object' ? cfg.otherCatOverrides : {}).forEach(([k, o], i) => out.push({ ...base, id: id(k), kind: 'sub_override', name: trim(o && o.name, 200), definition: trim(o && o.description, 4000), example: '', headings: '', sort_order: i }));
  const seen = new Set();
  for (const r of out) { if (seen.has(r.id)) throw bad('Duplicate lever id ' + r.id); seen.add(r.id); }
  return out;
}

// ── reads ──
const loadLevers = async (sb) => configFromRows(await selectAll((a, b) => sb.from('levers').select('*').eq('status', 'active').range(a, b), 'read levers'));
const loadIndex = async (sb) => (await selectAll((a, b) => sb.from('documents').select(DOC_META.join(',')).eq('status', 'active').order('created', { ascending: true }).order('id').range(a, b), 'read documents')).map(indexFromRow);
const loadRecords = async (sb) => (await selectAll((a, b) => sb.from('records').select('*').eq('status', 'active').order('created_at', { ascending: true }).order('position', { ascending: true }).order('id').range(a, b), 'read records')).map(recordFromRow);

/* Documents with their full text (but not the large html copy), for the search fallback and for @-tagged documents. */
const DOC_SEARCH = ['id', 'title', 'doc_type', 'industry', 'sections', 'full_text'];
export async function loadDocsForSearch(sb, ids) {
  if (ids) return ids.length ? must(await sb.from('documents').select(DOC_SEARCH.join(',')).in('id', ids).eq('status', 'active'), 'read documents') : [];
  return selectAll((a, b) => sb.from('documents').select(DOC_SEARCH.join(',')).eq('status', 'active').order('created', { ascending: true }).order('id').range(a, b), 'read documents');
}

/* The document index and lever records, kept in memory for a minute: Ask the Brain needs them on every question. Any change below clears them.
   (Another server instance sees a change within the minute.) */
let snapshot = null;
export async function getLibrarySnapshot(sb, ttlMs = 60_000) {
  if (snapshot && Date.now() - snapshot.at < ttlMs) return snapshot.data;
  const [index, records] = await Promise.all([loadIndex(sb), loadRecords(sb)]);
  snapshot = { at: Date.now(), data: { index, records } };
  return snapshot.data;
}
const dirty = () => { snapshot = null; };

async function replaceLevers(ctx, cfg, action = 'levers_change') {
  const { sb, user } = ctx;
  const want = rowsFromConfig(cfg, user.email);
  const existing = must(await sb.from('levers').select('id').eq('status', 'active'), 'read levers').map((r) => r.id);
  const wantIds = new Set(want.map((r) => r.id));
  for (const part of chunks(want)) must(await sb.from('levers').upsert(part), 'write levers');
  const gone = existing.filter((i) => !wantIds.has(i));
  for (const part of chunks(gone)) must(await sb.from('levers').update({ status: 'deleted', deleted_at: nowIso(), deleted_by: user.email, updated_by: user.email, updated_at: nowIso() }).in('id', part), 'delete levers');
  const had = new Set(existing);
  await acct.logEvent(sb, user.email, action, null, { added: want.filter((r) => !had.has(r.id)).length, removed: gone.length });
}

// ── Recently deleted (UX-04) ──
// Nothing is ever hard-deleted (see the top of this file), so deleted materials and strategies can be listed and brought back.
// Deleting a material marks its strategies deleted with the SAME time stamp, so restoring the material brings back exactly those, not strategies that were deleted earlier on their own.
const short = (v, n) => String(v === undefined || v === null ? '' : v).slice(0, n);
async function trashList(sb) {
  const docs = must(await sb.from('documents').select('id,title,doc_type,industry,created,deleted_at,deleted_by').eq('status', 'deleted').order('deleted_at', { ascending: false }).limit(200), 'read deleted documents');
  const recs = must(await sb.from('records').select('*').eq('status', 'deleted').order('deleted_at', { ascending: false }).limit(400), 'read deleted records');
  const info = new Map();
  for (const part of chunks([...new Set(recs.map((r) => r.doc_id))])) for (const d of must(await sb.from('documents').select('id,status,deleted_at,title').in('id', part), 'read documents')) info.set(d.id, d);
  const records = [];
  for (const r of recs) {
    const d = info.get(r.doc_id);
    if (d && d.status === 'deleted' && d.deleted_at && d.deleted_at === r.deleted_at) continue; // deleted together with its material: it comes back with the material
    records.push({ id: r.id, doc_id: r.doc_id, doc_title: short((d && d.title) || r.doc_title, 200), lever: r.lever, claim: short(r.claim_en || r.claim_zh, 300), deleted_at: r.deleted_at, deleted_by: r.deleted_by, docDeleted: !!(d && d.status === 'deleted') });
  }
  return { docs: docs.map((d) => ({ id: d.id, title: short(d.title, 200), doc_type: d.doc_type, industry: short(d.industry, 120), deleted_at: d.deleted_at, deleted_by: d.deleted_by })), records };
}
async function restoreDoc(sb, user, env, id) {
  const doc = must(await sb.from('documents').select('*').eq('id', id).limit(1), 'read document')[0];
  if (!doc) throw new HttpError(404, 'That material was not found.');
  if (doc.status !== 'deleted') return { restored: false, records: 0 }; // already back (someone else restored it)
  const patch = { status: 'active', deleted_at: null, deleted_by: null, updated_by: user.email, updated_at: nowIso() };
  must(await sb.from('documents').update(patch).eq('id', id).eq('status', 'deleted'), 'restore document');
  const records = doc.deleted_at ? must(await sb.from('records').update(patch).eq('doc_id', id).eq('status', 'deleted').eq('deleted_at', doc.deleted_at).select('id'), 'restore records').length : 0;
  dirty();
  await acct.logEvent(sb, user.email, 'doc_restore', String(doc.title || id).slice(0, 200), { id, records });
  const indexed = await reindexDocSafe(sb, env, { ...doc, ...patch }); // search finds it again
  return { restored: true, records, indexed };
}
async function restoreRecord(sb, user, id) {
  const rec = must(await sb.from('records').select('*').eq('id', id).limit(1), 'read record')[0];
  if (!rec) throw new HttpError(404, 'That strategy was not found.');
  if (rec.status !== 'deleted') return { restored: false };
  const doc = must(await sb.from('documents').select('id,status').eq('id', rec.doc_id).limit(1), 'read document')[0];
  if (!doc || doc.status !== 'active') throw new HttpError(409, 'Restore its material first, then this strategy.');
  must(await sb.from('records').update({ status: 'active', deleted_at: null, deleted_by: null, updated_by: user.email, updated_at: nowIso() }).eq('id', id).eq('status', 'deleted'), 'restore record');
  dirty();
  await acct.logEvent(sb, user.email, 'record_restore', String(rec.claim_en || rec.claim || id).slice(0, 200), { id, doc_id: rec.doc_id });
  return { restored: true };
}

const OPS = {
  // ── guest-readable ──
  library: { level: 'guest', run: async ({ sb }) => { const [config, index, records] = await Promise.all([loadLevers(sb), loadIndex(sb), loadRecords(sb)]); return { config, index, records }; } },
  kb: { level: 'guest', run: async ({ sb }) => { const [index, records] = await Promise.all([loadIndex(sb), loadRecords(sb)]); return { index, records }; } },
  document: {
    level: 'guest',
    run: async ({ sb }, a) => {
      const id = trim(a.id, 100); if (!id) throw bad('Bad id');
      const row = must(await sb.from('documents').select(DOC_FULL.join(',')).eq('id', id).eq('status', 'active').maybeSingle(), 'read document');
      return { doc: row ? docFromRow(row) : null };
    },
  },
  documents: {
    level: 'guest',
    run: async ({ sb }, a) => {
      const ids = (Array.isArray(a.ids) ? a.ids : []).map((i) => trim(i, 100)).filter(Boolean).slice(0, 40);
      if (!ids.length) return { docs: [] };
      const rows = must(await sb.from('documents').select(DOC_FULL.join(',')).in('id', ids).eq('status', 'active'), 'read documents');
      return { docs: rows.map(docFromRow) };
    },
  },

  // ── any signed-in user ──
  ask_feedback: { // thumbs up / down (and an optional note) on one of the person's own answers; rating 0 takes it back
    level: 'user',
    run: async ({ sb, user }, a) => {
      const id = trim(a.id, 60);
      const rating = Number(a.rating);
      if (!/^[0-9a-f-]{36}$/i.test(id) || ![-1, 0, 1].includes(rating)) throw bad('Bad feedback');
      must(await sb.from('ask_log').update({ feedback: rating === 0 ? null : rating, feedback_note: trim(a.note, 1000) || null, feedback_at: nowIso() }).eq('id', id).eq('user_id', user.id), 'save feedback');
      return {};
    },
  },
  gap_add: {
    level: 'user',
    run: async ({ sb, user, now }, a) => {
      const q = trim(a.question, 2000); if (!q) throw bad('Empty question');
      if (hit('gap-add', user.id || user.email, 30, 3_600_000, now())) throw new HttpError(429, 'Too many entries. Please try again later.');
      must(await sb.from('gap_log').insert({ id: trim(a.id, 60) || `g${now()}`, question: q, at: now(), status: 'active', created_by: user.email }), 'write gap log');
      return {};
    },
  },
  chat_get: {
    level: 'user',
    run: async ({ sb, user }, a) => {
      let uid = user.id;
      if (a.user_id && a.user_id !== user.id) { if (!user.isAdmin) throw new HttpError(403, 'You need an admin account to do that.'); uid = String(a.user_id); }
      const row = must(await sb.from('chats').select('messages').eq('user_id', uid).maybeSingle(), 'read chat');
      return { messages: row && Array.isArray(row.messages) ? row.messages : null };
    },
  },
  chat_save: {
    level: 'user',
    run: async ({ sb, user }, a) => {
      if (!Array.isArray(a.messages) || JSON.stringify(a.messages).length > MAX_BODY_CHARS) throw bad('Bad chat');
      must(await sb.from('chats').upsert({ user_id: user.id, messages: a.messages, updated_at: nowIso() }), 'write chat');
      return {};
    },
  },
  suggestions_get: { level: 'user', run: async ({ sb }) => { const row = must(await sb.from('suggestions').select('value').eq('id', 'current').maybeSingle(), 'read suggestions'); return { value: row ? row.value : null }; } },
  suggestions_set: { level: 'admin', run: async ({ sb, user }, a) => { if (!a.value || typeof a.value !== 'object') throw bad('Bad value'); must(await sb.from('suggestions').upsert({ id: 'current', value: a.value, updated_by: user.email, updated_at: nowIso() }), 'write suggestions'); return {}; } },

  // ── admin ──
  doc_save: {
    level: 'editor',
    run: async ({ sb, user, env }, a) => {
      const doc = { ...docToRow(a.doc, user.email), created_by: user.email };
      const records = Array.isArray(a.records) ? a.records : [];
      must(await sb.from('documents').upsert(doc), 'write document');
      const rows = records.map((r, i) => ({ ...recordToRow({ ...r, doc_id: doc.id }, i, user.email), created_by: user.email }));
      for (const part of chunks(rows)) must(await sb.from('records').upsert(part), 'write records');
      dirty();
      await acct.logEvent(sb, user.email, 'doc_create', String(doc.title || doc.id).slice(0, 200), { id: doc.id, records: rows.length });
      const indexed = await reindexDocSafe(sb, env, doc);
      return { id: doc.id, indexed };
    },
  },
  doc_update: {
    level: 'editor',
    run: async ({ sb, user, env }, a) => {
      const doc = docToRow(a.doc, user.email);
      const records = Array.isArray(a.records) ? a.records : [];
      const existing = must(await sb.from('records').select('id,created_by,status').eq('doc_id', doc.id), 'read records');
      const known = new Map(existing.map((r) => [r.id, r]));
      must(await sb.from('documents').upsert(doc), 'write document');
      const rows = records.map((r, i) => ({ ...recordToRow({ ...r, doc_id: doc.id }, i, user.email), created_by: (known.get(r.id) && known.get(r.id).created_by) || (typeof r.created_by === 'string' ? r.created_by : user.email) }));
      for (const part of chunks(rows)) must(await sb.from('records').upsert(part), 'write records');
      const keep = new Set(rows.map((r) => r.id));
      const gone = existing.filter((r) => r.status === 'active' && !keep.has(r.id)).map((r) => r.id); // removed on the edit screen: marked deleted, kept
      for (const part of chunks(gone)) must(await sb.from('records').update({ status: 'deleted', deleted_at: nowIso(), deleted_by: user.email, updated_by: user.email, updated_at: nowIso() }).in('id', part), 'delete records');
      dirty();
      const title = String(doc.title || doc.id).slice(0, 200);
      await acct.logEvent(sb, user.email, 'doc_edit', title, { id: doc.id, records: rows.length, removed: gone.length });
      if (gone.length) await acct.logEvent(sb, user.email, 'record_delete', title, { doc_id: doc.id, count: gone.length, ids: gone.slice(0, 20) }); // strategies removed on the edit screen
      const indexed = await reindexDocSafe(sb, env, doc);
      return { id: doc.id, indexed };
    },
  },
  doc_delete: {
    level: 'editor',
    run: async ({ sb, user }, a) => {
      const id = trim(a.id, 100); if (!id) throw bad('Bad id');
      const was = must(await sb.from('documents').select('title,status').eq('id', id).limit(1), 'read document')[0];
      const patch = { status: 'deleted', deleted_at: nowIso(), deleted_by: user.email, updated_by: user.email, updated_at: nowIso() };
      must(await sb.from('documents').update(patch).eq('id', id).eq('status', 'active'), 'delete document');
      must(await sb.from('records').update(patch).eq('doc_id', id).eq('status', 'active'), 'delete records');
      dirty();
      if (was && was.status === 'active') await acct.logEvent(sb, user.email, 'doc_delete', String(was.title || id).slice(0, 200), { id });
      try { await deleteDocChunks(sb, id); } catch (e) { console.error(`removing search chunks of ${id} failed:`, e.message); } // search also ignores deleted documents
      return {};
    },
  },
  record_save: {
    level: 'editor',
    run: async ({ sb, user }, a) => {
      const row = recordToRow(a.record, 0, user.email);
      delete row.position; // keep the record's place inside its document
      must(await sb.from('records').upsert(row), 'write record');
      dirty();
      await acct.logEvent(sb, user.email, 'record_edit', String(row.claim_en || row.id).slice(0, 200), { id: row.id, doc_id: row.doc_id, doc_title: row.doc_title });
      return {};
    },
  },
  record_delete: {
    level: 'editor',
    run: async ({ sb, user }, a) => {
      const id = trim(a.id, 100); if (!id) throw bad('Bad id');
      const was = must(await sb.from('records').select('claim_en,doc_id,doc_title,status').eq('id', id).limit(1), 'read record')[0];
      must(await sb.from('records').update({ status: 'deleted', deleted_at: nowIso(), deleted_by: user.email, updated_by: user.email, updated_at: nowIso() }).eq('id', id).eq('status', 'active'), 'delete record');
      dirty();
      if (was && was.status === 'active') await acct.logEvent(sb, user.email, 'record_delete', String(was.claim_en || id).slice(0, 200), { id, doc_id: was.doc_id, doc_title: was.doc_title, count: 1 });
      return {};
    },
  },
  index_status: { level: 'admin', run: async ({ sb, env }) => indexStatus(sb, env) }, // which materials can be found by meaning, and which cannot yet
  index_repair: { // rebuilds the search index of the materials that need it; the screen asks again while 'left' is above zero
    level: 'admin',
    run: async ({ sb, user, env }) => {
      const out = await repairIndex(sb, env);
      if (out.fixed.length || out.failed.length) await acct.logEvent(sb, user.email, 'index_repair', null, { fixed: out.fixed.length, failed: out.failed.length });
      return out;
    },
  },
  trash_list: { level: 'editor', run: async ({ sb }) => trashList(sb) },
  doc_restore: { level: 'editor', run: async ({ sb, user, env }, a) => { const id = trim(a.id, 100); if (!id) throw bad('Bad id'); return restoreDoc(sb, user, env, id); } },
  record_restore: { level: 'editor', run: async ({ sb, user }, a) => { const id = trim(a.id, 100); if (!id) throw bad('Bad id'); return restoreRecord(sb, user, id); } },
  recategorize: { // an Others sub-category was deleted: its records move to another one
    level: 'editor',
    run: async ({ sb, user }, a) => {
      const from = trim(a.from, 200), to = trim(a.to, 200); if (!from || !to) throw bad('Bad category');
      must(await sb.from('records').update({ other_category: to, updated_by: user.email, updated_at: nowIso() }).eq('lever', 'others').eq('other_category', from).eq('status', 'active'), 'update records');
      dirty();
      await acct.logEvent(sb, user.email, 'recategorize', `${from} -> ${to}`.slice(0, 200), { from, to });
      return {};
    },
  },
  import_check: { // for the Import Backup preview: which of these document ids are already in the library, and which were deleted
    level: 'admin',
    run: async ({ sb }, a) => {
      const ids = (Array.isArray(a.ids) ? a.ids : []).map((i) => trim(i, 100)).filter(Boolean).slice(0, 200);
      const rows = ids.length ? must(await sb.from('documents').select('id,status').in('id', ids), 'read documents') : [];
      return { exists: rows.filter((r) => r.status !== 'deleted').map((r) => r.id), deleted: rows.filter((r) => r.status === 'deleted').map((r) => r.id) };
    },
  },
  config_save: { level: 'editor', run: async (ctx, a) => { if (!a.config || typeof a.config !== 'object') throw bad('Bad config'); await replaceLevers(ctx, a.config, 'levers_change'); return {}; } },
  import_docs: {
    level: 'admin',
    run: async ({ sb, user, env }, a) => {
      const docs = (Array.isArray(a.docs) ? a.docs : []).slice(0, 20);
      const recs = (Array.isArray(a.records) ? a.records : []).slice(0, 2000);
      const found = must(await sb.from('documents').select('id,status').in('id', docs.map((d) => String(d && d.id))), 'read documents');
      const have = new Set(found.map((r) => r.id)); // any status: a deleted one is not resurrected
      const gone = new Set(found.filter((r) => r.status === 'deleted').map((r) => r.id)); // and its records are not brought back without it
      const fresh = docs.filter((d) => d && typeof d.id === 'string' && !have.has(d.id));
      for (const d of fresh) {
        const row = { ...docToRow(d, user.email), created_by: (d.created_by || user.email) };
        must(await sb.from('documents').upsert(row), 'write document');
        await reindexDocSafe(sb, env, row);
      }
      const docIds = new Set([...[...have].filter((i) => !gone.has(i)), ...fresh.map((d) => d.id)]);
      const mine = recs.filter((r) => r && typeof r.id === 'string' && docIds.has(r.doc_id));
      const haveRec = new Set();
      for (const part of chunks(mine.map((r) => r.id))) must(await sb.from('records').select('id').in('id', part), 'read records').forEach((r) => haveRec.add(r.id));
      const rows = mine.filter((r) => !haveRec.has(r.id)).map((r, i) => ({ ...recordToRow(r, i, user.email), created_by: (typeof r.created_by === 'string' && r.created_by) || user.email }));
      for (const part of chunks(rows)) must(await sb.from('records').upsert(part), 'write records');
      dirty();
      if (fresh.length || rows.length) await acct.logEvent(sb, user.email, 'doc_import', fresh.length === 1 ? String(fresh[0].title || fresh[0].id).slice(0, 200) : null, { materials: fresh.length, records: rows.length });
      return { added: fresh.length, records: rows.length };
    },
  },
  config_merge: { // from a backup: add what is missing, never overwrite what exists
    level: 'admin',
    run: async (ctx, a) => {
      const inc = a.config && typeof a.config === 'object' ? a.config : {};
      const cur = await loadLevers(ctx.sb);
      const byId = (mine, theirs) => { const out = [...mine]; const known = new Set(out.map((i) => i.id)); (Array.isArray(theirs) ? theirs : []).forEach((i) => { if (i && i.id && i.name && !known.has(i.id)) { out.push(i); known.add(i.id); } }); return out; };
      const merged = {
        customLevers: byId(cur.customLevers, inc.customLevers),
        customOtherCats: byId(cur.customOtherCats, inc.customOtherCats),
        leverOverrides: { ...(inc.leverOverrides || {}), ...cur.leverOverrides },
        otherCatOverrides: { ...(inc.otherCatOverrides || {}), ...cur.otherCatOverrides },
      };
      await replaceLevers(ctx, merged, 'levers_merge');
      return { config: await loadLevers(ctx.sb) };
    },
  },
  ask_log_list: { // admin: recent questions with how they went (and, from the trace, how the search did and how long each step took). filter: "all" | "refused" | "down" (thumbs down) | "figures" (unmatched numbers)
    level: 'admin',
    run: async ({ sb }, a) => {
      const limit = Math.min(Math.max(Number(a.limit) || 100, 1), 500);
      let q = sb.from('ask_log').select('id,created_at,user_email,question,standalone,intent,mode,answerable,answer,unsupported,ms,error,feedback,feedback_note,trace').order('created_at', { ascending: false }).limit(a.filter === 'figures' ? 500 : limit);
      if (a.filter === 'refused') q = q.eq('answerable', false);
      else if (a.filter === 'down') q = q.eq('feedback', -1);
      // the trace is large (chunk and record IDs): only how the search did and how long each step took go to the screen
      const rows = must(await q, 'read ask log').map(({ trace, ...r }) => ({ ...r, search: (trace && trace.search) || null, timings: (trace && trace.ms) || null }));
      // the "unmatched figures" filter is applied here rather than in the query, so it does not depend on how JSON columns are compared
      return { log: a.filter === 'figures' ? rows.filter((r) => Array.isArray(r.unsupported) && r.unsupported.length).slice(0, limit) : rows };
    },
  },
  // ── the AI models of Ask the Brain (see server/ask/catalog.js): everyone picks one, admins keep the list ──
  ai_model_get: { // what the picker shows: the models that are on (and, for an admin, also those not set up), which is Recommended, and this person's own choice
    level: 'user',
    run: async ({ sb, env, user }) => askCatalog.userView(sb, env, user),
  },
  ai_model_pref_set: { // this person's choice; null goes back to Recommended
    level: 'user',
    run: async ({ sb, env, user }, a) => { try { return await askCatalog.setPref(sb, user, a.model, env); } catch (e) { if (e instanceof askCatalog.CatalogError) throw new HttpError(e.status, e.message); throw e; } },
  },
  ai_model_admin_get: { level: 'admin', run: async ({ sb, env }) => askCatalog.adminView(sb, env) },
  ai_model_test: { // one real call to one model (a saved one by id, or one that is being added by provider and model); saves nothing
    level: 'admin',
    run: async ({ sb, env }, a) => {
      let what;
      if (a && typeof a.id === 'string' && a.id) {
        const m = (await askCatalog.loadCatalog(sb)).models.find((x) => x.id === a.id);
        if (!m) throw bad('Choose a model from the list.');
        what = { provider: m.provider, model: m.model };
      } else if (a && askCatalog.PROVIDERS.includes(String(a.provider || '').toLowerCase()) && typeof a.model === 'string' && /^[A-Za-z0-9][A-Za-z0-9._/:-]{0,99}$/.test(a.model)) {
        what = { provider: String(a.provider).toLowerCase(), model: a.model };
      } else throw bad('Give a model from the list, or a provider (Groq or Gemini) and a valid model ID.');
      if (!askModels.providerReady({ provider: what.provider }, env)) return { ok: false, ms: 0, error: 'it is not set up on this server (its key is missing)' };
      return testModel(env, what);
    },
  },
  ai_model_save: { // the models that must be tested are tested again here, so one that fails can never be switched on
    level: 'admin',
    run: async ({ sb, env, user }, a) => {
      try { await askCatalog.saveCatalog(sb, user, a, { env, test: (what) => testModel(env, what) }); } catch (e) { if (e instanceof askCatalog.CatalogError) throw new HttpError(e.status, e.message); throw e; }
      return askCatalog.adminView(sb, env);
    },
  },
  gap_list: {
    level: 'editor',
    run: async ({ sb }) => ({ log: (await selectAll((a, b) => sb.from('gap_log').select('id,question,at,status').eq('status', 'active').order('at', { ascending: true }).range(a, b), 'read gap log')).map((r) => ({ id: r.id, q: r.question, at: r.at, status: r.status })) }),
  },
  gap_clear: {
    level: 'admin',
    run: async ({ sb, user }) => { must(await sb.from('gap_log').update({ status: 'deleted', deleted_at: nowIso(), deleted_by: user.email }).eq('status', 'active'), 'clear gap log'); await acct.logEvent(sb, user.email, 'gap_clear', null, {}); return {}; },
  },

  // ── accounts (see server/accounts.js) ──
  access_request: { level: 'public', run: async ({ sb, env, ip, now }, a) => acct.createRequest(sb, env, a, ip, now()) },
  users_list: { level: 'admin', run: async ({ sb, env, now }) => ({ users: await acct.listUsers(sb, env, now()), emailInvites: acct.emailOn(env) }) },
  user_create: { level: 'admin', run: async ({ sb, env, user }, a) => acct.createUser(sb, env, user, a) },
  user_temp_password: { level: 'admin', run: async ({ sb, env, user }, a) => { const out = await acct.tempPassword(sb, env, user, a); clearAuthCache(); return out; } },
  set_password: { level: 'user', run: async ({ sb, user, env }, a) => { await acct.setOwnPassword(sb, user, a, env); clearAuthCache(); return {}; } },
  user_invite: { level: 'admin', run: async ({ sb, env, user, headers }, a) => acct.inviteUser(sb, env, user, a, headers) },
  user_set_name: { level: 'admin', run: async ({ sb, env, user }, a) => { const out = await acct.setName(sb, env, user, a); clearAuthCache(); return out; } },
  profile_set_name: { level: 'user', run: async ({ sb, user }, a) => { const out = await acct.setOwnName(sb, user, a); clearAuthCache(); return out; } },
  user_set_role: { level: 'admin', run: async ({ sb, env, user }, a) => { const out = await acct.setRole(sb, env, user, a); clearAuthCache(); return out; } },
  user_set_disabled: { level: 'admin', run: async ({ sb, env, user }, a) => { const out = await acct.setDisabled(sb, env, user, a); clearAuthCache(); return out; } },
  user_send_reset: { level: 'admin', run: async ({ sb, env, user, headers }, a) => acct.sendReset(sb, env, user, a, headers) },
  requests_list: { level: 'admin', run: async ({ sb, env }) => acct.listRequests(sb, env) },
  requests_reject_all: { level: 'admin', run: async ({ sb, user }) => acct.rejectAllRequests(sb, user) },
  request_decide: { level: 'admin', run: async ({ sb, env, user, headers }, a) => acct.decideRequest(sb, env, user, a, headers) },
  account_events: {
    level: 'admin',
    run: async ({ sb, env, now }, a) => {
      const days = acct.auditDays(env);
      try { await acct.purgeOldEvents(sb, days, now()); } catch (e) { console.error('the trail clean-up failed:', e.message); } // never blocks reading the trail
      return { events: await acct.listEvents(sb, a.limit || 1000), retentionDays: days };
    },
  },
};

const json = (status, body) => ({ status, body });
const clientIp = (req) => limitKey(req.ip) !== 'unknown' && req.ip ? limitKey(req.ip) : ipOf(req.headers);
const tooMany = (wait) => ({ status: 429, body: { error: `Too many requests. Please wait ${wait}s.` } });

/* req: { method, query, body, headers }  ->  { status, body } */
export async function handleDb(req, { env = process.env, now = Date.now } = {}) {
  const method = String(req.method || 'GET').toUpperCase();
  const q = req.query || {};

  if (method === 'GET' && q.action === 'status') {
    if (!dbConfigured(env)) return json(200, { mode: 'local' });
    if (!authConfigured(env)) return json(200, { mode: 'error', error: 'SUPABASE_ANON_KEY is not set on the server (Supabase → Project Settings → API → anon public key).' });
    return json(200, { mode: 'supabase', url: String(env.SUPABASE_URL).trim(), anonKey: String(env.SUPABASE_ANON_KEY).trim(), guest: guestAllowed(env), emailInvites: acct.emailOn(env), webSearch: webEnabled(env) });
  }
  if (!dbConfigured(env)) return json(503, { error: 'The shared database is not configured. Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and SUPABASE_ANON_KEY on the server.' });
  if (!authConfigured(env)) return json(503, { error: 'SUPABASE_ANON_KEY is not set on the server.' });

  const signedOut = !/^Bearer\s+\S/i.test(String(Object.entries(req.headers || {}).find(([k]) => k.toLowerCase() === 'authorization')?.[1] || ''));
  const op = method === 'POST' && req.body && typeof req.body.op === 'string' && Object.hasOwn(OPS, req.body.op) ? OPS[req.body.op] : null;

  let user;
  if (signedOut && op && (op.level === 'public' || (op.level === 'guest' && guestAllowed(env)))) {
    user = { id: null, email: null, isAdmin: false, isEditor: false, guest: true };
  } else {
    if (!signedOut) { const blocked = waitFor('auth-fail', clientIp(req), 30, 60_000, now()); if (blocked) return tooMany(blocked); }
    // The role is read from Supabase again (not from the one-minute memory) for every admin-only action and for EVERY "who am I" (page load, refresh, the screen's own checks), so a changed role shows at once, on every server instance; a demoted
    // admin is stopped at once, on every server instance; ordinary reads keep the memory.
    const fresh = (!!op && (op.level === 'admin' || op.level === 'editor')) || (method === 'GET' && q.action === 'me');
    const a = await authenticate(req.headers, env, now(), { allowMustChange: true, fresh });
    if (!a.ok) {
      if (!signedOut) hit('auth-fail', clientIp(req), 30, 60_000, now()); // a wrong or forged token, over and over
      return json(a.status, { error: a.error });
    }
    user = a.user;
    // signed in with a temporary password: nothing but "who am I" and "choose a new password" until they have
    if (user.mustChangePassword && !(method === 'GET' && q.action === 'me') && !(op && req.body.op === 'set_password')) return json(403, { error: 'Please choose a new password first.', code: 'must_change_password' });
  }
  {
    const wait = user.guest || !user.id
      ? hit('db-guest', clientIp(req), limitFrom(env, 'GUEST_RATE_PER_MIN', 60), 60_000, now())
      : hit('db-user', user.id, limitFrom(env, 'DB_RATE_PER_MIN', 300), 60_000, now());
    if (wait) return tooMany(wait);
  }
  if (method === 'GET' && q.action === 'me') return json(200, user);
  if (method !== 'POST') return json(405, { error: 'Method not allowed' });
  if (!op) return json(400, { error: 'Unknown operation' });
  if (op.level === 'admin' && !user.isAdmin) return json(403, { error: 'You need an admin account to do that.' });
  if (op.level === 'editor' && !(user.isEditor || user.isAdmin)) return json(403, { error: 'You need an editor or admin account to do that.' }); // an admin is always an editor too

  try {
    const out = await withTrace('library-save', { env, userId: user.id }, () => op.run({ sb: getClient(env), user, now, env, headers: req.headers || {}, ip: clientIp(req) }, req.body || {}));
    return json(200, out || {});
  } catch (err) {
    if (err instanceof acct.AccountError && err.status >= 500) { console.error('accounts error:', err.message); return json(err.status, { error: op.level === 'public' ? 'The request could not be saved. Please try again later.' : err.message }); }
    if (err instanceof HttpError || err instanceof acct.AccountError) return json(err.status, { error: err.message });
    console.error('db error:', err.message);
    return json(502, { error: 'The shared database request failed' });
  }
}

export const _test = { setClient: (c) => { client = c; }, configFromRows, rowsFromConfig, recordToRow, recordFromRow, trashList, restoreDoc, restoreRecord };

// The list of AI models that can write the answers of Ask the Brain, and who may choose which (Phase 6).
//
//   * The ADMIN keeps the list: which models exist (Groq and Gemini only), which are switched on, which one is "Recommended" and which one is the fallback.
//     It is stored in the app_settings table (key "ai_catalog"), so no new database step is needed. With nothing saved, the three built-in models are
//     used, and the Phase 5 choice (key "ask_model") still decides the Recommended model and the fallback.
//   * EVERY signed-in user may pick one of the switched-on models. The pick is remembered on the server for that person (key "ai_pref:<user id>").
//   * The server never trusts the browser: each message names the model wanted, and it is used only if it is in the list, switched on and set up.
//     Otherwise the Recommended model answers and nothing breaks.
//
// Nothing here throws on a missing table or a damaged value: the Ask screen must keep working whatever happens to this setting.

import { logEvent } from '../accounts.js';
import { MODELS as BUILTIN, SETTING_KEY, loadChoice, providerReady } from './models.js';

export const CATALOG_KEY = 'ai_catalog';
export const PREF_PREFIX = 'ai_pref:';
export const PROVIDERS = ['groq', 'gemini'];
const VIA = { groq: 'Groq', gemini: 'Google' };
export const viaOf = (provider) => VIA[provider] || provider;

/* what the three built-in models are called and cost (per 1M tokens, in USD) */
const META = {
  'gpt-oss-120b': { desc: 'Steady, everyday answers', pin: 0.33, pout: 0.71 },
  'gemini-3.5-flash-lite': { desc: 'Quick, shorter answers', pin: 0.3, pout: 2.5 },
  'qwen3.8-27b': { desc: 'Thorough, thinks deeper', pin: 0.8, pout: 4 },
};
const ORDER = ['gpt-oss-120b', 'gemini-3.5-flash-lite', 'qwen3.8-27b']; // the order users see them in, until the admin saves another

export class CatalogError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const text = (v, max) => (typeof v === 'string' ? v.replace(/\p{Cc}/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');
const price = (v) => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return Number.isFinite(n) && n >= 0 && n <= 1000 ? Math.round(n * 10000) / 10000 : null; };
const ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const MODEL_RE = /^[A-Za-z0-9][A-Za-z0-9._/:-]{0,99}$/;

export function builtinModels() {
  return ORDER.map((id) => { const b = BUILTIN.find((m) => m.id === id); return { id, provider: b.provider, model: b.model, label: b.label, desc: META[id].desc, enabled: true, pin: META[id].pin, pout: META[id].pout, builtin: true }; });
}

/* One stored or submitted model -> a clean entry, or null when it cannot be used. A built-in keeps its own provider and model name. */
export function cleanModel(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = text(raw.id, 64);
  const b = BUILTIN.find((m) => m.id === id);
  const provider = b ? b.provider : text(raw.provider, 10).toLowerCase();
  const model = b ? b.model : text(raw.model, 100);
  if (!ID_RE.test(id) || !PROVIDERS.includes(provider) || !MODEL_RE.test(model)) return null;
  const label = text(raw.label, 60) || (b ? b.label : model);
  const meta = META[id] || {};
  return { id, provider, model, label, desc: text(raw.desc, 80) || meta.desc || '', enabled: raw.enabled !== false, pin: price(raw.pin) ?? (meta.pin ?? null), pout: price(raw.pout) ?? (meta.pout ?? null), builtin: !!b };
}

/* Whatever was stored -> a list that is valid today. The three built-in models are always present; at least one model is on; "Recommended" is a model that is on; the fallback differs. */
export function normalizeCatalog(value, legacy) {
  const v = value && typeof value === 'object' ? value : {};
  const out = [];
  for (const raw of Array.isArray(v.models) ? v.models : []) {
    const m = cleanModel(raw);
    if (m && !out.some((x) => x.id === m.id || (x.provider === m.provider && x.model === m.model))) out.push(m);
  }
  for (const b of builtinModels()) if (!out.some((x) => x.id === b.id)) out.push(b);
  if (!out.some((m) => m.enabled)) out.find((m) => m.id === 'gpt-oss-120b').enabled = true;
  const pickFrom = (id, avoid) => { const m = out.find((x) => x.id === id); return m && m.enabled && m.id !== avoid ? m.id : null; };
  const recommended = pickFrom(v.recommended) || pickFrom(legacy && legacy.primary) || pickFrom('gpt-oss-120b') || out.find((m) => m.enabled).id;
  const fallback = pickFrom(v.fallback, recommended) || (v.fallback === undefined ? pickFrom(legacy && legacy.fallback, recommended) : null);
  return { models: out, recommended, fallback };
}

/* The current list. NEVER throws: a missing table, a database problem or a damaged value all mean "the built-in list". */
export async function loadCatalog(sb) {
  const legacy = await Promise.resolve().then(() => loadChoice(sb)).catch(() => null);
  try {
    const { data, error } = await sb.from('app_settings').select('value').eq('key', CATALOG_KEY).maybeSingle();
    if (error || !data) return { ...normalizeCatalog(null, legacy), source: 'default' };
    return { ...normalizeCatalog(data.value, legacy), source: 'saved' };
  } catch {
    return { ...normalizeCatalog(null, legacy), source: 'default' };
  }
}

/* model id -> the entry the AI client needs ({ id, provider, model, label, via }) */
export function finder(models) {
  const list = Array.isArray(models) ? models : [];
  return (id) => { const m = list.find((x) => x.id === id); return m ? { id: m.id, provider: m.provider, model: m.model, label: m.label, via: viaOf(m.provider) } : null; };
}

/* The Recommended model, unless its service is not set up on this server: then the fallback, then any model that is on and set up. */
export function effectiveRecommended(cat, env = process.env) {
  const ok = (id) => { const m = cat.models.find((x) => x.id === id); return m && m.enabled && providerReady(m, env) ? m.id : null; };
  return ok(cat.recommended) || ok(cat.fallback) || (cat.models.find((m) => m.enabled && providerReady(m, env)) || {}).id || cat.recommended;
}

/* The model for ONE message: what the person asked for if it is usable, else Recommended. The fallback is the admin's, or Recommended when the person chose the admin's fallback. */
export function resolveChoice(cat, wanted, env = process.env) {
  const rec = effectiveRecommended(cat, env);
  const usable = (id) => { const m = typeof id === 'string' ? cat.models.find((x) => x.id === id) : null; return m && m.enabled && providerReady(m, env) ? m.id : null; };
  const primary = usable(wanted) || rec;
  const fallback = usable(cat.fallback) && cat.fallback !== primary ? cat.fallback : (rec !== primary && usable(rec) ? rec : null);
  return { primary, fallback, followed: primary === rec && !usable(wanted) };
}

/* ---- what a person's screen gets ---- */
const shape = (m, env) => ({ id: m.id, label: m.label, desc: m.desc, via: viaOf(m.provider), google: m.provider === 'gemini', ready: providerReady(m, env) });

export async function loadPref(sb, userId) {
  if (!userId) return null;
  try {
    const { data, error } = await sb.from('app_settings').select('value').eq('key', PREF_PREFIX + userId).maybeSingle();
    if (error || !data || !data.value) return null;
    return typeof data.value.model === 'string' ? data.value.model : null;
  } catch { return null; }
}

export async function userView(sb, env, user) {
  const cat = await loadCatalog(sb);
  const admin = !!(user && user.isAdmin);
  const models = cat.models.filter((m) => m.enabled && (admin || providerReady(m, env))).map((m) => shape(m, env));
  const mine = await loadPref(sb, user && user.id);
  const recommended = effectiveRecommended(cat, env);
  return { models, recommended, mine: models.some((m) => m.id === mine && m.ready) ? mine : null, canManage: admin, source: cat.source };
}

export async function setPref(sb, user, model, env = process.env, now = () => new Date().toISOString()) {
  if (!user || !user.id) throw new CatalogError(401, 'Sign in to choose a model.');
  const cat = await loadCatalog(sb);
  const key = PREF_PREFIX + user.id;
  if (model === null || model === undefined || model === '') {
    const { error } = await sb.from('app_settings').delete().eq('key', key);
    if (error) throw new CatalogError(502, 'Your choice could not be saved.');
    return { mine: null };
  }
  const m = typeof model === 'string' ? cat.models.find((x) => x.id === model) : null;
  if (!m || !m.enabled || !providerReady(m, env)) throw new CatalogError(400, 'That model is not available.');
  const { error } = await sb.from('app_settings').upsert({ key, value: { model: m.id }, updated_at: now(), updated_by: user.email }, { onConflict: 'key' });
  if (error) throw new CatalogError(502, 'Your choice could not be saved.');
  return { mine: m.id };
}

/* ---- the admin's list ---- */
export async function adminView(sb, env) {
  const cat = await loadCatalog(sb);
  return { models: cat.models.map((m) => ({ ...shape(m, env), provider: m.provider, model: m.model, enabled: m.enabled, pin: m.pin, pout: m.pout, builtin: !!m.builtin })), recommended: cat.recommended, fallback: cat.fallback, source: cat.source };
}

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'model';

/* Checks the submitted list, tests what must be tested, then writes it. `test({ provider, model })` is one real call ({ ok, error }); a model that fails it is never switched on. */
export async function saveCatalog(sb, user, input, { env = process.env, test, now = () => new Date().toISOString() } = {}) {
  const before = await loadCatalog(sb);
  const raw = input && Array.isArray(input.models) ? input.models : null;
  if (!raw || raw.length > 40) throw new CatalogError(400, 'The model list is missing.');
  const known = new Map(before.models.map((m) => [m.id, m]));
  const next = [];
  for (const r of raw) {
    const prior = r && known.get(text(r.id, 64));
    let m;
    if (prior) m = cleanModel({ ...r, id: prior.id, provider: prior.provider, model: prior.model }); // an existing model keeps its provider and model name
    else {
      const provider = text(r && r.provider, 10).toLowerCase();
      const model = text(r && r.model, 100);
      if (!PROVIDERS.includes(provider)) throw new CatalogError(400, 'Only Groq and Gemini models can be added.');
      if (!MODEL_RE.test(model)) throw new CatalogError(400, 'The model ID is not valid. Copy it from the provider\'s model list.');
      let id = slug(model); for (let n = 2; next.some((x) => x.id === id) || known.has(id); n++) id = `${slug(model)}-${n}`;
      m = cleanModel({ ...r, id, provider, model, enabled: false }); // a new model starts switched off
    }
    if (!m) throw new CatalogError(400, 'One of the models has details that cannot be used.');
    if (next.some((x) => x.id === m.id || (x.provider === m.provider && x.model === m.model))) throw new CatalogError(400, `${m.label} is in the list twice.`);
    next.push(m);
  }
  for (const b of before.models) if (!next.some((x) => x.id === b.id)) next.push({ ...b, enabled: false }); // nothing is deleted: history keeps its names
  const byId = (id) => next.find((m) => m.id === id);
  const recommended = typeof input.recommended === 'string' ? input.recommended : '';
  const fallback = typeof input.fallback === 'string' && input.fallback ? input.fallback : null;
  if (!byId(recommended)) throw new CatalogError(400, 'Choose the Recommended model from the list.');
  if (fallback && !byId(fallback)) throw new CatalogError(400, 'Choose a fallback model from the list.');
  if (fallback === recommended) throw new CatalogError(400, 'The fallback must be a different model from the Recommended one.');
  if (!byId(recommended).enabled) throw new CatalogError(400, 'The Recommended model must be switched on.');
  if (fallback && !byId(fallback).enabled) throw new CatalogError(400, 'The fallback model must be switched on.');
  if (!next.some((m) => m.enabled)) throw new CatalogError(400, 'At least one model must stay switched on.');
  // tested for real: the Recommended and the fallback, and every model that is newly switched on or newly added. One that fails is never saved.
  const mustTest = next.filter((m) => m.enabled && (m.id === recommended || m.id === fallback || !(known.get(m.id) && known.get(m.id).enabled)));
  for (const m of mustTest) if (!providerReady(m, env)) throw new CatalogError(400, `${m.label} is not set up on this server (its key is missing).`);
  const results = await Promise.all(mustTest.map(async (m) => ({ m, r: await test({ provider: m.provider, model: m.model }) })));
  for (const { m, r } of results) if (!r || !r.ok) throw new CatalogError(400, `${m.label} did not pass the test${r && r.error ? `: ${r.error}` : ''}. Nothing was changed.`);

  const value = { models: next.map((m) => { const v = { ...m }; delete v.builtin; return v; }), recommended, fallback };
  const { error } = await sb.from('app_settings').upsert({ key: CATALOG_KEY, value, updated_at: now(), updated_by: user.email }, { onConflict: 'key' });
  if (error) {
    const missing = /app_settings/i.test(error.message || '') && /(does not exist|schema cache|relation)/i.test(error.message || '');
    throw new CatalogError(502, missing ? 'The settings table is not in the database yet. Run the "app_settings" part of supabase/schema.sql in Supabase, then try again.' : 'The setting could not be saved.');
  }
  // the Activity trail: who, and what changed
  const changes = [];
  for (const m of next) {
    const o = known.get(m.id);
    if (!o) changes.push(`added ${m.label}`);
    else if (o.enabled !== m.enabled) changes.push(`${m.enabled ? 'switched on' : 'switched off'} ${m.label}`);
    else if (o.label !== m.label || o.desc !== m.desc || o.pin !== m.pin || o.pout !== m.pout) changes.push(`edited ${m.label}`);
  }
  await logEvent(sb, user.email, 'ai_model_change', byId(recommended).label, { from: before.recommended, to: recommended, fallback_from: before.fallback, fallback_to: fallback, changes });
  return { recommended, fallback };
}

export { SETTING_KEY };

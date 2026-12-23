// Which AI writes the answers of Ask the Brain. An admin picks a primary model and, if wanted, a fallback in Ask the Brain; the choice is kept in the
// app_settings table (key "ask_model") and is read again at the start of EVERY message, so a change applies from the next message on and never
// changes an answer that is already being written.
//
// Only the models in MODELS can be chosen: the list is fixed here, so an admin cannot send the library to a model nobody has reviewed. The same
// list drives the screen. With nothing saved (or a setting that cannot be read) the answer is written by gpt-oss-120b with no fallback, exactly as before.
//
// Material extraction (the browser's import) and the embeddings and online search are not part of this: they keep their own models.

import { logEvent } from '../accounts.js';

/* id: what is stored and shown in the trace. provider: which service answers. model: the name that service knows. */
export const MODELS = [
  { id: 'gpt-oss-120b', provider: 'groq', model: 'openai/gpt-oss-120b', label: 'GPT-OSS 120B', via: 'Groq' },
  { id: 'qwen3.8-27b', provider: 'groq', model: 'qwen/qwen3.8-27b', label: 'Qwen 3.8 27B', via: 'Groq' },
  { id: 'gemini-3.5-flash-lite', provider: 'gemini', model: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', via: 'Google' },
];
export const DEFAULT_CHOICE = Object.freeze({ primary: 'gpt-oss-120b', fallback: null });
export const SETTING_KEY = 'ask_model';

export const modelById = (id) => MODELS.find((m) => m.id === id) || null;

/* the Gemini key is the one the embeddings already use */
export const geminiKey = (env = process.env) => String(env.GEMINI_API_KEY || '').trim();

/* is the service behind a model set up on this server? (a key is present; whether it WORKS is what the test is for) */
export function providerReady(entry, env = process.env) {
  if (!entry) return false;
  if (entry.provider === 'gemini') return !!geminiKey(env);
  return ['GROQ_API_KEY', 'GROQ_API_KEY_2', 'GROQ_API_KEYS'].some((k) => String(env[k] || '').trim());
}

/* Whatever was stored -> a choice that is valid today: unknown ids fall back to the default, and a fallback equal to the primary is dropped. */
export function normalizeChoice(value, find = modelById) {
  const v = value && typeof value === 'object' ? value : {};
  const primary = find(v.primary) ? v.primary : DEFAULT_CHOICE.primary;
  const fallback = find(v.fallback) && v.fallback !== primary ? v.fallback : null;
  return { primary, fallback };
}

/* The current choice. NEVER throws: a missing table, a database problem or a damaged value all mean "use the default", so the Ask screen cannot be broken by this setting. */
export async function loadChoice(sb) {
  try {
    const { data, error } = await sb.from('app_settings').select('value').eq('key', SETTING_KEY).maybeSingle();
    if (error || !data) return { ...DEFAULT_CHOICE, source: 'default' };
    return { ...normalizeChoice(data.value), source: 'saved' };
  } catch {
    return { ...DEFAULT_CHOICE, source: 'default' };
  }
}

/* What the admin screen needs: the models with whether each one is set up, and the current choice. */
export async function describeChoice(sb, env = process.env) {
  const choice = await loadChoice(sb);
  return {
    choice: { primary: choice.primary, fallback: choice.fallback },
    source: choice.source,
    models: MODELS.map((m) => ({ id: m.id, label: m.label, via: m.via, ready: providerReady(m, env) })),
  };
}

export class SettingError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

/* Checks the request, then writes it. `test(id)` is the real call to a model ({ ok, error }); a model that fails it is never saved. */
export async function saveChoice(sb, user, input, { env = process.env, test, now = () => new Date().toISOString() } = {}) {
  const primary = input && typeof input.primary === 'string' ? input.primary : '';
  const fallback = input && typeof input.fallback === 'string' && input.fallback ? input.fallback : null;
  if (!modelById(primary)) throw new SettingError(400, 'Choose a model from the list.');
  if (fallback && !modelById(fallback)) throw new SettingError(400, 'Choose a fallback model from the list.');
  if (fallback && fallback === primary) throw new SettingError(400, 'The fallback must be a different model from the main one.');
  for (const id of [primary, fallback].filter(Boolean)) {
    const m = modelById(id);
    if (!providerReady(m, env)) throw new SettingError(400, `${m.label} is not set up on this server (its key is missing).`);
    const r = await test(id);
    if (!r || !r.ok) throw new SettingError(400, `${m.label} did not pass the test${r && r.error ? `: ${r.error}` : ''}. The setting was not changed.`);
  }
  const before = await loadChoice(sb);
  const { error } = await sb.from('app_settings').upsert({ key: SETTING_KEY, value: { primary, fallback }, updated_at: now(), updated_by: user.email }, { onConflict: 'key' });
  if (error) {
    const missing = /app_settings/i.test(error.message || '') && /(does not exist|schema cache|relation)/i.test(error.message || '');
    throw new SettingError(502, missing ? 'The settings table is not in the database yet. Run the "app_settings" part of supabase/schema.sql in Supabase, then try again.' : 'The setting could not be saved.');
  }
  await logEvent(sb, user.email, 'ai_model_change', modelById(primary).label, { from: before.primary, to: primary, fallback_from: before.fallback, fallback_to: fallback });
  return { primary, fallback };
}

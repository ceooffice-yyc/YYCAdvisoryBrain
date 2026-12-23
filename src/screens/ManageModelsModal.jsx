// "Manage models" (admins): which AI models exist for Ask the Brain, which are switched on, which one is Recommended and which one is the fallback.
// Only Groq and Gemini models can be added, and no keys are typed here: the keys stay on the server. A model that is new or newly switched on is tested for real
// before anything is saved (the server tests it again on Save), so a model that does not work can never be switched on. Nothing changes until the admin confirms.
// Downloaded only when an admin opens it (the picker loads it on demand).
import { Fragment, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../ui/Icon.jsx";
import { ModelIcon } from "../ui/ModelIcon.jsx";
import { BusyMark } from "../ui/BusyMark.jsx";
import { P } from "../theme.js";

/* the window's own styles: they travel with this file, so the first page does not carry them */
const STYLES = `
/* Manage models (admins) */
.yyc-mm { width: 900px; max-width: 100%; padding: 22px 24px; box-sizing: border-box; }
.yyc-mm-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-bottom: 10px; }
.yyc-mm-eyebrow { font-size: 11px; color: ${P.brandText}; font-weight: 750; letter-spacing: .08em; text-transform: uppercase; }
.yyc-mm-title { margin: 4px 0 0; font-size: 20px; color: ${P.title}; font-weight: 800; }
.yyc-mm-rule { font-size: 12.5px; line-height: 1.5; color: ${P.sub}; background: ${P.wash}; border: 1px solid ${P.line}; border-radius: 12px; padding: 9px 12px; margin-bottom: 12px; }
.yyc-mm-note { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 24px 4px; font-size: 13.5px; color: ${P.sub}; }
.yyc-mm-note-s { font-size: 12.5px; color: ${P.sub}; margin: 10px 0 8px; }
.yyc-mm-table { width: 100%; border-collapse: separate; border-spacing: 0 8px; font-size: 13px; }
.yyc-mm-table th { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: ${P.faint}; text-align: left; font-weight: 750; padding: 0 8px; }
.yyc-mm-table td { background: ${P.card}; border-top: 1px solid ${P.line}; border-bottom: 1px solid ${P.line}; padding: 10px 8px; vertical-align: middle; }
.yyc-mm-table td:first-child { border-left: 1px solid ${P.line}; border-radius: 12px 0 0 12px; padding-left: 10px; }
.yyc-mm-table td:last-child { border-right: 1px solid ${P.line}; border-radius: 0 12px 12px 0; }
.yyc-mm-table tr.is-off td { opacity: .62; }
.yyc-mm-table tr.yyc-mm-editrow td { border: 1px solid ${P.line}; border-radius: 12px; opacity: 1; background: ${P.wash}; }
.yyc-mm-testcell { min-width: 120px; }
.yyc-mm-name { display: flex; gap: 10px; align-items: center; min-width: 170px; }
.yyc-mm-n { font-weight: 750; }
.yyc-mm-s { font-size: 12px; color: ${P.sub}; }
.yyc-mm-warn { color: ${P.redText}; font-weight: 650; font-size: 12.5px; }
.yyc-mm-sw { position: relative; width: 42px; height: 24px; border-radius: 999px; border: 0; background: ${P.lineDark}; flex: none; cursor: pointer; transition: background .15s; }
.yyc-mm-sw::after { content: ""; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: ${P.card}; transition: transform .15s; box-shadow: 0 1px 3px rgba(0,0,0,.3); }
.yyc-mm-sw[aria-checked="true"] { background: ${P.brandFill}; }
.yyc-mm-sw[aria-checked="true"]::after { transform: translateX(18px); }
.yyc-mm-sw:disabled { opacity: .5; cursor: not-allowed; }
.yyc-mm-sw:focus-visible, .yyc-mm-pill:focus-visible, .yyc-mm-btn:focus-visible { outline: none; box-shadow: ${P.focus}; }
.yyc-mm-pill { display: inline-flex; align-items: center; min-height: 30px; padding: 0 11px; border-radius: 999px; border: 1.5px solid ${P.lineDark}; background: ${P.card}; color: ${P.ink}; font-family: inherit; font-size: 12.5px; font-weight: 650; cursor: pointer; }
.yyc-mm-pill[aria-checked="true"] { background: ${P.brandFill}; border-color: ${P.brandFill}; color: var(--on-brand, #fff); }
.yyc-mm-pill:disabled { opacity: .45; cursor: not-allowed; }
.yyc-mm-btn { min-height: 32px; padding: 0 12px; border-radius: 10px; border: 1px solid ${P.lineDark}; background: ${P.card}; color: ${P.ink}; font-family: inherit; font-size: 12.5px; font-weight: 650; cursor: pointer; margin-right: 6px; }
.yyc-mm-btn:disabled { opacity: .55; cursor: not-allowed; }
.yyc-mm-edit, .yyc-mm-fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 10px; }
.yyc-mm-edit label, .yyc-mm-fields label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; font-weight: 700; color: ${P.ink}; }
.yyc-mm-edit .yyc-input, .yyc-mm-fields .yyc-input { width: 100%; min-height: 38px; }
.yyc-mm-add { margin-top: 8px; border: 1.5px dashed ${P.lineDark}; border-radius: 14px; padding: 14px; }
.yyc-mm-addh { font-size: 14px; font-weight: 750; margin-bottom: 10px; }
.yyc-mm-addact { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 6px; }
.yyc-mm-addbtn { margin-top: 4px; }
.yyc-mm-foot { flex: none; display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; padding-top: 12px; border-top: 1px solid ${P.line}; margin-top: 8px; }
.yyc-mm-status { font-size: 12.5px; color: ${P.sub}; }
.yyc-mm-acts { display: flex; gap: 8px; }
.yyc-mm-cards { display: flex; flex-direction: column; gap: 10px; }
.yyc-mm-card { border: 1px solid ${P.line}; border-radius: 14px; padding: 12px; display: flex; flex-direction: column; gap: 10px; }
.yyc-mm-card.is-off { opacity: .8; }
.yyc-mm-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; justify-content: space-between; }
.yyc-mm-pills { display: inline-flex; gap: 6px; flex-wrap: wrap; }
.yyc-mm-price { font-size: 12px; color: ${P.sub}; }
@media (max-width: 599px) { .yyc-mm { width: 100%; height: 100dvh; max-height: 100dvh; border-radius: 0; padding: 16px 14px; } .yyc-mm-pill, .yyc-mm-btn { min-height: 44px; } .yyc-mm-sw { width: 48px; height: 28px; } .yyc-mm-sw::after { width: 22px; height: 22px; } .yyc-mm-sw[aria-checked="true"]::after { transform: translateX(20px); } }
`;

const EMPTY_ADD = { provider: "groq", model: "", label: "", desc: "", pin: "", pout: "" };
const money = (m) => (m.pin == null && m.pout == null ? "Prices not set" : `$${Number(m.pin ?? 0).toFixed(2)} in / $${Number(m.pout ?? 0).toFixed(2)} out`);
const toDraft = (view) => ({ models: view.models.map((m, i) => ({ ...m, key: m.id || `m${i}` })), recommended: view.recommended, fallback: view.fallback || "" });
const plain = (d) => JSON.stringify([d.models.map((m) => { const r = { ...m }; delete r.key; delete r.ready; return r; }), d.recommended, d.fallback]);
const sameDraft = (a, b) => plain(a) === plain(b);
const numberOrNull = (v) => { const s = String(v ?? "").trim(); if (!s) return null; const n = Number(s); return Number.isFinite(n) && n >= 0 ? n : NaN; };

function useNarrow() {
  const q = "(max-width: 599px)";
  const [on, setOn] = useState(() => !!(window.matchMedia && window.matchMedia(q).matches));
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const mq = window.matchMedia(q); const f = () => setOn(mq.matches);
    mq.addEventListener ? mq.addEventListener("change", f) : mq.addListener(f);
    return () => { mq.removeEventListener ? mq.removeEventListener("change", f) : mq.removeListener(f); };
  }, []);
  return on;
}

export function ManageModelsModal({ flash, onClose, onSaved }) {
  const narrow = useNarrow();
  const [state, setState] = useState("loading"); // loading | ready | failed
  const [orig, setOrig] = useState(null);
  const [draft, setDraft] = useState(null);
  const [tests, setTests] = useState({}); // row key -> "running" | { ok, ms, error }
  const [editing, setEditing] = useState("");
  const [add, setAdd] = useState(null);   // the "Add a model" form, or null
  const [addTest, setAddTest] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");
  const live = useRef(true);
  const first = useRef(null);

  const load = async () => {
    setState("loading");
    try {
      const view = await window.db.aiModelAdminGet();
      if (!live.current) return;
      if (!view || !Array.isArray(view.models)) throw new Error("bad reply");
      const d = toDraft(view); setOrig(d); setDraft(d); setState("ready");
    } catch { if (live.current) setState("failed"); }
  };
  useEffect(() => { live.current = true; load(); return () => { live.current = false; }; }, []);
  useEffect(() => { if (state === "ready") first.current?.focus(); }, [state]);
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape" && !saving) { e.stopPropagation(); onClose(); } };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [saving, onClose]);

  const changed = !!draft && !!orig && !sameDraft(draft, orig);
  const patch = (key, p) => { setDraft((d) => ({ ...d, models: d.models.map((m) => (m.key === key ? { ...m, ...p } : m)) })); setConfirming(false); setProblem(""); };
  const enabledCount = draft ? draft.models.filter((m) => m.enabled).length : 0;

  const toggle = (m) => {
    if (m.enabled) {
      if (m.id === draft.recommended || m.id === draft.fallback) { flash("The Recommended and fallback models must stay on. Choose another first.", "error"); return; }
      if (enabledCount <= 1) { flash("At least one model must stay on.", "error"); return; }
    } else if (!m.ready) { flash(`${m.label} is not set up on this server: its key is missing.`, "error"); return; }
    patch(m.key, { enabled: !m.enabled });
  };
  const setRecommended = (m) => { setDraft((d) => ({ ...d, recommended: m.id, fallback: d.fallback === m.id ? "" : d.fallback })); setConfirming(false); setProblem(""); };
  const setFallback = (m) => { setDraft((d) => ({ ...d, fallback: d.fallback === m.id ? "" : m.id })); setConfirming(false); setProblem(""); };

  const runTest = async (m) => {
    setTests((t) => ({ ...t, [m.key]: "running" }));
    try { const r = await window.db.aiModelTest(m.isNew ? { provider: m.provider, model: m.model } : { id: m.id }); setTests((t) => ({ ...t, [m.key]: r })); }
    catch (e) { setTests((t) => ({ ...t, [m.key]: { ok: false, error: (e && e.message) || "the test could not run" } })); }
  };
  const testAdd = async () => {
    setAddTest("running");
    try { setAddTest(await window.db.aiModelTest({ provider: add.provider, model: add.model.trim() })); }
    catch (e) { setAddTest({ ok: false, error: (e && e.message) || "the test could not run" }); }
  };
  const addProblem = () => {
    if (!add) return "";
    if (!/^[A-Za-z0-9][A-Za-z0-9._/:-]{0,99}$/.test(add.model.trim())) return add.model.trim() ? "The model ID has characters that are not allowed." : "Enter the model ID.";
    if (draft.models.some((m) => m.provider === add.provider && m.model === add.model.trim())) return "That model is already in the list.";
    if ([add.pin, add.pout].some((v) => Number.isNaN(numberOrNull(v)))) return "Prices must be numbers.";
    return "";
  };
  const addModel = () => {
    const id = add.model.trim();
    setDraft((d) => ({ ...d, models: [...d.models, { key: `new${Date.now()}`, isNew: true, id: "", provider: add.provider, model: id, label: add.label.trim() || id, desc: add.desc.trim(), enabled: false, pin: numberOrNull(add.pin), pout: numberOrNull(add.pout), ready: true, via: add.provider === "gemini" ? "Google" : "Groq", google: add.provider === "gemini" }] }));
    setAdd(null); setAddTest(null); setConfirming(false);
  };

  const save = async () => {
    setSaving(true); setProblem("");
    try {
      const out = await window.db.aiModelSave({
        models: draft.models.map((m) => ({ ...(m.isNew ? {} : { id: m.id }), provider: m.provider, model: m.model, label: m.label, desc: m.desc, enabled: m.enabled, pin: m.pin, pout: m.pout })),
        recommended: draft.recommended, fallback: draft.fallback || null,
      });
      if (!out || !Array.isArray(out.models)) throw new Error("bad reply");
      const d = toDraft(out); setOrig(d); setDraft(d); setTests({}); setConfirming(false);
      if (onSaved) onSaved();
      flash("Saved. Everyone gets this from their next message.");
      onClose();
    } catch (e) { setProblem((e && e.message) || "The list could not be saved."); setConfirming(false); }
    setSaving(false);
  };

  const Result = ({ r }) => {
    if (!r) return null;
    if (r === "running") return <span className="yyc-mp-res" role="status"><BusyMark /> Testing…</span>;
    return r.ok
      ? <span className="yyc-mp-res is-ok" role="status"><Icon name="checkCircle" size={13} /> Works ({(r.ms / 1000).toFixed(1)} s)</span>
      : <span className="yyc-mp-res is-bad" role="status"><Icon name="alert" size={13} /> Failed: {r.error}</span>;
  };

  const rowParts = (m) => {
    const recommended = m.id === draft.recommended; const fallback = m.id === draft.fallback;
    const saved = !m.isNew;
    return {
      on: <button type="button" className="yyc-mm-sw" role="switch" aria-checked={m.enabled} aria-label={`${m.label} switched on`} disabled={m.isNew} title={m.isNew ? "Save first, then switch it on (it is tested when you do)." : undefined} onClick={() => toggle(m)} />,
      rec: <button type="button" className="yyc-mm-pill" role="radio" aria-checked={recommended} aria-label={`${m.label} is the Recommended model`} disabled={!m.enabled || !saved} onClick={() => setRecommended(m)}>Recommended</button>,
      fb: <button type="button" className="yyc-mm-pill" role="radio" aria-checked={fallback} aria-label={`${m.label} is the fallback model`} disabled={!m.enabled || !saved || recommended} onClick={() => setFallback(m)}>Fallback</button>,
      test: <><button type="button" className="yyc-mm-btn" disabled={tests[m.key] === "running"} onClick={() => runTest(m)} aria-label={`Test ${m.label}`}>Test</button><Result r={tests[m.key]} /></>,
      edit: <button type="button" className="yyc-mm-btn" aria-expanded={editing === m.key} onClick={() => setEditing(editing === m.key ? "" : m.key)} aria-label={`Edit ${m.label}`}>Edit</button>,
      name: <div className="yyc-mm-name"><ModelIcon model={m} size={18} framed /><div><div className="yyc-mm-n">{m.label}</div><div className="yyc-mm-s">{m.via}{m.ready === false ? <> · <span className="yyc-mm-warn">key missing on the server</span></> : ""}{m.isNew ? " · new, switched off" : ""}</div></div></div>,
    };
  };
  const editor = (m) => (
    <div className="yyc-mm-edit">
      <label>Name users see<input className="yyc-input" value={m.label} maxLength={60} onChange={(e) => patch(m.key, { label: e.target.value })} /></label>
      <label>One-line description<input className="yyc-input" value={m.desc} maxLength={80} onChange={(e) => patch(m.key, { desc: e.target.value })} /></label>
      <label>Price in ($ per 1M tokens)<input className="yyc-input" inputMode="decimal" defaultValue={m.pin ?? ""} onChange={(e) => { const n = numberOrNull(e.target.value); patch(m.key, { pin: Number.isNaN(n) ? m.pin : n }); }} /></label>
      <label>Price out ($ per 1M tokens)<input className="yyc-input" inputMode="decimal" defaultValue={m.pout ?? ""} onChange={(e) => { const n = numberOrNull(e.target.value); patch(m.key, { pout: Number.isNaN(n) ? m.pout : n }); }} /></label>
    </div>
  );

  let body;
  if (state === "loading") body = <div className="yyc-mm-note" role="status"><BusyMark /> Loading the model list…</div>;
  else if (state === "failed") body = <div className="yyc-mm-note" role="alert">The model list could not be loaded. Nothing was changed. <button type="button" className="yyc-btn-secondary" onClick={load}>Try again</button></div>;
  else {
    body = (
      <>
        <div className="yyc-mm-rule"><b>Rules:</b> the Recommended model is the one everyone gets until they choose another, and it carries the Recommended tag in the picker. The fallback answers one message when the chosen model cannot. They must be different models, both must be switched on, and at least one model is always on. Keys are never typed here: they stay on the server.</div>
        {narrow ? (
          <div className="yyc-mm-cards">
            {draft.models.map((m) => { const p = rowParts(m); return (
              <div key={m.key} className={`yyc-mm-card${m.enabled ? "" : " is-off"}`}>
                <div className="yyc-mm-row">{p.name}{p.on}</div>
                <div className="yyc-mm-row"><span className="yyc-mm-pills">{p.rec}{p.fb}</span></div>
                <div className="yyc-mm-row"><span className="yyc-mm-price">{money(m)} per 1M tokens</span></div>
                <div className="yyc-mm-row"><span>{p.test}</span>{p.edit}</div>
                {editing === m.key && editor(m)}
              </div>
            ); })}
          </div>
        ) : (
          <table className="yyc-mm-table">
            <thead><tr><th scope="col">Model</th><th scope="col">On</th><th scope="col">Recommended</th><th scope="col">Fallback</th><th scope="col">Price per 1M tokens</th><th scope="col">Test</th><th scope="col"><span className="yyc-sr">Edit</span></th></tr></thead>
            <tbody>
              {draft.models.map((m) => { const p = rowParts(m); return (
                <Fragment key={m.key}><tr className={m.enabled ? "" : "is-off"}><td>{p.name}</td><td>{p.on}</td><td>{p.rec}</td><td>{p.fb}</td><td>{money(m)}</td><td className="yyc-mm-testcell">{p.test}</td><td>{p.edit}</td></tr>
                  {editing === m.key && <tr className="yyc-mm-editrow"><td colSpan={7}>{editor(m)}</td></tr>}</Fragment>
              ); })}
            </tbody>
          </table>
        )}
        {add ? (
          <div className="yyc-mm-add" role="group" aria-label="Add a model">
            <div className="yyc-mm-addh">Add a model</div>
            <div className="yyc-mm-fields">
              <label>Provider<select className="yyc-input" value={add.provider} onChange={(e) => { setAdd({ ...add, provider: e.target.value }); setAddTest(null); }}><option value="groq">Groq</option><option value="gemini">Gemini</option></select></label>
              <label>Model ID<input className="yyc-input" value={add.model} placeholder="as the provider names it" maxLength={100} onChange={(e) => { setAdd({ ...add, model: e.target.value }); setAddTest(null); }} /></label>
              <label>Name users see<input className="yyc-input" value={add.label} maxLength={60} onChange={(e) => setAdd({ ...add, label: e.target.value })} /></label>
              <label>One-line description<input className="yyc-input" value={add.desc} maxLength={80} placeholder="Plain words, about 4 words" onChange={(e) => setAdd({ ...add, desc: e.target.value })} /></label>
              <label>Price in ($ per 1M tokens)<input className="yyc-input" inputMode="decimal" value={add.pin} onChange={(e) => setAdd({ ...add, pin: e.target.value })} /></label>
              <label>Price out ($ per 1M tokens)<input className="yyc-input" inputMode="decimal" value={add.pout} onChange={(e) => setAdd({ ...add, pout: e.target.value })} /></label>
            </div>
            <div className="yyc-mm-note-s">No keys here. The model is added switched off, and only after this Test passes.</div>
            {addProblem() && add.model.trim() && <div className="yyc-mm-warn" role="alert">{addProblem()}</div>}
            <div className="yyc-mm-addact">
              <button type="button" className="yyc-btn-secondary" disabled={!!addProblem() || addTest === "running"} onClick={testAdd}>Test this model</button>
              <Result r={addTest} />
              <button type="button" className="yyc-btn-primary" disabled={!!addProblem() || !(addTest && addTest.ok)} onClick={addModel}>Add (switched off)</button>
              <button type="button" className="yyc-btn-secondary" onClick={() => { setAdd(null); setAddTest(null); }}>Cancel</button>
            </div>
          </div>
        ) : <button type="button" className="yyc-btn-secondary yyc-mm-addbtn" onClick={() => setAdd({ ...EMPTY_ADD })}><Icon name="plus" size={14} /> Add a model</button>}
        {problem && <div className="yyc-mp-problem" role="alert">{problem}</div>}
      </>
    );
  }

  return createPortal(
    <div className="yyc-modal-backdrop" onClick={() => !saving && !changed && onClose()}>
      <style>{STYLES}</style>
      <div className="yyc-modal yyc-modal-fixed yyc-mm" role="dialog" aria-modal="true" aria-label="Manage AI models" onClick={(e) => e.stopPropagation()}>
        <div className="yyc-mm-top">
          <div>
            <div className="yyc-mm-eyebrow">Admin settings</div>
            <h2 className="yyc-mm-title">Manage AI models</h2>
          </div>
          <button ref={first} type="button" className="yyc-icon-btn" onClick={onClose} disabled={saving} aria-label="Close"><Icon name="close" size={13} /></button>
        </div>
        <div className="yyc-modal-scroll">{body}</div>
        <div className="yyc-mm-foot">
          {confirming ? (
            <div className="yyc-mp-confirm" role="group" aria-label="Confirm the change">
              <div className="yyc-mp-ask">Change the models for <b>all users</b>? A model that is switched off stops from the next message. The change goes on the Activity trail.</div>
              <div className="yyc-mp-actions">
                <button type="button" className="yyc-btn-secondary" onClick={() => setConfirming(false)} disabled={saving}>Cancel</button>
                <button type="button" className="yyc-btn-primary" onClick={save} disabled={saving} aria-busy={saving}><span className="yyc-stable"><span className={saving ? "is-off" : ""}>Yes, change it</span><span className={"yyc-stable-busy" + (saving ? "" : " is-off")}><BusyMark />Saving…</span></span></button>
              </div>
            </div>
          ) : (
            <>
              <span className="yyc-mm-status" role="status">{changed ? "You have unsaved changes." : state === "ready" ? "No changes yet." : ""}</span>
              <span className="yyc-mm-acts">
                <button type="button" className="yyc-btn-secondary" onClick={onClose}>Close</button>
                <button type="button" className="yyc-btn-primary" disabled={!changed || state !== "ready"} onClick={() => setConfirming(true)}>Save changes…</button>
              </span>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

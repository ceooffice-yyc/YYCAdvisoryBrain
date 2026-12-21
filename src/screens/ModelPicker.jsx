// The AI model of Ask the Brain: an admin-only chip at the top right of the screen (beside Clear chat) that opens a small panel to choose the main model and a fallback.
// The choice is shared by EVERY user and is read again at the start of each message (server/ask/models.js), so a change never touches an answer that is being written.
// Nothing is saved until the models pass a real test (the server runs it again on Save) and the admin confirms.
import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "../ui/Icon.jsx";
import { BusyMark } from "../ui/BusyMark.jsx";

export function ModelPicker({ flash }) {
  const [state, setState] = useState(null); // { choice, models } from the server (null while loading or when it cannot be read)
  const [open, setOpen] = useState(false);
  const [primary, setPrimary] = useState("");
  const [fallback, setFallback] = useState("");
  const [tests, setTests] = useState({}); // model id -> { ok, ms, error } | "running"
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");
  const wrap = useRef(null);
  const btn = useRef(null);
  const titleId = useId();

  const adopt = (out) => { if (!out || !out.choice || !Array.isArray(out.models)) return; setState(out); setPrimary(out.choice.primary); setFallback(out.choice.fallback || ""); };
  useEffect(() => {
    let on = true;
    window.db.aiModelGet().then((out) => { if (on) adopt(out); }).catch(() => {});
    return () => { on = false; };
  }, []);

  const close = (back = true) => { setOpen(false); setConfirming(false); setProblem(""); if (back) btn.current?.focus(); };
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    const onDown = (e) => { if (wrap.current && !wrap.current.contains(e.target)) close(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onDown); };
  }, [open]);

  if (!state) return null;
  const label = (id) => (state.models.find((m) => m.id === id) || {}).label || id;
  const current = label(state.choice.primary);
  const same = primary && primary === fallback;
  const unchanged = primary === state.choice.primary && (fallback || "") === (state.choice.fallback || "");

  const runTest = async (id) => {
    setTests((t) => ({ ...t, [id]: "running" }));
    try { const r = await window.db.aiModelTest(id); setTests((t) => ({ ...t, [id]: r })); }
    catch (e) { setTests((t) => ({ ...t, [id]: { ok: false, error: e.message || "the test could not run" } })); }
  };
  const testAll = () => { setProblem(""); [primary, fallback].filter(Boolean).forEach(runTest); };
  const save = async () => {
    setSaving(true); setProblem("");
    try {
      adopt(await window.db.aiModelSet(primary, fallback || null));
      setTests({}); close();
      flash && flash(`Ask the Brain now answers with ${label(primary)}, from the next message.`);
    } catch (e) { setProblem(e.message || "The setting could not be saved."); setConfirming(false); }
    setSaving(false);
  };

  const Result = ({ id }) => {
    const r = tests[id];
    if (!id || !r) return null;
    if (r === "running") return <span className="yyc-mp-res" role="status"><BusyMark /> Testing…</span>;
    return r.ok
      ? <span className="yyc-mp-res is-ok" role="status"><Icon name="checkCircle" size={13} /> Works ({(r.ms / 1000).toFixed(1)} s)</span>
      : <span className="yyc-mp-res is-bad" role="status"><Icon name="alert" size={13} /> Failed: {r.error}</span>;
  };

  return (
    <div className="yyc-mp" ref={wrap}>
      <button ref={btn} type="button" className="yyc-mp-chip" aria-haspopup="dialog" aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}>
        <Icon name="sliders" size={14} />
        <span className="yyc-mp-chip-text"><span className="yyc-mp-chip-k">Model</span> {current}</span>
      </button>
      {open && (
        <div className="yyc-mp-panel" role="dialog" aria-labelledby={titleId}>
          <div id={titleId} className="yyc-mp-title">AI model for Ask the Brain</div>
          <p className="yyc-mp-note">This changes the answers for everyone, from the next message. A message already being written keeps its model.</p>

          <label className="yyc-mp-label" htmlFor="mp-primary">Main model</label>
          <select id="mp-primary" className="yyc-input" value={primary} onChange={(e) => { setPrimary(e.target.value); setConfirming(false); setProblem(""); if (e.target.value === fallback) setFallback(""); }}>
            {state.models.map((m) => <option key={m.id} value={m.id} disabled={!m.ready}>{m.label} ({m.via}){m.ready ? "" : " - not set up"}</option>)}
          </select>
          <div className="yyc-mp-line"><Result id={primary} /></div>

          <label className="yyc-mp-label" htmlFor="mp-fallback">Fallback model</label>
          <div id="mp-fallback-hint" className="yyc-mp-opt">Used for one message, if the main model cannot answer it.</div>
          <select id="mp-fallback" aria-describedby="mp-fallback-hint" className="yyc-input" value={fallback} onChange={(e) => { setFallback(e.target.value); setConfirming(false); setProblem(""); }}>
            <option value="">None</option>
            {state.models.filter((m) => m.id !== primary).map((m) => <option key={m.id} value={m.id} disabled={!m.ready}>{m.label} ({m.via}){m.ready ? "" : " - not set up"}</option>)}
          </select>
          <div className="yyc-mp-line"><Result id={fallback} /></div>

          {problem && <div className="yyc-mp-problem" role="alert">{problem}</div>}
          {confirming ? (
            <div className="yyc-mp-confirm" role="group" aria-label="Confirm the change">
              <div className="yyc-mp-ask">Change the model for all users to <b>{label(primary)}</b>{fallback ? <>, with <b>{label(fallback)}</b> as fallback</> : null}?</div>
              <div className="yyc-mp-actions">
                <button type="button" className="yyc-btn-secondary" onClick={() => setConfirming(false)} disabled={saving}>Cancel</button>
                <button type="button" className="yyc-btn-primary" onClick={save} disabled={saving} aria-busy={saving}><span className="yyc-stable"><span className={saving ? "is-off" : ""}>Yes, change it</span><span className={"yyc-stable-busy" + (saving ? "" : " is-off")}><BusyMark />Saving…</span></span></button>
              </div>
            </div>
          ) : (
            <div className="yyc-mp-actions">
              <button type="button" className="yyc-btn-secondary" onClick={testAll} disabled={same || Object.values(tests).includes("running")}>Test</button>
              <button type="button" className="yyc-btn-primary" onClick={() => setConfirming(true)} disabled={same || unchanged}>Save…</button>
            </div>
          )}
          {same && <div className="yyc-mp-problem" role="alert">The fallback must be a different model from the main one.</div>}
        </div>
      )}
    </div>
  );
}

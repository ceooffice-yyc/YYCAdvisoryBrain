// Editing a person's full name. One form, used in two places: the "Edit name" dialog an admin opens for someone in Users, and the "Edit name" step inside your own profile.
// The caller does the saving (onSave returns a promise); this only checks what was typed and shows why a save failed.
import { useEffect, useId, useState } from "react";
import { BusyMark } from "./BusyMark.jsx";
import { P } from "../theme.js";
import { Icon } from "./Icon.jsx";

const NAME_MAX = 120;
/* what was typed -> the name to save (one line, single spaces), or { error } */
function tidyName(raw) {
  const nm = String(raw == null ? "" : raw).trim().replace(/\s+/g, " ");
  if (!nm) return { error: "Enter a name." };
  if (nm.length > NAME_MAX) return { error: `Use ${NAME_MAX} characters or fewer.` };
  return { name: nm };
}

export function NameForm({ value = "", label = "Full name", hint = "", saveLabel = "Save name", onSave, onCancel }) {
  const [name, setName] = useState(value);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const id = useId();
  const submit = async (e) => {
    e.preventDefault();
    const t = tidyName(name);
    if (t.error) { setErr(t.error); return; }
    setBusy(true); setErr("");
    try { await onSave(t.name); } // the caller closes this form when it worked
    catch (ex) { setErr(String((ex && ex.message) || "The name could not be saved.")); setBusy(false); }
  };
  return (
    <form onSubmit={submit}>
      <label htmlFor={id} style={{ fontSize: 12, fontWeight: 700, color: P.sub }}>{label}</label>
      <input id={id} className="yyc-input" type="text" autoComplete="name" autoFocus disabled={busy} value={name} onChange={(e) => { setName(e.target.value); setErr(""); }} style={{ margin: "5px 0 6px" }} />
      {hint && <div style={{ fontSize: 12, color: P.faint, lineHeight: 1.5 }}>{hint}</div>}
      {err && <div role="alert" style={{ color: P.redText, fontSize: 13, fontWeight: 600, marginTop: 10, lineHeight: 1.5 }}>{err}</div>}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 16 }}>
        <button type="button" className="yyc-btn-secondary" disabled={busy} onClick={onCancel}>Cancel</button>
        <button type="submit" className="yyc-btn-primary" disabled={busy} aria-busy={busy || undefined}>{busy && <BusyMark />}{busy ? "Saving…" : saveLabel}</button>
      </div>
    </form>
  );
}

/* The admin's dialog: give or change the name of one person. */
export function NameModal({ email, value, onSave, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="yyc-modal-backdrop" onClick={onClose}>
      <div className="yyc-modal" role="dialog" aria-modal="true" aria-label={`Name for ${email}`} style={{ width: 420, maxWidth: "94vw", padding: 24 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 16 }}>
          <div style={{ width: 38, height: 38, borderRadius: 10, background: P.brandSoft, color: P.brandText, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Icon name="pencil" size={18} /></div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 15.5, fontWeight: 750 }}>Name for this person</div>
            <div style={{ fontSize: 12.5, color: P.sub, overflowWrap: "anywhere" }}>{email}</div>
          </div>
        </div>
        <NameForm value={value} hint="This is the name shown in the people list, the Activity log and their profile. They can change it themselves." onSave={async (nm) => { await onSave(nm); onClose(); }} onCancel={onClose} />
      </div>
    </div>
  );
}

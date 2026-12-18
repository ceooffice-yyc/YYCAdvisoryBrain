// "Create account" pop-up (Users screen). The pop-up is the confirmation: pressing its button creates the account (or sends the invite) at once.
// An error is shown as a toast by the screen and the pop-up stays open, so the email can be corrected.
import { useEffect, useState } from "react";
import { BusyMark } from "../ui/BusyMark.jsx";

export function CreateAccountModal({ emailInvites, onSubmit, onClose }) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState("viewer");
  const [method, setMethod] = useState(emailInvites ? "invite" : "password");
  const [busy, setBusy] = useState(false);

  useEffect(() => { // Escape closes it (not while it is working)
    const onKey = (e) => { if (e.key === "Escape" && !busy) onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const submit = async (e) => {
    e.preventDefault();
    if (busy || !email.trim()) return;
    setBusy(true);
    const ok = await onSubmit({ email: email.trim(), name: name.trim(), role, method });
    if (!ok) setBusy(false); // on success the screen closes this pop-up
  };
  const invite = method === "invite";
  const radio = (group, value, current, set, title, text) => (
    <label className={`yyc-opt ${current === value ? "is-on" : ""}`}>
      <input type="radio" name={group} value={value} checked={current === value} onChange={() => set(value)} />
      <span><b>{title}</b><small>{text}</small></span>
    </label>
  );

  return (
    <div className="yyc-modal-backdrop" onClick={() => { if (!busy) onClose(); }}>
      <div className="yyc-modal yyc-create" role="dialog" aria-modal="true" aria-labelledby="create-title" onClick={(e) => e.stopPropagation()}>
        <form onSubmit={submit} noValidate>
        <h2 id="create-title" className="yyc-create-title">Create an account</h2>
        <p className="yyc-create-sub">Nobody can register on their own. The person can use the library as soon as their account exists.</p>

        <label className="yyc-create-field"><span>Email <i aria-hidden="true">*</i></span>
          <input className="yyc-input" type="email" autoFocus autoComplete="off" placeholder="name@company.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="yyc-create-field"><span>Name <em>(optional)</em></span>
          <input className="yyc-input" type="text" autoComplete="off" placeholder="e.g. Amira Tan" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
          <small>Shown in the Activity table. Leave it empty if you do not know it.</small>
        </label>

        <fieldset className="yyc-create-group"><legend>Role</legend>
          <div className="yyc-opt-group">
            {radio("role", "viewer", role, setRole, "Viewer", "Reads the library and asks questions.")}
            {radio("role", "editor", role, setRole, "Editor", "Also adds and edits materials, manages lever categories and reads the Gap Log.")}
            {radio("role", "admin", role, setRole, "Admin", "Everything an editor can do, and also manages people, backups and the search index.")}
          </div>
        </fieldset>

        {emailInvites && (
          <fieldset className="yyc-create-group"><legend>How they get in</legend>
            <div className="yyc-opt-group">
              {radio("method", "invite", method, setMethod, "Send an invite email", "They open a link and choose a password.")}
              {radio("method", "password", method, setMethod, "Temporary password", "You hand it over yourself.")}
            </div>
          </fieldset>
        )}
        <p className="yyc-create-note">
          {invite ? "An email with a link to set a password is sent to them." : "You are shown a one-time temporary password to give them. They must choose their own at first sign-in."}
          {role === "admin" ? " As an admin they can add, edit and delete library content and manage people." : role === "editor" ? " As an editor they can add, edit and delete library content, but cannot manage people." : ""}
        </p>

        <div className="yyc-create-actions">
          <button type="button" className="yyc-btn-secondary" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="yyc-btn-primary" disabled={busy || !email.trim()} aria-busy={busy || undefined}>{busy && <BusyMark />}{busy ? "Working…" : invite ? "Send invite" : "Create account"}</button>
        </div>
        </form>
      </div>
    </div>
  );
}

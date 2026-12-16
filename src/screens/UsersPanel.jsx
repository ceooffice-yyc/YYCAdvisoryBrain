// The Users screen (admins): requests, accounts, activity.
// Split out of src/App.jsx (PERF-02): the code is unchanged, only moved.
import { useCallback, useEffect, useState } from "react";
import { P, S } from "../theme.js";
import { SkeletonPage } from "../ui/Skeleton.jsx";
import { Icon } from "../ui/Icon.jsx";
import { ActivityTable } from "./ActivityTable.jsx";
import { CreateAccountModal } from "./CreateAccountModal.jsx";

/* Admin: who can use the library. Nobody registers on their own: people ask for access, an admin approves, and the account is created either
   with an emailed link (EMAIL_INVITES=on) or with a one-time temporary password that the admin hands over (the default, no email needed). */

/* The temporary password is shown ONCE, here. It is not stored anywhere the admin can look it up again. */
function TempPasswordModal({ info, onClose }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(info.password); setCopied(true); } catch { setCopied(false); } };
  return (
    <div className="yyc-modal-backdrop">
      <div className="yyc-modal" role="dialog" aria-modal="true" aria-label="Temporary password" style={{ width: 470, maxWidth: "94vw", padding: 24 }}>
        <div style={{ fontSize: 15.5, fontWeight: 750, marginBottom: 6 }}>Give this to {info.email}</div>
        <div style={{ fontSize: 13.5, lineHeight: 1.55, marginBottom: 12 }}>This temporary password is shown only once. Pass it on privately (not in a group chat). They must choose their own password the first time they sign in.</div>
        <div style={{ fontFamily: "ui-monospace, Menlo, Consolas, monospace", fontSize: 18, fontWeight: 700, letterSpacing: "0.04em", padding: "12px 14px", background: P.wash, border: `1px solid ${P.line}`, borderRadius: 10, wordBreak: "break-all", userSelect: "all" }}>{info.password}</div>
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 16 }}>
          <button className="yyc-btn-secondary" onClick={copy}>{copied ? "Copied" : "Copy"}</button>
          <button className="yyc-btn-primary" onClick={onClose} autoFocus>I have passed it on</button>
        </div>
      </div>
    </div>
  );
}

export function UsersPanel({ flash, setConfirm }) {
  const [users, setUsers] = useState(null);
  const [emailInvites, setEmailInvites] = useState(false); // true when the server sends invite / reset emails
  const [reqs, setReqs] = useState([]);
  const [schemaMissing, setSchemaMissing] = useState(false); // the database is missing the latest schema.sql
  const [trail, setTrail] = useState({ events: [], retentionDays: 0 }); // the Activity table's entries, and how long they are kept
  const [err, setErr] = useState("");
  useEffect(() => { if (err) flash(err, "error"); }, [err, flash]); // errors appear as a toast, wherever the person has scrolled to
  const [creating, setCreating] = useState(false); // the "Create account" pop-up
  const [tab, setTab] = useState("people"); // people | requests | activity
  const [reqRole, setReqRole] = useState({}); // request id -> the role chosen when approving
  const [shown, setShown] = useState(null); // { email, password }: a temporary password to hand over
  const meId = window.storage?.user?.id;

  const load = useCallback(async () => {
    try {
      const [u, r, ev] = await Promise.all([window.db.usersList(), window.db.requestsList(), window.db.accountEvents()]);
      setUsers(u.users); setEmailInvites(u.emailInvites); setReqs(r.requests); setSchemaMissing(r.schemaMissing); setTrail(ev); setErr("");
      window.dispatchEvent(new Event("yyc-requests-changed")); // the badge on the Users tab follows
    } catch (e) { setErr(String((e && e.message) || "Could not load the users.")); setUsers((x) => x || []); }
  }, []);
  useEffect(() => { // first load; the answer is dropped if the tab was closed meanwhile
    let on = true;
    (async () => {
      try {
        const [u, r, ev] = await Promise.all([window.db.usersList(), window.db.requestsList(), window.db.accountEvents()]);
        if (on) { setUsers(u.users); setEmailInvites(u.emailInvites); setReqs(r.requests); setSchemaMissing(r.schemaMissing); setTrail(ev); }
      } catch (e) { if (on) { setErr(String((e && e.message) || "Could not load the users.")); setUsers([]); } }
    })();
    return () => { on = false; };
  }, []);

  // every action asks first, then reports what happened; a failure shows its reason on the page; a temporary password is shown once
  const ask = (title, message, confirmLabel, run, okText, danger = false) => setConfirm({
    title, message, confirmLabel, tone: danger ? "danger" : "primary",
    onConfirm: async () => {
      try { const out = await run(); if (out && out.password) setShown({ email: out.email, password: out.password }); flash(out && out.existing ? "That person already had an account, so the request is closed. The password they chose was not used." : okText); setErr(""); }
      catch (e) { setErr(String((e && e.message) || "That did not work.")); }
      await load();
    },
  });
  const roleWord = (r) => (r === "admin" ? "an admin" : r === "editor" ? "an editor" : "a viewer");
  /* The "Create account" pop-up calls this. Returns true when it worked (the pop-up closes); on a failure the reason is a toast and the pop-up stays open. */
  const createPerson = async ({ email: to, name, role, method }) => {
    try {
      const out = method === "invite" ? await window.db.userInvite(to, role, name) : await window.db.userCreate(to, role, name);
      if (out && out.password) setShown({ email: out.email, password: out.password });
      flash(method === "invite" ? "Invite sent" : "Account created");
      setCreating(false);
      await load();
      return true;
    } catch (e) { flash(String((e && e.message) || "That did not work."), "error"); return false; }
  };
  const decide = (r, decision, mode) => {
    const rl = reqRole[r.id] || "viewer";
    if (decision === "approve" && r.isOwner) ask(`Approve ${r.name || r.email} as an owner?`, `${r.email} is listed as an admin in the server settings, so this account will have full control whatever role you pick. Only another server-settings admin can approve it. Approve only if you are certain this person sent the request.`, "Approve owner account", () => window.db.requestDecide(r.id, "approve", rl, r.hasPassword || !emailInvites ? "password" : "email"), "Approved", true);
    else if (decision === "approve" && mode === "email") ask(`Approve ${r.name || r.email}?`, `An invite email is sent to ${r.email}. They join as ${roleWord(rl)}.`, "Approve and invite", () => window.db.requestDecide(r.id, "approve", rl, "email"), "Approved: invite sent");
    else if (decision === "approve" && r.hasPassword) ask(`Approve ${r.name || r.email}?`, `${r.email} can then sign in as ${roleWord(rl)} with the password they chose when they asked. No email is sent, and nobody has checked that the address is really theirs, so approve only if you know this person sent the request.`, "Approve", () => window.db.requestDecide(r.id, "approve", rl, "password"), "Approved: they can sign in now");
    else if (decision === "approve") ask(`Approve ${r.name || r.email}?`, `An account is created for ${r.email} as ${roleWord(rl)}. You are shown a one-time temporary password to give them. They must choose their own at first sign-in.`, "Approve and create account", () => window.db.requestDecide(r.id, "approve", rl, "password"), "Approved: account created");
    else ask(`Reject ${r.name || r.email}?`, `${r.email} is not given access. They are not contacted.`, "Reject", () => window.db.requestDecide(r.id, "reject"), "Request rejected", true);
  };
  const rejectAll = () => ask(`Reject all ${pending.length} waiting requests?`, "None of them is given access and nobody is contacted. Use this to clear a list filled with requests you do not recognise.", "Reject all", () => window.db.requestsRejectAll(), "All waiting requests rejected", true);
  const ROLE_NOTE = {
    admin: "Admins can do everything: add, edit and delete library content, import backups, and manage people here.",
    editor: "Editors can add, edit, delete and restore materials, manage lever categories and read the Gap Log. They cannot manage people, import backups or see who asked what.",
    viewer: "They keep reading the library and asking questions, but can no longer change it.",
  };
  const changeRole = (u, next) => {
    if (!next || next === u.role) return;
    ask(`Make ${u.email} ${roleWord(next)}?`, ROLE_NOTE[next], `Make ${next}`, () => window.db.userSetRole(u.id, next), "Role changed", next !== "admin" && u.role === "admin");
  };
  const toggleDisabled = (u) => {
    if (u.disabled) ask(`Enable ${u.email}?`, "They can sign in again.", "Enable", () => window.db.userSetDisabled(u.id, false), "Account enabled");
    else ask(`Disable ${u.email}?`, "They can no longer use the library, starting now. Nothing they wrote is deleted, and you can enable the account again at any time.", "Disable", () => window.db.userSetDisabled(u.id, true), "Account disabled", true);
  };
  const resetByEmail = (u) => ask(`Send a password reset to ${u.email}?`, "They get an email with a one-time link to choose a new password.", "Send reset email", () => window.db.userSendReset(u.id), "Reset email sent");
  const tempPassword = (u) => ask(`Set a temporary password for ${u.email}?`, "Their current password stops working. You are shown a one-time temporary password to give them, and they must choose their own at next sign-in.", "Set temporary password", () => window.db.userTempPassword(u.id), "Temporary password set", true);

  if (users === null) return <SkeletonPage variant="people" label="Loading the users" />;
  const pending = reqs.filter((r) => r.status === "pending");
  const people = users.filter((u) => !u.pending); // someone waiting for approval is a request, not a person yet
  const chip = (text, bg, fg) => <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 999, background: bg, color: fg, whiteSpace: "nowrap" }}>{text}</span>;
  const when = (x) => (x ? new Date(x).toLocaleString("en-MY") : "never");
  const small = { padding: "5px 10px", fontSize: 12 };
  const statusChip = (u) => (u.disabled ? chip("Disabled", P.redSoft, P.red) : u.mustChange ? chip("Temporary password, not changed yet", P.goldSoft, P.goldDark) : !u.accepted ? chip("Invited, not opened yet", P.goldSoft, P.goldDark) : chip("Active", P.greenSoft, P.green));

  const TABS = [
    { id: "people", label: "People", count: people.length },
    { id: "requests", label: "Requests", count: pending.length, alert: pending.length > 0 },
    { id: "activity", label: "Activity", count: trail.events.length },
  ];
  const tabKey = (e) => { // arrow keys move between the tabs
    const i = TABS.findIndex((x) => x.id === tab);
    const next = e.key === "ArrowRight" ? (i + 1) % TABS.length : e.key === "ArrowLeft" ? (i + TABS.length - 1) % TABS.length : e.key === "Home" ? 0 : e.key === "End" ? TABS.length - 1 : -1;
    if (next < 0) return;
    e.preventDefault(); setTab(TABS[next].id); document.getElementById(`users-tab-${TABS[next].id}`)?.focus();
  };

  return (
    <div className="yyc-fab-space">
      {shown && <TempPasswordModal info={shown} onClose={() => setShown(null)} />}
      {creating && <CreateAccountModal emailInvites={emailInvites} onSubmit={createPerson} onClose={() => setCreating(false)} />}
      <div className="yyc-section-head">
        <div>
          <h1 className="yyc-section-title">Users</h1>
          <div className="yyc-section-sub">Approve access requests or create accounts. Nobody can register on their own.</div>
        </div>
        <button type="button" className="yyc-btn-primary yyc-fab" onClick={() => setCreating(true)}>
          <Icon name="plus" size={16} /> Create account
        </button>
      </div>
      {schemaMissing && <div role="alert" style={{ ...S.card, padding: "12px 16px", marginBottom: 12, borderColor: P.gold, background: P.goldSoft, fontSize: 13.5, lineHeight: 1.55 }}><b>The database needs one update.</b> People cannot send access requests until you paste the latest <code>supabase/schema.sql</code> into Supabase → SQL Editor and run it (it is safe to run again).</div>}

      <div className="yyc-tabs" role="tablist" aria-label="Users sections" onKeyDown={tabKey}>
        {TABS.map((x) => (
          <button key={x.id} type="button" id={`users-tab-${x.id}`} role="tab" aria-selected={tab === x.id} aria-controls="users-panel" tabIndex={tab === x.id ? 0 : -1} className={`yyc-tab ${tab === x.id ? "is-on" : ""}`} onClick={() => setTab(x.id)}>
            {x.label}<span className={`yyc-tab-count ${x.alert ? "is-alert" : ""}`}>{x.count}</span>
          </button>
        ))}
      </div>

      <div id="users-panel" role="tabpanel" aria-labelledby={`users-tab-${tab}`}>
        {tab === "requests" && (
          <div style={{ ...S.card, padding: 18, marginBottom: 16 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 10 }}><div style={{ fontWeight: 750 }}>Access requests {pending.length ? <span style={{ marginLeft: 6 }}>{chip(`${pending.length} waiting`, P.goldSoft, P.goldText)}</span> : null}</div>{pending.length > 1 && <button className="yyc-btn-secondary" style={{ padding: "5px 10px", fontSize: 12, borderColor: P.red, color: P.redText }} onClick={rejectAll}>Reject all</button>}</div>
            {pending.length === 0 && <div style={{ fontSize: 13, color: P.sub }}>No requests are waiting.</div>}
            {pending.map((r) => (
              <div key={r.id} style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "10px 0", borderTop: `1px solid ${P.line}` }}>
                <div style={{ flex: 1, minWidth: 220 }}>
                  <div style={{ fontSize: 14, fontWeight: 650 }}>{r.name} <span style={{ fontWeight: 500, color: P.sub }}>· {r.email}</span></div>
                  {r.note && <div style={{ fontSize: 12.5, color: P.sub, marginTop: 2, lineHeight: 1.45 }}>{r.note}</div>}
                  <div style={{ fontSize: 11.5, color: P.faint, marginTop: 2 }}>asked {when(r.requested_at)}{r.hasPassword ? " · chose their own password" : ""}</div>
                </div>
                <select className="yyc-input" aria-label={`Role for ${r.email}`} value={reqRole[r.id] || "viewer"} onChange={(e) => setReqRole({ ...reqRole, [r.id]: e.target.value })} style={{ width: 110, padding: "6px 8px", fontSize: 13 }}>
                  <option value="viewer">Viewer</option>
                  <option value="editor">Editor</option>
                  <option value="admin">Admin</option>
                </select>
                {emailInvites && <button className="yyc-btn-primary" style={small} onClick={() => decide(r, "approve", "email")}>Approve (email invite)</button>}
                <button className={emailInvites ? "yyc-btn-secondary" : "yyc-btn-primary"} style={small} onClick={() => decide(r, "approve", "password")}>{emailInvites ? "Approve (temporary password)" : "Approve"}</button>
                <button className="yyc-btn-secondary" style={{ ...small, borderColor: P.red, color: P.redText }} onClick={() => decide(r, "reject")}>Reject</button>
              </div>
            ))}
          </div>
        )}

        {tab === "people" && (
          <div style={{ ...S.card, overflow: "hidden", marginBottom: 16 }}>
            <div style={{ padding: "14px 18px", fontWeight: 750 }}>People ({people.length})</div>
            {people.map((u) => (
              <div key={u.id} style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "12px 18px", borderTop: `1px solid ${P.line}` }}>
                <div style={{ flex: 1, minWidth: 220 }}>
                  <div style={{ fontSize: 14, fontWeight: 650, wordBreak: "break-all" }}>{u.email}{u.id === meId ? <span style={{ fontWeight: 500, color: P.sub }}> (you)</span> : null}</div>
                  <div style={{ fontSize: 11.5, color: P.faint, marginTop: 2 }}>last signed in {when(u.lastSignInAt)}</div>
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {u.role === "admin" ? chip("Admin", P.goldSoft, P.goldDark) : u.role === "editor" ? chip("Editor", P.greenSoft, P.greenText) : chip("Viewer", P.wash, P.sub)}
                  {statusChip(u)}
                </div>
                {u.id !== meId && (
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {u.roleLocked
                      ? <span title="This admin is set in the server settings (ADMIN_EMAILS)" style={{ fontSize: 11.5, color: P.faint, alignSelf: "center" }}>set in server settings</span>
                      : (
                        <select className="yyc-input" aria-label={`Role for ${u.email}`} value={u.role} onChange={(e) => changeRole(u, e.target.value)} style={{ width: 110, padding: "6px 8px", fontSize: 13 }}>
                          <option value="viewer">Viewer</option>
                          <option value="editor">Editor</option>
                          <option value="admin">Admin</option>
                        </select>
                      )}
                    {emailInvites && <button className="yyc-btn-secondary" style={small} onClick={() => resetByEmail(u)}>Send reset email</button>}
                    <button className="yyc-btn-secondary" style={small} onClick={() => tempPassword(u)}>Temporary password</button>
                    <button className="yyc-btn-secondary" style={{ ...small, ...(u.disabled ? {} : { borderColor: P.red, color: P.redText }) }} onClick={() => toggleDisabled(u)}>{u.disabled ? "Enable" : "Disable"}</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {tab === "activity" && <ActivityTable events={trail.events} retentionDays={trail.retentionDays} />}
      </div>
    </div>
  );
}

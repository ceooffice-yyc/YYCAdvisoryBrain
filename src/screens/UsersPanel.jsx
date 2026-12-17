// The Users screen (admins): requests, accounts, activity.
// Split out of src/App.jsx (PERF-02): the code is unchanged, only moved.
import { useCallback, useEffect, useRef, useState } from "react";
import { P, S } from "../theme.js";
import { SkeletonPage } from "../ui/Skeleton.jsx";
import { Icon } from "../ui/Icon.jsx";
import { ActivityTable } from "./ActivityTable.jsx";
import { CreateAccountModal } from "./CreateAccountModal.jsx";
import { NameModal } from "../ui/NameForm.jsx";
import { timeAgo } from "../timeAgo.js";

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

/* The "⋯" menu at the end of a row: the actions that are rare or risky, so they are not a button on every row.
   items: [{ icon, text, danger, run }] with "-" for a divider. Opens with the first item focused; Up/Down move, Escape closes and gives
   the focus back, a click elsewhere closes. */
function ActionMenu({ label, up, items }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const trigger = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (wrap.current && !wrap.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("touchstart", away);
    wrap.current?.querySelector('[role="menuitem"]')?.focus();
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("touchstart", away); };
  }, [open]);
  const key = (e) => {
    const els = [...wrap.current.querySelectorAll('[role="menuitem"]')];
    const i = els.indexOf(document.activeElement);
    if (e.key === "Escape") { e.preventDefault(); setOpen(false); trigger.current?.focus(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); els[(i + 1) % els.length]?.focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); els[(i + els.length - 1) % els.length]?.focus(); }
    else if (e.key === "Tab") setOpen(false);
  };
  return (
    <div className="yyc-ppl-menuwrap" ref={wrap}>
      <button ref={trigger} type="button" className="yyc-ppl-more" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((x) => !x)}>
        <Icon name="more" size={18} />
      </button>
      {open && (
        <div className={`yyc-ppl-menu ${up ? "is-up" : ""}`} role="menu" aria-label={label} onKeyDown={key}>
          {items.map((it, i) => (it === "-"
            ? <hr key={i} />
            : <button key={i} type="button" role="menuitem" className={it.danger ? "is-danger" : ""} onClick={() => { setOpen(false); it.run(); }}><Icon name={it.icon} size={16} /> {it.text}</button>))}
        </div>
      )}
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
  const [naming, setNaming] = useState(null); // the person whose name is being edited
  const [q, setQ] = useState(""); // People: the search box
  const [sortBy, setSortBy] = useState(""); // People: "" (the order the server sends) or "<column>:<asc|desc>"
  const [roleFilter, setRoleFilter] = useState("all"); // People: all | admin | editor | viewer | attn (needs attention)
  const [saving, setSaving] = useState({}); // person id -> the role being saved: that person's role dropdown is locked until the change is written and the list is read again
  const meId = window.storage?.user?.id;

  const load = useCallback(async () => {
    try {
      const [u, r, ev] = await Promise.all([window.db.usersList(), window.db.requestsList(), window.db.accountEvents()]);
      setUsers(u.users); setEmailInvites(u.emailInvites); setReqs(r.requests); setSchemaMissing(r.schemaMissing); setTrail(ev); setErr("");
      window.dispatchEvent(new Event("yyc-requests-changed")); // the badge on the Users tab follows
    } catch (e) { setErr(String((e && e.message) || "Could not load the users.")); setUsers((x) => x || []); }
  }, []);
  /* After a role or enable/disable change: only the people and the Activity entries changed, so only those two are read again (not the requests list, whose
     read also tidies the table). Runs in the background: the screen has already been updated, and this only brings in anything someone else changed meanwhile. */
  const refreshPeople = useCallback(async () => {
    try {
      const [u, ev] = await Promise.all([window.db.usersList(), window.db.accountEvents()]);
      setUsers(u.users); setEmailInvites(u.emailInvites); setTrail(ev);
    } catch { /* the screen already shows the change; the next full load corrects anything missed */ }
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
  const ask = (title, message, confirmLabel, run, okText, danger = false, busy = null, after = null) => setConfirm({
    title, message, confirmLabel, tone: danger ? "danger" : "primary",
    onConfirm: async () => {
      if (busy) setSaving((x) => ({ ...x, [busy.id]: busy.value }));
      try {
        let patched = false;
        try { const out = await run(); if (after) { setUsers((list) => (list ? after(list, out) : list)); patched = true; } if (out && out.password) setShown({ email: out.email, password: out.password }); flash(out && out.existing ? "That person already had an account, so the request is closed. The password they chose was not used." : okText); setErr(""); }
        catch (e) { setErr(String((e && e.message) || "That did not work.")); }
        if (patched) refreshPeople(); // not awaited: the row already shows the change, and the dropdown unlocks now
        else await load();
      } finally {
        if (busy) setSaving((x) => Object.fromEntries(Object.entries(x).filter(([id]) => id !== String(busy.id))));
      }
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
    if (!next || next === u.role || saving[u.id]) return;
    ask(`Make ${u.email} ${roleWord(next)}?`, ROLE_NOTE[next], `Make ${next}`, () => window.db.userSetRole(u.id, next), "Role changed", next !== "admin" && u.role === "admin", { id: u.id, value: next }, (list) => list.map((x) => (x.id === u.id ? { ...x, role: next } : x)));
  };
  const toggleDisabled = (u) => {
    if (u.disabled) ask(`Enable ${u.email}?`, "They can sign in again.", "Enable", () => window.db.userSetDisabled(u.id, false), "Account enabled", false, null, (list) => list.map((x) => (x.id === u.id ? { ...x, disabled: false } : x)));
    else ask(`Disable ${u.email}?`, "They can no longer use the library, starting now. Nothing they wrote is deleted, and you can enable the account again at any time.", "Disable", () => window.db.userSetDisabled(u.id, true), "Account disabled", true, null, (list) => list.map((x) => (x.id === u.id ? { ...x, disabled: true } : x)));
  };
  const resetByEmail = (u) => ask(`Send a password reset to ${u.email}?`, "They get an email with a one-time link to choose a new password.", "Send reset email", () => window.db.userSendReset(u.id), "Reset email sent");
  const tempPassword = (u) => ask(`Set a temporary password for ${u.email}?`, "Their current password stops working. You are shown a one-time temporary password to give them, and they must choose their own at next sign-in.", "Set temporary password", () => window.db.userTempPassword(u.id), "Temporary password set", true);

  if (users === null) return <SkeletonPage variant="people" label="Loading the users" />;
  const pending = reqs.filter((r) => r.status === "pending");
  const people = users.filter((u) => !u.pending); // someone waiting for approval is a request, not a person yet
  const chip = (text, bg, fg) => <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 999, background: bg, color: fg, whiteSpace: "nowrap" }}>{text}</span>;
  const when = (x) => (x ? new Date(x).toLocaleString("en-MY") : "never");
  /* A short label (the full sentence is the tooltip). Its wording differs from the "Set temporary password" action on purpose. */
  const statusBadge = (u) => {
    const [text, tone, full, icon] = u.disabled ? ["Disabled", "off", "This account is disabled", "ban"] : u.mustChange ? ["Password not changed", "warn", "Temporary password, not changed yet", "key"] : !u.accepted ? ["Invite not opened", "warn", "Invited, not opened yet", "mail"] : ["Active", "ok", "Active", "checkCircle"];
    return <span className={`yyc-ppl-badge is-${tone}`} title={full}><Icon name={icon} size={16} /><span>{text}</span></span>;
  };
  const roleName = { admin: "Admin", editor: "Editor", viewer: "Viewer" };
  const attention = (u) => !u.disabled && (!!u.mustChange || !u.accepted); // someone who has not started: the invite is unopened or the temporary password is unchanged
  const roleOf = (u) => (roleName[u.role] ? u.role : "viewer");
  const counts = { admin: people.filter((u) => roleOf(u) === "admin").length, editor: people.filter((u) => roleOf(u) === "editor").length, viewer: people.filter((u) => roleOf(u) === "viewer").length, attn: people.filter(attention).length };
  const needle = q.trim().toLowerCase();
  const RANK = { viewer: 0, editor: 1, admin: 2 };
  const sortVal = { e: (u) => String(u.name || u.email || "").toLowerCase(), role: (u) => RANK[roleOf(u)], st: (u) => (u.disabled ? 2 : u.mustChange ? 0 : !u.accepted ? 1 : 3), h: (u) => (u.lastSignInAt ? -Date.parse(u.lastSignInAt) : Infinity) }; // needs attention first; most recent first; "never" counts as the oldest
  const toggleSort = (col) => { const [c, d] = sortBy.split(":"); setSortBy(c === col ? `${col}:${d === "asc" ? "desc" : "asc"}` : `${col}:${col === "role" ? "desc" : "asc"}`); };
  const sortHead = (col, label) => { // plain buttons (a div row cannot carry aria-sort): the name says which way it is sorted
    const [c, d] = sortBy.split(":");
    const on = c === col;
    return (
      <button type="button" className={`yyc-ppl-th ${on ? "is-sorted" : ""}`} aria-label={on ? `${label}, sorted ${d === "asc" ? "ascending" : "descending"}` : label} onClick={() => toggleSort(col)}>
        {label}<span className="yyc-ppl-arrow" aria-hidden="true">{on ? (d === "asc" ? "▲" : "▼") : "↕"}</span>
      </button>
    );
  };
  const shownPeople = people.filter((u) => (roleFilter === "all" || (roleFilter === "attn" ? attention(u) : roleOf(u) === roleFilter)) && (!needle || `${u.name || ""} ${u.email || ""}`.toLowerCase().includes(needle)));
  if (sortBy) { const [c, d] = sortBy.split(":"); const sg = d === "asc" ? 1 : -1; shownPeople.sort((a, b) => { const x = sortVal[c](a), y = sortVal[c](b); return (x < y ? -1 : x > y ? 1 : 0) * sg || sortVal.e(a).localeCompare(sortVal.e(b)); }); }
  /* The role: a dropdown for someone else, a plain label for yourself or for an admin set in the server settings. It is also the only place the role is shown. */
  const roleControl = (u) => {
    const r = saving[u.id] || (roleName[u.role] ? u.role : "viewer"); // while a change is being written the dropdown shows the new role, locked
    if (u.id === meId) return <span className={`yyc-ppl-role is-${r} is-fixed`}><span className="yyc-ppl-lead"><Icon name={roleIcon[r]} size={16} /></span>{roleName[r]}</span>;
    if (u.roleLocked) return <span className={`yyc-ppl-role is-${r} is-fixed`} title="This admin is set in the server settings (ADMIN_EMAILS)"><span className="yyc-ppl-lead"><Icon name={roleIcon[r]} size={16} /></span>{roleName[r]}<span className="yyc-ppl-padlock"><Icon name="lock" size={14} /></span></span>;
    return roleDropdown(r, `Role for ${u.email}`, (next) => changeRole(u, next), !!saving[u.id]);
  };
  const roleIcon = { admin: "shield", editor: "pencil", viewer: "eye" };
  const roleDropdown = (value, label, onPick, busy = false) => (
    <span className={`yyc-ppl-role is-${value} ${busy ? "is-busy" : ""}`}>
      <span className="yyc-ppl-lead"><Icon name={roleIcon[value]} size={16} /></span>
      <select aria-label={label} value={value} disabled={busy} aria-busy={busy} onChange={(e) => onPick(e.target.value)}>
        <option value="viewer">Viewer</option>
        <option value="editor">Editor</option>
        <option value="admin">Admin</option>
      </select>
      <span className="yyc-ppl-caret"><Icon name="chevronDown" size={14} /></span>
    </span>
  );
  /* what is behind a person's "⋯" menu */
  const personActions = (u) => [
    { icon: "pencil", text: u.name ? "Edit name" : "Add name", run: () => setNaming(u) },
    ...(emailInvites ? [{ icon: "mail", text: "Send reset email", run: () => resetByEmail(u) }] : []),
    { icon: "key", text: "Set temporary password", run: () => tempPassword(u) },
    "-",
    u.disabled ? { icon: "checkCircle", text: "Enable account", run: () => toggleDisabled(u) } : { icon: "ban", text: "Disable account", danger: true, run: () => toggleDisabled(u) },
  ];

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
      {naming && <NameModal email={naming.email} value={naming.name || ""} onClose={() => setNaming(null)}
        onSave={async (nm) => { const out = await window.db.userSetName(naming.id, nm); setUsers((list) => (list ? list.map((x) => (x.id === naming.id ? { ...x, name: out.name } : x)) : list)); flash("Name saved"); refreshPeople(); }} />}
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
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 10 }}><div style={{ fontWeight: 750 }}>Access requests {pending.length ? <span style={{ marginLeft: 6 }}>{chip(`${pending.length} waiting`, P.goldSoft, P.goldText)}</span> : null}</div>{pending.length > 1 && <button type="button" className="yyc-ppl-btn is-reject" onClick={rejectAll}>Reject all</button>}</div>
            {pending.length === 0 && <div style={{ fontSize: 13, color: P.sub }}>No requests are waiting.</div>}
            <div className="yyc-ppl">
              {pending.map((r) => {
                const rl = reqRole[r.id] || "viewer";
                const who = r.name || r.email;
                const main = emailInvites ? "email" : "password"; // the usual way in; the other is in the menu
                const mainText = emailInvites ? "Approve and invite" : "Approve";
                return (
                  <div key={r.id} className="yyc-req-row">
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 650, overflowWrap: "anywhere" }}>{r.name} <span style={{ fontWeight: 500, color: P.sub }}>· {r.email}</span></div>
                      {r.note && <div style={{ fontSize: 12.5, color: P.sub, marginTop: 2, lineHeight: 1.45 }}>{r.note}</div>}
                      <div style={{ fontSize: 12, color: P.faint, marginTop: 2 }}>asked {when(r.requested_at)}{r.hasPassword ? " · chose their own password" : ""}</div>
                    </div>
                    <div className="yyc-req-role">{roleDropdown(rl, `Role for ${r.email}`, (next) => setReqRole({ ...reqRole, [r.id]: next }))}</div>
                    <div className="yyc-req-act">
                      <button type="button" className="yyc-ppl-btn is-primary" aria-label={`${mainText} ${who}`} onClick={() => decide(r, "approve", main)}>{mainText}</button>
                      <button type="button" className="yyc-ppl-btn is-reject" aria-label={`Reject ${who}`} onClick={() => decide(r, "reject")}>Reject</button>
                      {emailInvites && <ActionMenu label={`More ways to approve ${who}`} items={[{ icon: "key", text: "Approve with a temporary password", run: () => decide(r, "approve", "password") }]} />}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === "people" && (
          <div className="yyc-ppl" style={{ marginBottom: 16 }}>
            <div className="yyc-ppl-tiles">
              {[["all", people.length, "People"], ["admin", counts.admin, "Admins"], ["editor", counts.editor, "Editors"], ["attn", counts.attn, "Need attention"]].map(([key, n, label]) => (
                <button key={key} type="button" className={`yyc-ppl-tile ${key === "attn" ? "is-attn" : ""}`} aria-pressed={roleFilter === key} onClick={() => setRoleFilter(roleFilter === key && key !== "all" ? "all" : key)}>
                  <b>{n}</b><span>{label}</span>
                </button>
              ))}
            </div>
            <div className="yyc-ppl-toolbar" role="search">
              <label className="yyc-ppl-search">
                <Icon name="search" size={16} />
                <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or email" aria-label="Search people" />
              </label>
              <span className="yyc-pillsel is-sort">
                <select aria-label="Sort" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                  <option value="">Default order</option><option value="e:asc">Person A to Z</option><option value="e:desc">Person Z to A</option><option value="role:desc">Role: admins first</option>
                  <option value="st:asc">Status: needs attention first</option><option value="h:asc">Last active: most recent</option>
                </select>
                <Icon name="chevronDown" size={14} />
              </span>
              <div className="yyc-ppl-seg" role="group" aria-label="Show">
                {[["all", "All", people.length], ["admin", "Admins", counts.admin], ["editor", "Editors", counts.editor], ["viewer", "Viewers", counts.viewer], ["attn", "Needs attention", counts.attn]].map(([key, label, n]) => (
                  <button key={key} type="button" aria-pressed={roleFilter === key} onClick={() => setRoleFilter(key)}>{label}<i>{n}</i></button>
                ))}
              </div>
            </div>
            <div style={{ ...S.card }}>{/* not overflow:hidden, so a menu on the last row is not cut off */}
              <div className="yyc-ppl-row yyc-ppl-head">{sortHead("e", "Person")}{sortHead("role", "Role")}{sortHead("st", "Status")}{sortHead("h", "Last active")}<span /></div>
              {shownPeople.length === 0 && <div className="yyc-ppl-foot" style={{ borderTop: 0 }}>Nobody matches. <button type="button" className="yyc-linkbtn-soft" onClick={() => { setQ(""); setRoleFilter("all"); }}>Show everyone</button></div>}
              {shownPeople.map((u, i) => (
                <div key={u.id} className="yyc-ppl-row">
                  <div className="yyc-ppl-who">
                    <span className={`yyc-ppl-avatar av${[...(u.email || "?")].reduce((a, c) => a + c.charCodeAt(0), 0) % 4}`} aria-hidden="true">{(u.name || u.email || "?")[0].toUpperCase()}</span>
                    <div style={{ fontSize: 14, fontWeight: 650, lineHeight: 1.3, overflowWrap: "anywhere", minWidth: 0 }}><span>{u.name || u.email}</span>{u.id === meId ? <span style={{ fontWeight: 500, color: P.sub }}> (you)</span> : null}{u.name ? <span className="yyc-ppl-email">{u.email}</span> : null}</div>
                  </div>
                  <div className="yyc-ppl-c-role">{roleControl(u)}</div>
                  <div className="yyc-ppl-c-status">{statusBadge(u)}</div>
                  <div className="yyc-ppl-c-seen"><span className={`yyc-ppl-seen ${u.lastSignInAt ? "" : "is-never"}`} title={u.lastSignInAt ? when(u.lastSignInAt) : "Has not signed in yet"}>{timeAgo(u.lastSignInAt)}</span></div>
                  {u.id !== meId ? <ActionMenu label={`Actions for ${u.email}`} up={shownPeople.length > 3 && i >= shownPeople.length - 2} items={personActions(u)} /> : null}
                </div>
              ))}
              <div className="yyc-ppl-foot">Showing {shownPeople.length} of {people.length}</div>
            </div>
          </div>
        )}

        {tab === "activity" && <ActivityTable events={trail.events} retentionDays={trail.retentionDays} />}
      </div>
    </div>
  );
}

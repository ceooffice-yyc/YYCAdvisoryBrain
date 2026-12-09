// The Activity table (Users screen, admins): who did what, and when. A real table: search, click-to-sort headers, an action filter, a date filter, paging.
// The server sends the latest 1000 entries; everything here (search, sort, filter, paging) works on those in the browser, so it answers at once.
// On a phone each row becomes a small card (see the .yyc-audit rules in src/ui/GlobalStyles.jsx).
import { useMemo, useState } from "react";
import { P } from "../theme.js";
import { Icon } from "../ui/Icon.jsx";

const ACTION_LABEL = {
  request: "Asked for access", invite: "Invited a person", create: "Created an account", approve: "Approved a request", reject: "Rejected a request", reject_all: "Rejected all requests",
  role: "Changed a role", disable: "Disabled an account", enable: "Enabled an account", reset: "Sent a password reset", temp_password: "Set a temporary password", password_changed: "Chose a new password",
  doc_create: "Added a material", doc_edit: "Edited a material", doc_import: "Imported materials", doc_delete: "Deleted a material", doc_restore: "Restored a material",
  record_edit: "Edited a strategy", record_delete: "Deleted a strategy", record_restore: "Restored a strategy",
  web_search: "Searched online", levers_change: "Changed lever settings", levers_merge: "Merged lever settings", recategorize: "Moved strategies to another category", gap_clear: "Cleared the gap log", index_repair: "Repaired the search index",
};
// how each action is coloured: removing things is red, adding or bringing things back is green, the rest is plain
const DANGER = new Set(["doc_delete", "record_delete", "disable", "reject", "reject_all", "gap_clear"]);
const GOOD = new Set(["doc_create", "doc_import", "doc_restore", "record_restore", "enable", "approve", "create", "invite"]);
const toneOf = (a) => (DANGER.has(a) ? "danger" : GOOD.has(a) ? "good" : "plain");

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
function trailDetail(e) {
  const d = e.detail || {};
  const t = e.target || "";
  switch (e.action) {
    case "reject_all": return plural(d.count || 0, "waiting request", "waiting requests");
    case "doc_restore": return d.records ? `${t} (with ${plural(d.records, "strategy", "strategies")})` : t;
    case "doc_create": return d.records ? `${t} (${plural(d.records, "strategy", "strategies")})` : t;
    case "doc_edit": return d.removed ? `${t} (${plural(d.removed, "strategy", "strategies")} removed)` : t;
    case "doc_import": return [t, `${plural(d.materials || 0, "material", "materials")}, ${plural(d.records || 0, "strategy", "strategies")}`].filter(Boolean).join(" - ");
    case "record_delete": return d.count > 1 ? `${plural(d.count, "strategy", "strategies")} removed from ${t}` : (d.doc_title ? `${t} (in ${d.doc_title})` : t);
    case "record_edit": case "record_restore": return d.doc_title ? `${t} (in ${d.doc_title})` : t;
    case "levers_change": case "levers_merge": return `${d.added || 0} added, ${d.removed || 0} removed`;
    case "gap_clear": return "All logged questions";
    case "index_repair": return `${plural(d.fixed || 0, "material", "materials")} repaired${d.failed ? `, ${d.failed} could not be` : ""}`;
    case "web_search": return [t || "no company named", d.issue ? `(${d.issue})` : "", d.status && d.status !== "ok" ? `- ${d.status}` : ""].filter(Boolean).join(" "); // what was sent online: the company and the issue, never the question
    default: return [t, d.role ? `as ${d.role}` : ""].filter(Boolean).join(" ");
  }
}
/* the person who acted: their name, or their email when the account has no name */
const adminLabel = (e) => e.actorName || e.actor || "unknown";

const DAY = 86_400_000;
const PRESETS = [
  { id: "7", label: "Last 7 days", days: 7 }, { id: "30", label: "Last 30 days", days: 30 }, { id: "90", label: "Last 90 days", days: 90 },
  { id: "all", label: "Everything kept", days: 0 }, { id: "custom", label: "Pick dates…", days: 0 },
];
const PAGE_SIZES = [10, 25, 50, 100];
const SORTS = [["at:desc", "Newest first"], ["at:asc", "Oldest first"], ["admin:asc", "Person A to Z"], ["action:asc", "Action A to Z"]];
const fmt = (iso) => (iso ? new Date(iso).toLocaleString("en-MY") : "");
const ago = (ts, now) => {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400);
  return d === 1 ? "yesterday" : `${d} days ago`;
};
const keepText = (days) => (days % 365 === 0 ? plural(days / 365, "year", "years") : plural(days, "day", "days"));

export function ActivityTable({ events, retentionDays }) {
  const [now] = useState(() => Date.now());
  const [q, setQ] = useState("");
  const [action, setAction] = useState("all");
  const [preset, setPreset] = useState("90");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState({ key: "at", dir: "desc" });
  const [size, setSize] = useState(25);
  const [page, setPage] = useState(0);

  const rows = useMemo(() => events.map((e) => {
    const ts = Date.parse(e.at) || 0;
    const admin = adminLabel(e), label = ACTION_LABEL[e.action] || e.action, detail = trailDetail(e);
    return { e, ts, admin, label, detail, hay: `${admin} ${e.actor || ""} ${label} ${e.action} ${detail} ${fmt(e.at)}`.toLowerCase() };
  }), [events]);

  const actionsPresent = useMemo(() => [...new Set(events.map((e) => e.action))].sort((a, b) => (ACTION_LABEL[a] || a).localeCompare(ACTION_LABEL[b] || b)), [events]);

  const start = preset === "custom" ? (from ? new Date(`${from}T00:00:00`).getTime() : -Infinity) : (PRESETS.find((p) => p.id === preset)?.days ? now - PRESETS.find((p) => p.id === preset).days * DAY : -Infinity);
  const end = preset === "custom" && to ? new Date(`${to}T23:59:59.999`).getTime() : Infinity;
  const needle = q.trim().toLowerCase();

  const shown = useMemo(() => {
    const out = rows.filter((r) => (action === "all" || r.e.action === action) && r.ts >= start && r.ts <= end && (!needle || r.hay.includes(needle)));
    const sgn = sort.dir === "asc" ? 1 : -1;
    const val = (r) => (sort.key === "at" ? r.ts : sort.key === "admin" ? r.admin.toLowerCase() : sort.key === "action" ? r.label.toLowerCase() : r.detail.toLowerCase());
    return out.sort((a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : 0) * sgn || b.ts - a.ts; });
  }, [rows, action, start, end, needle, sort]);

  const pages = Math.max(1, Math.ceil(shown.length / size));
  const cur = Math.min(page, pages - 1);
  const slice = shown.slice(cur * size, cur * size + size);
  const filtered = action !== "all" || needle !== "" || preset !== "90";
  const clear = () => { setQ(""); setAction("all"); setPreset("90"); setFrom(""); setTo(""); setPage(0); };
  const toggle = (key) => { setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "at" ? "desc" : "asc" })); setPage(0); };
  const header = (key, label) => (
    <th scope="col" aria-sort={sort.key === key ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
      <button type="button" className="yyc-audit-sort" onClick={() => toggle(key)}>
        {label}<span className="yyc-audit-arrow" aria-hidden="true">{sort.key === key ? (sort.dir === "asc" ? "▲" : "▼") : "↕"}</span>
      </button>
    </th>
  );
  const badge = (a) => { const t = toneOf(a); return <span className={`yyc-audit-badge is-${t}`}>{ACTION_LABEL[a] || a}</span>; };

  if (events.length === 0) return <div className="yyc-audit-empty">No activity has been recorded yet. Changes made by admins appear here.</div>;

  return (
    <div className="yyc-audit-card">
      <div className="yyc-audit-bar">
        <div className="yyc-audit-search">
          <Icon name="search" size={15} />
          <input type="search" className="yyc-input" placeholder="Search by person, action or details" aria-label="Search the activity" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} />
        </div>
        <label className="yyc-audit-field"><span>Action</span>
          <select className="yyc-input" aria-label="Action" value={action} onChange={(e) => { setAction(e.target.value); setPage(0); }}>
            <option value="all">All actions</option>
            {actionsPresent.map((a) => <option key={a} value={a}>{ACTION_LABEL[a] || a}</option>)}
          </select>
        </label>
        <label className="yyc-audit-field"><span>Date</span>
          <select className="yyc-input" aria-label="Date" value={preset} onChange={(e) => { setPreset(e.target.value); setPage(0); }}>
            {PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </label>
        {preset === "custom" && (
          <>
            <label className="yyc-audit-field"><span>From</span><input type="date" className="yyc-input" aria-label="From" value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); setPage(0); }} /></label>
            <label className="yyc-audit-field"><span>To</span><input type="date" className="yyc-input" aria-label="To" value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setPage(0); }} /></label>
          </>
        )}
        <label className="yyc-audit-field yyc-audit-sortsel"><span>Sort</span>
          <select className="yyc-input" aria-label="Sort" value={`${sort.key}:${sort.dir}`} onChange={(e) => { const [key, dir] = e.target.value.split(":"); setSort({ key, dir }); setPage(0); }}>
            {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            {!SORTS.some(([v]) => v === `${sort.key}:${sort.dir}`) && <option value={`${sort.key}:${sort.dir}`}>Custom order</option>}
          </select>
        </label>
        {filtered && <button type="button" className="yyc-btn-secondary yyc-audit-clear" onClick={clear}>Clear filters</button>}
      </div>

      {shown.length === 0 ? (
        <div className="yyc-audit-empty">Nothing matches. {filtered ? "Try a wider date range, or clear the filters." : ""}</div>
      ) : (
        <div className="yyc-audit-wrap" tabIndex={0} role="region" aria-label="Activity table">
          <table className="yyc-audit">
            <thead><tr>{header("at", "Date")}{header("admin", "Person")}{header("action", "Action")}{header("detail", "Details")}</tr></thead>
            <tbody>
              {slice.map((r) => (
                <tr key={r.e.id}>
                  <td data-label="Date" className="yyc-audit-date" title={fmt(r.e.at)}><span>{fmt(r.e.at)}</span><small>{ago(r.ts, now)}</small></td>
                  <td data-label="Person" title={r.e.actor || ""}><span className="yyc-audit-who">{r.admin}</span>{r.e.actorName && r.e.actor ? <small>{r.e.actor}</small> : null}</td>
                  <td data-label="Action">{badge(r.e.action)}</td>
                  <td data-label="Details">{r.detail || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="yyc-audit-foot">
        <div role="status" aria-live="polite" className="yyc-audit-count">
          {shown.length === 0 ? "0 entries" : `Showing ${cur * size + 1}-${Math.min(shown.length, cur * size + size)} of ${shown.length}`}{shown.length !== events.length ? ` (${events.length} in total)` : ""}
        </div>
        <label className="yyc-audit-rows">Rows per page
          <select className="yyc-input" aria-label="Rows per page" value={size} onChange={(e) => { setSize(Number(e.target.value)); setPage(0); }}>
            {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <div className="yyc-audit-pager">
          <button type="button" className="yyc-btn-secondary" onClick={() => setPage(cur - 1)} disabled={cur === 0}>Previous</button>
          <span aria-live="polite">Page {cur + 1} of {pages}</span>
          <button type="button" className="yyc-btn-secondary" onClick={() => setPage(cur + 1)} disabled={cur >= pages - 1}>Next</button>
        </div>
      </div>
      <div className="yyc-audit-note" style={{ color: P.faint }}>
        {retentionDays > 0 ? `Entries are kept for ${keepText(retentionDays)}, then removed automatically.` : "Entries are kept for as long as the database exists."} The latest 1000 are loaded here.
      </div>
    </div>
  );
}

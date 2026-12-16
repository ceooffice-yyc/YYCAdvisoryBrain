// The Gap Log screen (editors and admins). Editors only read it; clearing it, the search index and who-asked-what are for admins.
// Split out of src/App.jsx (PERF-02): the code is unchanged, only moved.
import { useEffect, useState } from "react";
import { P, S } from "../theme.js";
import { Icon } from "../ui/Icon.jsx";
import { SkeletonPage } from "../ui/Skeleton.jsx";
import { searchLine } from "../searchLine.js";

/* Admin: what people asked and how it went (the ask_log table). Filters: refused, thumbs down, answers with figures nobody could match. */
function AskLogPanel({ t }) {
  const [filter, setFilter] = useState("refused");
  const [data, setData] = useState({ filter: null, rows: [] });
  useEffect(() => {
    let off = false;
    window.db.askLog(filter).then((rows) => { if (!off) setData({ filter, rows }); }).catch(() => { if (!off) setData({ filter, rows: [] }); });
    return () => { off = true; };
  }, [filter]);
  const loading = data.filter !== filter;
  const chip = (key, label) => (
    <button key={key} className={filter === key ? "yyc-btn-primary" : "yyc-btn-secondary"} style={{ padding: "6px 12px", fontSize: 12.5 }} onClick={() => setFilter(key)}>{label}</button>
  );
  const badge = (text, bg, fg) => <span style={{ background: bg, color: fg, borderRadius: 999, padding: "1px 9px", fontSize: 11, fontWeight: 650, marginRight: 6 }}>{text}</span>;
  return (
    <div style={{ marginTop: 34 }}>
      <div className="yyc-section-head">
        <div>
          <h2 className="yyc-section-title" style={{ fontSize: 18 }}>{t.askLogTitle}</h2>
          <div className="yyc-section-sub">{t.askLogIntro}</div>
        </div>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        {chip("refused", t.askLogRefused)}
        {chip("down", t.askLogDown)}
        {chip("figures", t.askLogFigures)}
        {chip("all", t.askLogAll)}
      </div>
      {loading ? (
        <SkeletonPage variant="log" label="Loading the question log" />
      ) : data.rows.length === 0 ? (
        <div className="yyc-empty">{t.askLogEmpty}</div>
      ) : (
        <div style={{ ...S.card, overflow: "hidden" }}>
          {data.rows.map((r, i) => (
            <div key={r.id} style={{ padding: "12px 20px", borderTop: i ? `1px solid ${P.line}` : "none" }}>
              <div style={{ fontSize: 14, lineHeight: 1.55 }}>{r.question}</div>
              <div style={{ marginTop: 6 }}>
                {r.error ? badge(t.askLogFailed, P.redSoft, P.redText) : r.answerable === false ? badge(t.askLogNotCovered, P.goldSoft, P.goldDark) : badge(t.askLogAnswered, P.greenSoft, P.greenText)}
                {r.feedback === -1 && badge(t.fbDown, P.redSoft, P.redText)}
                {r.feedback === 1 && badge(t.fbUp, P.greenSoft, P.greenText)}
                {Array.isArray(r.unsupported) && r.unsupported.length > 0 && badge(`${t.askLogFigureTag}: ${r.unsupported.join(", ")}`, P.goldSoft, P.goldDark)}
              </div>
              {r.feedback_note && <div style={{ fontSize: 12.5, color: P.sub, marginTop: 5 }}>“{r.feedback_note}”</div>}
              {r.error && <div style={{ fontSize: 12, color: P.redText, marginTop: 4 }}>{r.error}</div>}
              <div style={{ fontSize: 12, color: P.faint, marginTop: 5 }}>
                {new Date(r.created_at).toLocaleString("en-MY")} · {r.user_email || "?"}{r.mode ? ` · ${r.mode}` : ""}{r.ms ? ` · ${(r.ms / 1000).toFixed(1)}s` : ""}
              </div>
              {searchLine(r, t) && <div style={{ fontSize: 12, color: P.sub, marginTop: 3 }}>{searchLine(r, t)}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* Admin: can Ask the Brain find every material by meaning? Lists the ones that cannot, and repairs them a few at a time (each call has a time limit). */
function IndexPanel({ t, flash }) {
  const [st, setSt] = useState(null);
  const [left, setLeft] = useState(null); // null = idle, a number = repairing
  const load = () => window.db.indexStatus().then(setSt).catch(() => setSt(false));
  useEffect(() => { load(); }, []);
  if (st === null) return <SkeletonPage variant="log" label="Loading the search index status" />;
  if (st === false) return null; // the status could not be read: stay out of the way
  const repair = async () => {
    setLeft(st.problems.length);
    let stuck = [];
    try {
      for (let round = 0; round < 12; round++) { // one call handles a few materials; stop when nothing more can be repaired
        const out = await window.db.indexRepair();
        setLeft(out.left);
        stuck = out.failed;
        if (!out.left || !out.fixed.length) break;
      }
    } catch { /* shown below as still not ready */ }
    setLeft(null);
    await load();
    if (stuck.length) flash(t.indexPartial.replace("{n}", stuck.length).replace("{why}", stuck[0].error), "error");
    else flash(t.indexDone);
  };
  const good = st.problems.length === 0;
  return (
    <div style={{ marginBottom: 28 }}>
      <div className="yyc-section-head">
        <div>
          <h2 className="yyc-section-title" style={{ fontSize: 18 }}>{t.indexTitle}</h2>
          <div className="yyc-section-sub">{t.indexIntro}</div>
        </div>
        {!good && st.embeddings && (
          <button className="yyc-btn-primary" disabled={left !== null} onClick={repair}>{left === null ? t.indexRepair : t.indexRepairing.replace("{left}", left)}</button>
        )}
      </div>
      <div role="status" style={{ ...S.card, padding: "12px 20px", fontSize: 14, color: good ? P.green : P.goldDark }}>
        {!st.embeddings ? t.indexNoKey : good ? t.indexAllGood.replace("{n}", st.total) : t.indexSome.replace("{ok}", st.searchable).replace("{n}", st.total)}
        {st.embeddings && st.problems.map((p) => (
          <div key={p.id} style={{ marginTop: 6, fontSize: 13, color: P.sub }}>
            <span style={{ background: P.goldSoft, color: P.goldDark, borderRadius: 999, padding: "1px 9px", fontSize: 11, fontWeight: 650, marginRight: 8 }}>{t.indexState[p.state] || p.state}</span>{p.title}
          </div>
        ))}
      </div>
    </div>
  );
}

export function GapPanel({ t, flash, setConfirm, isAdmin }) {
  const [log, setLog] = useState(null);
  useEffect(() => { (async () => { try { setLog(await window.db.gapList()); } catch { setLog([]); } })(); }, []);
  const clear = () => {
    setConfirm({
      message: t.clearGap + "?",
      onConfirm: async () => { // soft delete: the entries stay in storage, marked deleted
        await window.db.gapClear(); setLog([]); flash("Gaps records are removed.");
      },
    });
  };
  if (log === null) return <SkeletonPage variant="log" label="Loading the gap log" />;
  const shown = log;
  return (
    <div>
      <div className="yyc-section-head">
        <div>
          <h1 className="yyc-section-title">{t.tabs.gap}</h1>
          <div className="yyc-section-sub">{t.gapIntro}</div>
        </div>
        {isAdmin && shown.length > 0 && (
          <button className="yyc-btn-secondary yyc-iconify" onClick={clear} title={t.clearGap}><Icon name="trash" size={15} /> <span className="yyc-btn-label">{t.clearGap}</span></button>
        )}
      </div>

      {shown.length === 0 ? (
        <div className="yyc-empty">
          <div className="yyc-empty-icon"><Icon name="alert" size={22} /></div>
          {t.gapEmpty}
        </div>
      ) : (
        <div style={{ ...S.card, overflow: "hidden" }}>
          {[...shown].reverse().map((g, i) => (
            <div key={i} style={{ padding: "14px 20px", borderTop: i ? `1px solid ${P.line}` : "none" }}>
              <div style={{ fontSize: 14, lineHeight: 1.55 }}>{g.q}</div>
              <div style={{ fontSize: 12, color: P.faint, marginTop: 4 }}>{new Date(g.at).toLocaleString("en-MY")}</div>
            </div>
          ))}
        </div>
      )}
      {isAdmin && window.db?.indexStatus && <div style={{ marginTop: 34 }}><IndexPanel t={t} flash={flash} /></div>}
      {isAdmin && window.db?.askLog && <AskLogPanel t={t} />}
    </div>
  );
}
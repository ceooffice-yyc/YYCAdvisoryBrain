// The "Sources" panel under an AI answer: the library references, the online sources and "Why this answer" in one place.
// It replaces three separate things that used to sit under every answer (a row of reference buttons, a list of online links, a "Why this answer" toggle),
// so the answer itself stays easy to read. It opens from the Sources button in the answer's toolbar.
import { P } from "../theme.js";
import { citationLabel } from "../lib/levers.js";
import { Icon } from "../ui/Icon.jsx";
import { CiteLink } from "../ui/CiteLink.jsx";

const safeHref = (u) => (/^https?:\/\//i.test(String(u || "")) ? u : undefined);

export function SourcesPanel({ id, m, t, openPreview }) {
  const lib = m.citations || [];
  const web = (m.web && Array.isArray(m.web.sources) ? m.web.sources : []);
  const queries = m.web && Array.isArray(m.web.queries) ? m.web.queries : [];
  const evidence = m.evidence || [];
  const retrieved = m.retrieved || [];
  return (
    <div id={id} className="yyc-why-panel yyc-src-panel" role="region" aria-label={t.srcTitle}>
      {lib.length > 0 && (
        <div className="yyc-src-group">
          <div className="yyc-web-sub">{t.srcLibrary} ({lib.length})</div>
          <div className="yyc-cites">
            {lib.map((c, j) => {
              const label = citationLabel(c);
              return (
                <CiteLink key={j} cite={c} evidence={evidence} onOpen={openPreview} className="yyc-cite-btn">
                  {m.marked ? <span className="yyc-cite-n">{j + 1}</span> : <Icon name="file" size={11} />}
                  <span className="yyc-cite-text">{label.full}</span>
                </CiteLink>
              );
            })}
          </div>
        </div>
      )}

      {web.length > 0 && (
        <div className="yyc-src-group">
          <div className="yyc-web-sub">{t.srcWeb} ({web.length})</div>
          <ol className="yyc-src-list">
            {web.map((s) => (
              <li key={s.n}>
                <a href={safeHref(s.url)} target="_blank" rel="noopener noreferrer"><Icon name="link" size={11} /> <span className="yyc-web-n">[W{s.n}]</span> {s.title}</a>
                {s.domain && <span className="yyc-web-domain"> · {s.domain}</span>}
              </li>
            ))}
          </ol>
          {queries.length > 0 && <div className="yyc-web-queries">{t.webSearchedFor}: {queries.join("; ")}</div>}
        </div>
      )}

      {(evidence.length > 0 || retrieved.length > 0) && (
        <div className="yyc-src-group">
          <div className="yyc-web-sub">{t.whyThis}</div>
          {evidence.map((e, k) => {
            const barColor = e.relevance >= 70 ? P.green : e.relevance >= 40 ? P.gold : P.red;
            return (
              <div key={k} className="yyc-why-row" onClick={() => openPreview(e.doc_id, e.section, e.record_id)}>
                <div className="yyc-why-row-head">
                  <span className="yyc-why-doc"><Icon name="file" size={11} /> {e.doc_title}{e.section ? ` · ${e.section}` : ""}</span>
                  <span className="yyc-why-pct" style={{ color: barColor }}>{e.relevance}% {t.evidenceMatch}</span>
                </div>
                {e.passage && <div className="yyc-why-passage">"{e.passage}"</div>}
                <div className="yyc-why-bar"><div style={{ width: `${e.relevance}%`, background: barColor }} /></div>
              </div>
            );
          })}
          {retrieved.length > 0 && <div className="yyc-why-checked">{t.checkedDocs}: {retrieved.map((r) => r.title).join(" · ")}</div>}
        </div>
      )}
    </div>
  );
}

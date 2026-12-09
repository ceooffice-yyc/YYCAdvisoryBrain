// The "Online research" box under an Ask the Brain answer (shown when the "Search online" switch was on).
// It always says it comes from the web and is not verified by YYC, names the company it researched ("Researched as"), lets the person correct it
// ("Wrong company?"). The online sources themselves are listed in the answer's Sources panel (src/screens/SourcesPanel.jsx); the [W1] tags here link to them.
import { useState } from "react";
import { Icon } from "../ui/Icon.jsx";
import { MarkdownLite } from "../ui/MarkdownLite.jsx";
import { CausePicker } from "./CausePicker.jsx";

export function WebResearch({ web, t, onRerun, onFind, busy }) {
  const [asking, setAsking] = useState(false);
  const [name, setName] = useState("");
  if (!web || !web.status) return null;
  const ok = web.status === "ok" || web.status === "partial";
  const canCorrect = ok || web.status === "skipped";
  const sources = Array.isArray(web.sources) ? web.sources : [];
  const notes = Array.isArray(web.notes) ? web.notes : [];
  const company = web.company || {};
  const submit = (e) => { e.preventDefault(); const v = name.trim(); if (!v || busy) return; setAsking(false); setName(""); onRerun(v); };

  return (
    <section className="yyc-web" aria-label={t.webSection}>
      <div className="yyc-web-head">
        <Icon name="search" size={13} />
        <b>{t.webSection}</b>
        {ok && <span className="yyc-web-badge">{t.webExternal}</span>}
      </div>

      {notes.length > 0 && <div className="yyc-web-notes" role="status">{notes.map((n, i) => <div key={i}>{n}</div>)}</div>}

      {canCorrect && (
        <div className="yyc-web-who">
          {ok && (company.matched || company.asked) && (
            <span>
              {t.webResearchedAs}: <b>{company.matched || company.asked}</b>
              {company.confidence && company.confidence !== "high" && <span className={`yyc-web-conf is-${company.confidence}`}>{t.webConf[company.confidence] || company.confidence}</span>}
            </span>
          )}
          <button type="button" className="yyc-chip-btn" onClick={() => setAsking((v) => !v)} aria-expanded={asking} disabled={busy}>{t.webWrong}</button>
        </div>
      )}
      {asking && (
        <form className="yyc-web-form" onSubmit={submit}>
          <input className="yyc-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder={t.webWrongAsk} aria-label={t.webWrongAsk} autoFocus />
          <button type="submit" className="yyc-btn-primary" disabled={!name.trim() || busy}>{t.webWrongGo}</button>
        </form>
      )}

      {web.snapshot && (
        <div className="yyc-web-block">
          <div className="yyc-web-sub">{t.webSnapshot}</div>
          <MarkdownLite text={web.snapshot} sources={sources} />
        </div>
      )}
      {ok && <CausePicker causes={web.causes} sources={sources} t={t} busy={busy} onFind={(chosen) => onFind(chosen, web.issue)} />}
      {web.solutions && (
        <div className="yyc-web-block">
          <MarkdownLite text={web.solutions} sources={sources} />
        </div>
      )}
    </section>
  );
}

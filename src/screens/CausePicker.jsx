// "Possible causes" inside the online research box: tick the ones that are true, add what the client said, then search our own materials for them.
// Nothing is ticked to begin with: what was found on the web is a suggestion until the advisor agrees with it.
import { useState } from "react";

const MAX = 5;

export function CausePicker({ causes = [], sources = [], t, busy, onFind }) {
  const [ticked, setTicked] = useState([]); // texts of the ticked causes
  const [own, setOwn] = useState([]);       // typed by the advisor
  const [typed, setTyped] = useState("");
  const all = [...causes.map((c) => ({ ...c, from: "web" })), ...own.map((text) => ({ text, from: "you" }))];
  const chosen = all.filter((c) => ticked.includes(c.text));
  const full = chosen.length >= MAX;

  const toggle = (text) => setTicked((list) => (list.includes(text) ? list.filter((x) => x !== text) : [...list, text]));
  const add = (e) => {
    e.preventDefault();
    const v = typed.trim();
    if (!v || full) return;
    if (!all.some((c) => c.text === v)) setOwn((list) => [...list, v]);
    setTicked((list) => (list.includes(v) ? list : [...list, v]));
    setTyped("");
  };

  return (
    <div className="yyc-web-block yyc-causes">
      <div className="yyc-web-sub">{t.causeTitle}</div>
      <div className="yyc-cause-hint">{causes.length ? t.causeHint : t.causeNone}</div>
      {all.map((c) => (
        <div key={`${c.from}:${c.text}`} className="yyc-cause">
          <label>
            <input type="checkbox" checked={ticked.includes(c.text)} disabled={full && !ticked.includes(c.text)} onChange={() => toggle(c.text)} />
            <span>{c.text} <em>{c.from === "you" ? t.causeYours : c.kind === "reported" ? t.causeReported : t.causeTypical}</em></span>
          </label>
          {(c.sources || []).map((n) => {
            const s = sources.find((x) => x.n === n);
            return s ? <a key={n} href={s.url} target="_blank" rel="noopener noreferrer" title={s.title}>W{n}</a> : null;
          })}
        </div>
      ))}
      <form className="yyc-web-form" onSubmit={add}>
        <input className="yyc-input" value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={200} placeholder={t.causeAdd} aria-label={t.causeAdd} />
        <button type="submit" className="yyc-chip-btn" disabled={!typed.trim() || full}>{t.causeAddBtn}</button>
      </form>
      <button type="button" className="yyc-btn-primary yyc-cause-go" disabled={!chosen.length || busy} onClick={() => onFind(chosen.map(({ text, from }) => ({ text, from })))}>{t.causeFind}</button>
    </div>
  );
}

// What Ask the Brain is doing, shown as it works, and afterwards "How this answer was made": folded away until clicked, with what each
// step did and how long it took. The steps come from the server as they happen (server/ask/steps.js); nothing here is a timed animation.

import { useEffect, useState } from "react";
import { BusyMark } from "../ui/BusyMark.jsx";

const fill = (text, values) => String(text || "").replace(/\{(\w+)\}/g, (_, k) => (values[k] ?? ""));
const seconds = (ms) => (ms < 100 ? "<0.1 s" : `${(ms / 1000).toFixed(1)} s`);

/* The "at work" mark: the same open book with a page turning as on a busy button. Decoration only: the words beside it say what is happening. */
function WorkMark() {
  return <span className="yyc-think-book"><BusyMark /></span>;
}

const ORDER = ["understand", "search", "write", "check"];

/* `step` is the latest progress event (null before the first one); `found` is what the search turned up, once it has. The seconds are the real
   time waited so far. The draft lines appear only while the server says the answer is being written. */
export function ThinkingLive({ t, step, found, note }) {
  const k = t.think;
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setElapsed(Date.now() - started), 100);
    return () => clearInterval(timer);
  }, []);
  let text = k.starting;
  if (step) text = k.live[step.id] || k.starting;
  if (step && step.id === "write" && found) text = fill(k.writingFrom, { passages: found.passages, materials: found.materialCount });
  const at = !step ? -1 : step.id === "online" ? ORDER.length : ORDER.indexOf(step.id);
  return (
    <div className="yyc-typing">
      <div className="yyc-think-row">
        <WorkMark />
        <div className="yyc-think-body">
          <div className="yyc-think-live" role="status">
            <span className="yyc-think-line" key={text}>{text}</span>
          </div>
          <div className="yyc-think-meta">
            <span className="yyc-think-bar" aria-hidden="true">
              {ORDER.map((id, i) => <i key={id} className={i < at ? "is-done" : i === at ? "is-now" : ""} />)}
            </span>
            <span className="yyc-think-time" aria-hidden="true">{(elapsed / 1000).toFixed(1)} s</span>
            {note && <span className="yyc-typing-note" role="status">{note}</span>}
          </div>
        </div>
      </div>
      {step && step.id === "write" && (
        <div className="yyc-think-draft" aria-hidden="true"><b /><b /><b /></div>
      )}
    </div>
  );
}

function detail(k, step) {
  const i = step.info || {};
  if (step.id === "understand") return [fill(k.readAs, { q: i.standalone }), i.keywords && i.keywords.length ? fill(k.words, { words: i.keywords.join(", ") }) : ""];
  if (step.id === "search") {
    const more = i.materialCount - (i.materials || []).length;
    return [fill(k.searched, i), i.materials && i.materials.length ? fill(k.from, { names: i.materials.join(", ") + (more > 0 ? fill(k.more, { n: more }) : "") }) : k.nothing];
  }
  if (step.id === "write") return [fill(k.wrote, i)];
  if (step.id === "check") {
    if (!i.covered) return [k.notCovered];
    return [fill(k.cited, { n: i.sources }), i.unmatched ? fill(k.unmatched, { n: i.unmatched }) : k.matched];
  }
  if (step.id === "online") return [fill(k.online, { company: i.company || k.noCompany, n: i.sources })];
  return [];
}

export function ThinkingSummary({ t, thinking }) {
  const k = t.think;
  if (!thinking || !thinking.steps || !thinking.steps.length) return null;
  return (
    <details className="yyc-think">
      <summary>
        <span>{k.title}</span>
        <span className="yyc-think-time">{seconds(thinking.ms)}</span>
      </summary>
      <ol>
        {thinking.steps.map((step) => (
          <li key={step.id}>
            <div className="yyc-think-head">
              <b>{k.names[step.id] || step.id}</b>
              <span className="yyc-think-time">{seconds(step.ms)}</span>
            </div>
            {detail(k, step).filter(Boolean).map((line, n) => <div key={n} className="yyc-think-detail">{line}</div>)}
          </li>
        ))}
      </ol>
      {thinking.model && <div className="yyc-think-model">Written by {thinking.model.label}{thinking.model.fellBack ? " (the fallback model, because the main one could not answer)" : ""}</div>}
    </details>
  );
}

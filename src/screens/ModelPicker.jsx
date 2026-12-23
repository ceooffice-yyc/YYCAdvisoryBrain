// The AI model chip in the question box of Ask the Brain, left of Ask / Stop. Every signed-in person can use it: it opens a list of the models the admin switched on
// (a popover on a computer, a bottom sheet on a phone). The model marked "Recommended" is what a person gets until they choose another. The choice applies from the next
// message and is remembered on the server. Admins also see "Manage models…", which opens the list editor (downloaded only then).
// Closing: Escape, the close button, picking a model, or a click or tap anywhere outside.
import { Component, Suspense, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../ui/Icon.jsx";
import { ModelIcon } from "../ui/ModelIcon.jsx";
import { lazyScreen } from "../lazyScreen.js";

const ManageModelsModal = lazyScreen(() => import("./ManageModelsModal.jsx"), "ManageModelsModal");

/* if the editor cannot be downloaded the picker must not break: say so and close it */
class EditorGuard extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFail(); }
  render() { return this.state.failed ? null : this.props.children; }
}

const SHEET_QUERY = "(max-width: 599px)";
const isSheet = () => !!(window.matchMedia && window.matchMedia(SHEET_QUERY).matches);

export function ModelPicker({ models, flash }) {
  const { data, chosen, effective, choose, reload } = models;
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState(isSheet);
  const [manage, setManage] = useState(false);
  const wrap = useRef(null);
  const chip = useRef(null);
  const list = useRef(null);
  const titleId = useId();

  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const mq = window.matchMedia(SHEET_QUERY);
    const on = () => setSheet(mq.matches);
    mq.addEventListener ? mq.addEventListener("change", on) : mq.addListener(on);
    return () => { mq.removeEventListener ? mq.removeEventListener("change", on) : mq.removeListener(on); };
  }, []);

  const close = (back = true) => { setOpen(false); if (back) chip.current?.focus(); };
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
    // a click or tap anywhere outside the picker closes it (on a phone the dimmed area behind the sheet counts as outside)
    const onDown = (e) => { if (wrap.current && !wrap.current.contains(e.target) && !(e.target.closest && e.target.closest(".yyc-mp-sheet"))) close(false); };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onDown, true);
    return () => { document.removeEventListener("keydown", onKey, true); document.removeEventListener("pointerdown", onDown, true); };
  }, [open]);
  useEffect(() => { if (open) { const el = list.current && (list.current.querySelector('[aria-checked="true"]:not([disabled])') || list.current.querySelector("button:not([disabled])")); el?.focus(); } }, [open]);

  if (!data || !effective) return null;
  const admin = !!data.canManage;
  if (!admin && data.models.length < 2) return null; // one model: nothing to choose (the answer note still names it)

  const pick = (m) => { if (m.ready === false) return; choose(m.id); close(); if (flash) flash(`${m.label} will write your next answers${m.id === data.recommended ? " (the recommended one)" : ""}.`); };
  const onListKey = (e) => {
    if (!["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    const items = [...list.current.querySelectorAll("button:not([disabled])")];
    const at = items.indexOf(document.activeElement);
    if (at < 0 || !items.length) return;
    e.preventDefault();
    const next = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : (at + (e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : items.length - 1)) % items.length;
    items[next].focus();
  };

  const selectedId = chosen || data.recommended;
  const panel = (
    <div className={sheet ? "yyc-mp-sheet" : "yyc-mp-pop"} role="dialog" aria-modal={sheet ? "true" : undefined} aria-labelledby={titleId} id={`${titleId}-panel`}>
      {sheet && <div className="yyc-mp-grab" aria-hidden="true" />}
      <div className="yyc-mp-head">
        <div>
          <div id={titleId} className="yyc-mp-title">Model</div>
          <div className="yyc-mp-sub">Used from your next message.</div>
        </div>
        <button type="button" className="yyc-icon-btn" onClick={() => close()} aria-label="Close"><Icon name="close" size={13} /></button>
      </div>
      <div className="yyc-mp-list" role="radiogroup" aria-label="Model" ref={list} onKeyDown={onListKey}>
        {data.models.map((m) => {
          const on = m.id === selectedId;
          const off = m.ready === false;
          return (
            <button key={m.id} type="button" role="radio" aria-checked={on} disabled={off} tabIndex={on ? 0 : -1} className={`yyc-mp-opt${on ? " is-on" : ""}`} onClick={() => pick(m)}>
              <ModelIcon model={m} size={20} framed />
              <span className="yyc-mp-opt-text">
                <span className="yyc-mp-opt-name">
                  <span className="yyc-mp-nm">{m.label}{m.google && <span className="yyc-mp-google" title="Library passages are sent to Google" role="img" aria-label="Sent to Google"><Icon name="globe" size={12} /></span>}</span>
                  {m.id === data.recommended && <span className="yyc-mp-tag">Recommended</span>}
                </span>
                {m.desc && <span className="yyc-mp-opt-desc">{m.desc}</span>}
                {off && <span className="yyc-mp-state">Not set up on the server</span>}
              </span>
              <span className="yyc-mp-tick" aria-hidden="true"><Icon name="check" size={12} stroke={3} /></span>
            </button>
          );
        })}
      </div>
      {admin && (
        <div className="yyc-mp-foot">
          <button type="button" className="yyc-mp-manage" onClick={() => { setOpen(false); setManage(true); }}><Icon name="sliders" size={14} /> Manage models…</button>
        </div>
      )}
    </div>
  );

  return (
    <div className="yyc-mp" ref={wrap}>
      <button ref={chip} type="button" className="yyc-mp-chip" title={effective.label} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? `${titleId}-panel` : undefined}
        aria-label={`AI model: ${effective.label}${effective.id === data.recommended ? ", recommended" : ""}. Change`} onClick={() => (open ? close() : setOpen(true))}>
        <ModelIcon model={effective} size={16} />
        <span className="yyc-mp-chip-text">{effective.label}</span>
        <span className="yyc-mp-chev" aria-hidden="true"><Icon name="chevronDown" size={15} stroke={2.2} /></span>
      </button>
      {open && !sheet && panel}
      {open && sheet && createPortal(<div className="yyc-modal-backdrop yyc-mp-bd" onClick={() => close()}><div onClick={(e) => e.stopPropagation()} className="yyc-mp-sheet-box">{panel}</div></div>, document.body)}
      {manage && (
        <EditorGuard onFail={() => { setManage(false); if (flash) flash("The model list could not be opened. Check your connection and try again.", "error"); }}>
          <Suspense fallback={null}>
            <ManageModelsModal flash={flash} onClose={() => { setManage(false); chip.current?.focus(); }} onSaved={reload} />
          </Suspense>
        </EditorGuard>
      )}
    </div>
  );
}

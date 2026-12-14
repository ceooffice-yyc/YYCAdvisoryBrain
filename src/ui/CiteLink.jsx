// A reference in an answer (the small number, or a line under Sources) with a preview card.
// Mouse: rest on it to see the card, click to open the material. Keyboard: the card shows on focus, Enter opens the material.
// Touch (no hover): the first tap shows the card, which has an "Open document" button.
// The card is drawn at the end of the page and placed by hand, so no chat bubble or scrolling box can clip it or cover it.

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const GAP = 8; // from the reference, and from the edges of the screen
const OPEN_AFTER = 300;
const CLOSE_AFTER = 200; // long enough to move the mouse onto the card

let closeOther = null; // one card at a time

/* the passage that goes with a reference: the same strategy record, or the same section of the same material */
function excerptFor(cite, evidence) {
  const list = evidence || [];
  const hit = cite.record_id
    ? list.find((e) => e.record_id === cite.record_id)
    : list.find((e) => !e.record_id && e.doc_id === cite.doc_id && (e.section || "") === (cite.section || ""));
  return hit?.passage || cite.claim || "";
}

/* Under the reference when it fits, else above, else on the roomier side and scrolling. Never past a screen edge or the phone's bottom menu. */
function place(anchor, card) {
  const a = anchor.getBoundingClientRect();
  const vw = document.documentElement.clientWidth;
  const vh = window.visualViewport?.height || window.innerHeight;
  const bottom = vh - (document.querySelector(".yyc-botnav")?.offsetHeight || 0) - GAP;
  if (a.bottom < 0 || a.top > bottom) return null; // the reference was scrolled out of sight
  const width = Math.min(320, vw - GAP * 2);
  card.style.width = `${width}px`;
  card.style.maxHeight = "";
  const height = card.offsetHeight;
  const below = bottom - a.bottom - GAP;
  const above = a.top - GAP * 2;
  const down = height <= below || (height > above && below >= above);
  const room = Math.max(96, down ? below : above);
  return {
    width,
    maxHeight: room,
    left: Math.min(Math.max(a.left + a.width / 2 - width / 2, GAP), vw - width - GAP),
    top: down ? a.bottom + GAP : Math.max(GAP, a.top - GAP - Math.min(height, room)),
  };
}

export function CiteLink({ cite, evidence, onOpen, className, label, children }) {
  const [open, setOpen] = useState(false);
  const anchor = useRef(null);
  const card = useRef(null);
  const timer = useRef(0);
  const touched = useRef(false);
  const id = useId();

  const later = (value, ms) => { clearTimeout(timer.current); timer.current = setTimeout(() => setOpen(value), ms); };
  const now = (value) => { clearTimeout(timer.current); setOpen(value); };
  const openDocument = () => { now(false); onOpen(cite.doc_id, cite.section, cite.record_id); };
  useEffect(() => () => clearTimeout(timer.current), []);

  useLayoutEffect(() => {
    if (!open) return undefined;
    const close = () => setOpen(false);
    closeOther?.();
    closeOther = close;
    const put = () => {
      const box = card.current;
      if (!box) return;
      const at = place(anchor.current, box);
      if (!at) { close(); return; }
      Object.assign(box.style, { left: `${at.left}px`, top: `${at.top}px`, width: `${at.width}px`, maxHeight: `${at.maxHeight}px`, visibility: "visible" });
    };
    put();
    const outside = (e) => { if (!card.current?.contains(e.target) && !anchor.current?.contains(e.target)) close(); };
    const esc = (e) => { if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); close(); } }; // only the card closes
    const scrolled = (e) => { if (!card.current?.contains(e.target)) put(); };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", esc, true);
    window.addEventListener("scroll", scrolled, true);
    window.addEventListener("resize", put);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", esc, true);
      window.removeEventListener("scroll", scrolled, true);
      window.removeEventListener("resize", put);
      if (closeOther === close) closeOther = null;
    };
  }, [open]);

  const excerpt = open ? excerptFor(cite, evidence) : "";
  return (
    <>
      <button
        ref={anchor} type="button" className={className} aria-label={label} aria-expanded={open} aria-controls={open ? id : undefined}
        onPointerEnter={(e) => { if (e.pointerType === "mouse") later(true, OPEN_AFTER); }}
        onPointerLeave={(e) => { if (e.pointerType === "mouse") later(false, CLOSE_AFTER); }}
        onPointerDown={(e) => { touched.current = e.pointerType !== "mouse"; }}
        onFocus={(e) => { if (e.target.matches(":focus-visible")) now(true); }}
        onBlur={(e) => { if (!card.current?.contains(e.relatedTarget) && !touched.current) now(false); }}
        onClick={(e) => {
          if (e.detail !== 0 && touched.current) now(!open); // a finger: show the card first
          else openDocument(); // a mouse click, or Enter on the keyboard
        }}
      >
        {children}
      </button>
      {open && createPortal(
        <div
          ref={card} id={id} className="yyc-peek" role="dialog" aria-label={`Preview of ${cite.doc_title}`}
          onPointerEnter={() => clearTimeout(timer.current)}
          onPointerLeave={(e) => { if (e.pointerType === "mouse") later(false, CLOSE_AFTER); }}
        >
          <div className="yyc-peek-title">{cite.doc_title}</div>
          {cite.section && <div className="yyc-peek-section">{cite.section}</div>}
          {excerpt
            ? <><div className="yyc-peek-label">From this source</div><div className="yyc-peek-text">{excerpt}</div></>
            : <div className="yyc-peek-text">Open the document to read this part.</div>}
          <button type="button" className="yyc-peek-open" onClick={openDocument}>Open document</button>
        </div>,
        document.querySelector(".yyc-root") || document.body,
      )}
    </>
  );
}

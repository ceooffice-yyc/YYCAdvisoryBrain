// The answer while it is being written. It keeps the changing text to itself, so only this bubble is redrawn as the words arrive and the
// rest of the chat (every earlier answer) is left alone.

import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { BrandMark } from "../ui/BrandMark.jsx";
import { MarkdownLite } from "../ui/MarkdownLite.jsx";

/* Keeps the newest words in view until the reader moves up to look at something, and again once they come back down.
   On a wide screen the chat box scrolls; on a phone the box grows instead and the whole page scrolls. */
function useFollow(text, row, scroller) {
  const following = useRef(true);
  useEffect(() => {
    let touchY = 0;
    const leave = () => { following.current = false; };
    const wheel = (e) => { if (e.deltaY < 0) leave(); };
    const start = (e) => { touchY = e.touches[0]?.clientY ?? 0; };
    const move = (e) => { if ((e.touches[0]?.clientY ?? 0) > touchY + 8) leave(); }; // the finger moves down: the page goes up
    const key = (e) => { if (["PageUp", "ArrowUp", "Home"].includes(e.key) && e.target.tagName !== "INPUT") leave(); };
    const listeners = [["wheel", wheel], ["touchstart", start], ["touchmove", move], ["keydown", key]];
    listeners.forEach(([name, f]) => window.addEventListener(name, f, { passive: true }));
    return () => listeners.forEach(([name, f]) => window.removeEventListener(name, f));
  }, []);

  useLayoutEffect(() => {
    if (!text) { following.current = true; return; } // a new answer follows again
    const box = scroller.current;
    const el = row.current;
    if (!box || !el) return;
    if (box.scrollHeight > box.clientHeight + 1) {
      const below = box.scrollHeight - box.scrollTop - box.clientHeight;
      if (below < 2) following.current = true;
      if (following.current && below < 140) box.scrollTo({ top: box.scrollHeight, behavior: "instant" });
      return;
    }
    const bar = document.querySelector(".yyc-botnav")?.offsetHeight || 0; // the phone's bottom menu covers part of the screen
    const view = window.visualViewport?.height || window.innerHeight;
    const stop = document.querySelector(".yyc-stop")?.getBoundingClientRect(); // floating on a phone: the words stop above it
    const covered = stop && stop.top < view ? Math.max(bar, view - stop.top) : bar;
    const over = el.getBoundingClientRect().bottom - (view - covered - 8);
    if (over <= 0) { following.current = true; return; }
    if (!following.current) return;
    el.scrollIntoView({ block: "end", behavior: "instant" });
  }, [text, row, scroller]);
}

export function DraftAnswer({ store, scroller, note }) {
  const text = useSyncExternalStore(store.subscribe, store.get);
  const row = useRef(null);
  useFollow(text, row, scroller);
  if (!text) return null;
  return (
    <div className="yyc-msg-row yyc-draft-row" ref={row}>
      <div className="yyc-avatar is-ai"><BrandMark size={32} /></div>
      <div style={{ maxWidth: "82%" }}>
        <div className="yyc-bubble is-ai yyc-draft"><MarkdownLite text={text} /></div>
        <div className="yyc-draft-note" role="status">{note}</div>
      </div>
    </div>
  );
}

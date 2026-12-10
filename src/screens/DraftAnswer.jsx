// The answer while it is being written. It keeps the changing text to itself, so only this bubble is redrawn as the words arrive and the
// rest of the chat (every earlier answer) is left alone.

import { useLayoutEffect, useSyncExternalStore } from "react";
import { Icon } from "../ui/Icon.jsx";
import { MarkdownLite } from "../ui/MarkdownLite.jsx";

/* `scroller` is the chat box: the newest words are kept in view, without an animation, unless the reader has scrolled up. */
export function DraftAnswer({ store, scroller, note }) {
  const text = useSyncExternalStore(store.subscribe, store.get);
  useLayoutEffect(() => {
    const box = scroller.current;
    if (box && box.scrollHeight - box.scrollTop - box.clientHeight < 140) box.scrollTo({ top: box.scrollHeight, behavior: "instant" });
  }, [text, scroller]);
  if (!text) return null;
  return (
    <div className="yyc-msg-row">
      <div className="yyc-avatar is-ai"><Icon name="brain" size={13} /></div>
      <div style={{ maxWidth: "82%" }}>
        <div className="yyc-bubble is-ai yyc-draft"><MarkdownLite text={text} /></div>
        <div className="yyc-draft-note" role="status">{note}</div>
      </div>
    </div>
  );
}

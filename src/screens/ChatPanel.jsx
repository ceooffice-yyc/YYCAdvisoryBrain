// The Ask the Brain screen.
// Split out of src/App.jsx (PERF-02): the code is unchanged, only moved.
import { useEffect, useMemo, useRef, useState } from "react";
import { makeLocalRetriever } from "../../server/ask/localRetrieval.js";
import { runAsk } from "../../server/ask/pipeline.js";
import { isSmallTalk, smallTalkReply } from "../../server/ask/router.js";
import { isMore } from "../../server/ask/quick.js";
import { findNames } from "../../server/ask/names.js";
import { createReveal } from "../lib/reveal.js";
import { abortable } from "../lib/abortable.js";
import { DraftAnswer } from "./DraftAnswer.jsx";
import { BrandMark } from "../ui/BrandMark.jsx";
import { Avatar } from "../ui/Avatar.jsx";
import { createDraftStore } from "../lib/draftStore.js";
import { askAI, describeAskError } from "../lib/ai.js";
import { P } from "../theme.js";
import { Icon } from "../ui/Icon.jsx";
import { Skeleton } from "../ui/Skeleton.jsx";
import { ThinkingLive, ThinkingSummary } from "./Thinking.jsx";
import { CopyButton } from "../ui/CopyButton.jsx";
import { formatAnswer } from "../lib/copy.js";
import { MarkdownLite } from "../ui/MarkdownLite.jsx";
import { WebResearch } from "./WebResearch.jsx";
import { SourcesPanel } from "./SourcesPanel.jsx";
import { ModelPicker } from "./ModelPicker.jsx";
import { useModels } from "../lib/useModels.js";

/* the question box, WebSearch and the model picker have their own styles here (this screen is downloaded on demand, so the first page does not carry them) */
const COMPOSER_STYLES = `
/* Ask the Brain's question box: WebSearch | question | model chip | Ask. On a phone it is two rows: the question, a thin line, then the tools. */
.yyc-chat-head-tools { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; justify-content: flex-end; }
.yyc-composer { flex: 1 1 100%; box-sizing: border-box; min-width: 0; display: flex; align-items: center; gap: 10px; padding: 7px; border: 1.5px solid ${P.lineDark}; border-radius: 22px; background: ${P.card}; box-shadow: ${P.s1}; position: relative; transition: border-color .15s, box-shadow .15s; }
.yyc-composer:focus-within { border-color: ${P.title}; box-shadow: ${P.focus}; }
.yyc-composer .yyc-chat-input, .yyc-composer .yyc-chat-input:focus { border: 0; background: transparent; box-shadow: none; padding: 8px 6px; border-radius: 8px; flex: 1 1 0; min-width: 0; }
.yyc-cmp-vr { flex: none; width: 1px; align-self: stretch; margin: 6px 0; background: ${P.lineDark}; }
.yyc-cmp-hr { display: none; }
.yyc-composer .yyc-send.yyc-btn-primary { background: ${P.brandFill}; border-radius: 14px; }
.yyc-composer .yyc-send.yyc-btn-primary:disabled { background: ${P.faint}; }
.yyc-web-note { display: flex; align-items: center; gap: 6px; margin: 0 4px; font-size: 12.5px; line-height: 1.4; color: ${P.sub}; flex: 1 1 100%; }
@media (min-width: 600px) { .yyc-web-note { display: none; } }
/* WebSearch: an icon pill. On: darker border and text and the small switch slides over; the width never changes. The description shows on hover or focus. */
.yyc-wsw { position: relative; display: inline-flex; flex: none; }
.yyc-ws { --ws-bg: ${P.card}; display: inline-flex; align-items: center; gap: 9px; min-height: 42px; padding: 0 12px 0 11px; border-radius: 999px; border: 1.5px solid ${P.lineDark}; background: ${P.card}; color: ${P.sub}; font-family: inherit; font-size: 13.5px; font-weight: 600; white-space: nowrap; cursor: pointer; transition: background .15s, border-color .15s, color .15s; }
.yyc-ws svg { flex: none; }
.yyc-ws .yyc-ws-lens { fill: var(--ws-bg); }
.yyc-ws:hover { border-color: ${P.faint}; color: ${P.ink}; }
.yyc-ws[aria-checked="true"] { --ws-bg: ${P.wash}; background: ${P.wash}; border-color: ${P.title}; color: ${P.title}; }
.yyc-ws:focus-visible { outline: none; box-shadow: ${P.focus}; }
.yyc-ws[aria-disabled="true"] { opacity: .55; cursor: not-allowed; }
.yyc-ws-mini { position: relative; flex: none; width: 24px; height: 15px; border-radius: 99px; background: ${P.lineDark}; transition: background .15s; }
.yyc-ws-mini::after { content: ""; position: absolute; top: 2px; left: 2px; width: 11px; height: 11px; border-radius: 50%; background: ${P.card}; transition: transform .15s; }
.yyc-ws[aria-checked="true"] .yyc-ws-mini { background: ${P.title}; }
.yyc-ws[aria-checked="true"] .yyc-ws-mini::after { transform: translateX(9px); }
.yyc-ws-tip { position: absolute; z-index: 60; bottom: calc(100% + 10px); left: 0; box-sizing: border-box; width: 250px; max-width: 80vw; padding: 9px 12px; border-radius: 12px; background: ${P.title}; color: ${P.card}; font-size: 12.5px; line-height: 1.45; font-weight: 500; box-shadow: ${P.s3}; opacity: 0; visibility: hidden; transform: translateY(4px); transition: opacity .15s, transform .15s, visibility .15s; pointer-events: none; }
.yyc-ws-tip::after { content: ""; position: absolute; top: 100%; left: 22px; border: 6px solid transparent; border-top-color: ${P.title}; }
.yyc-wsw:hover .yyc-ws-tip, .yyc-wsw:focus-within .yyc-ws-tip { opacity: 1; visibility: visible; transform: none; }
.yyc-ws-tip.is-hidden { opacity: 0 !important; visibility: hidden !important; }
/* the AI model chip, and its list (a popover above the chip, or a bottom sheet on a phone) */
.yyc-mp { position: relative; flex: none; }
.yyc-mp-chip { display: inline-flex; align-items: center; gap: 8px; min-height: 42px; max-width: 100%; padding: 4px 10px 4px 12px; border-radius: 999px; border: 1.5px solid ${P.lineDark}; background: ${P.card}; color: ${P.sub}; font-family: inherit; font-size: 13.5px; font-weight: 600; cursor: pointer; transition: border-color .15s, color .15s, background .15s; }
.yyc-mp-chip > svg { color: ${P.title}; }
.yyc-mp-chip:hover { border-color: ${P.faint}; color: ${P.ink}; }
.yyc-mp-chip[aria-expanded="true"] { border-color: ${P.title}; color: ${P.title}; background: ${P.wash}; }
.yyc-mp-chip:focus-visible { outline: none; box-shadow: ${P.focus}; }
.yyc-mp-chip-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.yyc-mp-chev { display: inline-flex; color: ${P.sub}; transition: transform .2s; }
.yyc-mp-chip[aria-expanded="true"] .yyc-mp-chev { transform: rotate(180deg); }
.yyc-mp-pop { position: absolute; z-index: 45; right: 0; bottom: calc(100% + 12px); width: 430px; max-width: calc(100vw - 24px); box-sizing: border-box; padding: 12px 12px 10px; border-radius: 18px; background: ${P.card}; border: 1px solid ${P.lineDark}; box-shadow: ${P.s3}; text-align: left; animation: yycFadeUp .14s ease-out; }
.yyc-mp-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 0 2px 8px; }
.yyc-mp-title { font-size: 14.5px; font-weight: 800; color: ${P.title}; }
.yyc-mp-sub { font-size: 12px; color: ${P.sub}; margin-top: 1px; }
.yyc-mp-list { display: flex; flex-direction: column; gap: 6px; padding: 3px; max-height: min(52vh, 420px); overflow-y: auto; overscroll-behavior: contain; }
.yyc-mp-opt { display: flex; align-items: center; gap: 12px; width: 100%; box-sizing: border-box; padding: 9px 10px; border-radius: 14px; border: 1.5px solid transparent; background: transparent; color: ${P.ink}; font-family: inherit; text-align: left; cursor: pointer; transition: background .15s, border-color .15s; }
.yyc-mp-opt:hover:not(:disabled) { background: ${P.wash}; }
.yyc-mp-opt.is-on { border-color: ${P.title}; background: ${P.wash}; }
.yyc-mp-opt:focus-visible { outline: none; box-shadow: ${P.focus}; }
.yyc-mp-opt:disabled { opacity: .6; cursor: not-allowed; }
.yyc-mp-tile { flex: none; display: inline-grid; place-items: center; border-radius: 12px; border: 1.5px solid ${P.lineDark}; color: ${P.sub}; background: transparent; }
.yyc-mp-opt.is-on .yyc-mp-tile { color: ${P.title}; border-color: ${P.title}; }
.yyc-mp-opt-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.yyc-mp-opt-name { display: flex; flex-wrap: wrap; align-items: center; gap: 3px 8px; font-size: 14.5px; font-weight: 750; }
.yyc-mp-nm { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
.yyc-mp-google { display: inline-flex; color: ${P.goldText}; cursor: help; }
.yyc-mp-tag { display: inline-flex; align-items: center; padding: 0 8px; border-radius: 999px; border: 1px solid ${P.title}; color: ${P.title}; font-size: 11px; font-weight: 600; letter-spacing: .02em; line-height: 18px; white-space: nowrap; }
.yyc-mp-opt-desc { font-size: 12.5px; line-height: 1.35; color: ${P.sub}; }
.yyc-mp-state { font-size: 11.5px; font-weight: 700; color: ${P.redText}; }
.yyc-mp-tick { flex: none; width: 22px; height: 22px; border-radius: 50%; border: 1.5px solid ${P.lineDark}; display: grid; place-items: center; color: transparent; }
.yyc-mp-opt.is-on .yyc-mp-tick { background: ${P.title}; border-color: ${P.title}; color: ${P.card}; }
.yyc-mp-foot { display: flex; justify-content: flex-end; margin: 8px 2px 0; }
.yyc-mp-manage { display: inline-flex; align-items: center; gap: 6px; min-height: 36px; padding: 0 6px; border: 0; background: none; color: ${P.brandText}; font-family: inherit; font-size: 13px; font-weight: 700; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.yyc-mp-bd { align-items: flex-end; padding: 0; }
.yyc-mp-sheet-box { width: 100%; max-width: 520px; }
.yyc-mp-sheet { box-sizing: border-box; width: 100%; max-height: 86vh; max-height: 86dvh; display: flex; flex-direction: column; padding: 8px 14px calc(16px + env(safe-area-inset-bottom)); border-radius: 22px 22px 0 0; background: ${P.card}; box-shadow: ${P.s3}; text-align: left; animation: yycFadeUp .2s ease-out; }
.yyc-mp-sheet .yyc-mp-list { max-height: none; flex: 1 1 auto; min-height: 0; }
.yyc-mp-sheet .yyc-mp-opt { padding: 12px 10px; min-height: 56px; }
.yyc-mp-grab { width: 42px; height: 5px; border-radius: 9px; background: ${P.lineDark}; margin: 2px auto 10px; }
.yyc-mp-res { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 650; }
.yyc-mp-res.is-ok { color: ${P.greenText}; }
.yyc-mp-res.is-bad { color: ${P.redText}; }
.yyc-mp-problem { margin-top: 10px; font-size: 12.5px; font-weight: 650; color: ${P.redText}; line-height: 1.45; }
.yyc-mp-actions { display: flex; gap: 10px; justify-content: flex-end; margin-top: 14px; }
.yyc-mp-confirm { flex: 1; padding: 12px 14px; border-radius: 10px; background: ${P.wash}; border: 1px solid ${P.line}; }
.yyc-mp-ask { font-size: 13px; line-height: 1.5; color: ${P.ink}; }
@media (max-width: 400px) { .yyc-mp-actions { flex-direction: column-reverse; } .yyc-mp-actions > button { width: 100%; justify-content: center; } }
/* the title and Clear chat share one row on every small screen; once a chat is long the whole head sticks under the top bar */
.yyc-clear-ic { display: none; }
.yyc-clear-slot-wrap { display: block; min-width: 44px; min-height: 44px; flex: none; } /* always there, so the head is the same height with or without the button and the title does not move when the first message arrives */
@media (max-width: 899px) {
  .yyc-ask-head { flex-wrap: nowrap; gap: 10px; }
  .yyc-ask-head > div:first-child { flex: 1 1 auto; min-width: 0; }
  .yyc-chat-head-tools { width: auto; flex: none; justify-content: flex-end; flex-wrap: nowrap; }
  /* the title never moves; only the Clear chat button follows the reader once the title has scrolled away */
  .yyc-clear-btn.is-floating { position: fixed; top: calc(var(--yyc-topbar-h, 66px) + 10px); right: 14px; z-index: 25; width: 44px; height: 44px; padding: 0 !important; justify-content: center; background: ${P.card}; box-shadow: ${P.s2}; animation: yyc-clear-in .18s ease-out; }
  .yyc-clear-btn.is-floating .yyc-clear-ic { display: block; }
  .yyc-clear-btn.is-floating .yyc-clear-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
}
@keyframes yyc-clear-in { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .yyc-clear-btn.is-floating { animation: none; } }
@media (max-width: 599px) {
  .yyc-clear-btn { width: 44px; height: 44px; padding: 0 !important; justify-content: center; }
  .yyc-clear-btn .yyc-clear-ic { display: block; }
  .yyc-clear-btn .yyc-clear-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
}
/* "Jump to latest": a round arrow just above the question box, centred, only while the reader is away from the end */
.yyc-jump { position: absolute; left: 50%; bottom: calc(100% + 12px); transform: translateX(-50%); z-index: 3; width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; padding: 0; border: 1.5px solid ${P.lineDark}; background: ${P.card}; color: ${P.title}; box-shadow: ${P.s2}; cursor: pointer; animation: yyc-jump-in .18s ease-out; }
.yyc-jump:hover { border-color: ${P.faint}; }
.yyc-jump:focus-visible { outline: none; box-shadow: ${P.focus}; }
.yyc-jump-dot { position: absolute; top: 7px; right: 7px; width: 9px; height: 9px; border-radius: 50%; background: ${P.brandFill}; border: 2px solid ${P.card}; box-sizing: content-box; }
@keyframes yyc-jump-in { from { opacity: 0; transform: translate(-50%, 6px); } to { opacity: 1; transform: translateX(-50%); } }
@media (prefers-reduced-motion: reduce) { .yyc-jump { animation: none; } }
/* the tools sit on a second row wherever the bottom bar shows (up to 899px), so the box matches the layout around it: a thin line between the rows */
@media (max-width: 899px) {
  /* the question box stays on screen, just above the bottom bar (or the keyboard), however far the chat has been scrolled */
  .yyc-chat-wrap { overflow: clip !important; }
  .yyc-chat-input-wrap { position: sticky !important; bottom: var(--yyc-stick-bottom, 0px); z-index: 20; padding-bottom: 10px !important; box-shadow: 0 -10px 14px -12px rgba(15, 40, 70, .3); }
  .yyc-composer { flex-wrap: wrap; gap: 6px; }
  .yyc-composer .yyc-chat-input { order: 1; flex: 1 1 100%; padding: 6px 6px 8px; }
  /* the first screen on a phone keeps the whole two-row box above the bottom bar */
  .yyc-cmp-hr { order: 2; display: block; flex: 1 1 100%; height: 1px; margin: 0 4px; background: ${P.line}; }
  .yyc-wsw { order: 3; }
  .yyc-cmp-vr { display: none; }
  .yyc-mp { order: 4; flex: 1 1 0; min-width: 0; display: flex; justify-content: flex-end; }
  .yyc-composer .yyc-send { order: 5; }
  .yyc-mp-chip { min-height: 44px; }
  .yyc-ws { min-height: 44px; }
}
/* phone only */
@media (max-width: 599px) {
  .yyc-ask-empty { padding: 4px 6px !important; }
  .yyc-ask-empty-ic { width: 44px !important; height: 44px !important; margin-bottom: 10px !important; }
  .yyc-ask-empty-try { margin-top: 12px !important; }
  .yyc-ws { padding: 0 10px 0 9px; font-size: 13px; gap: 6px; }
  .yyc-ws-mini { display: none; }
  .yyc-ws-tip { display: none; }
  .yyc-mp-chip { font-size: 13px; padding: 4px 8px 4px 10px; gap: 6px; min-width: 0; }
}
/* not enough room (measured on the box itself, in one row or two): WebSearch keeps its icon and the model chip its icon and arrow, so the question line keeps its width.
   The words stay for screen readers (the buttons carry their names) and in the hover tip. */
.yyc-composer[data-ws="icon"] .yyc-ws .yyc-ws-name { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.yyc-composer[data-ws="icon"] .yyc-ws { padding: 0 11px; min-width: 44px; justify-content: center; gap: 0; }
.yyc-composer[data-ws="icon"] .yyc-ws .yyc-ws-mini { display: none; }
.yyc-composer[data-mp="icon"] .yyc-mp-chip-text { display: none; }
.yyc-composer[data-mp="icon"] .yyc-mp-chip { padding: 4px 10px; gap: 4px; }
`;

/* The "WebSearch" switch is remembered per person in this browser (off until they switch it on). */
const webKey = () => `yyc:web:v1:${(window.storage && window.storage.user && window.storage.user.id) || "local"}`;
const readWebPref = () => { try { return localStorage.getItem(webKey()) === "1"; } catch { return false; } };
const writeWebPref = (on) => { try { localStorage.setItem(webKey(), on ? "1" : "0"); } catch { /* a private window: it is just not remembered */ } };
const webWorked = (m) => !!(m && m.web && (m.web.status === "ok" || m.web.status === "partial"));
/* The small italic "generated by AI" line goes under every AI answer that holds generated content: not greetings, errors or "nothing found" replies. */
const canCopy = (m) => !m.greeting && !m.stopped && ((!m.refused && !!m.text) || webWorked(m)); // a greeting has nothing worth copying
/* What the "Sources" button counts: the library references and the online sources. The evidence ("Why this answer") lives in the same panel. */
function sourceCounts(m, t) {
  const lib = (m.citations || []).length;
  const web = ((m.web && m.web.sources) || []).length;
  return { total: lib + web, any: lib > 0 || web > 0 || (m.evidence || []).length > 0 || (m.retrieved || []).length > 0, label: [lib ? `${lib} ${t.srcLibCount}` : "", web ? `${web} ${t.srcWebCount}` : ""].filter(Boolean).join(" · ") };
}
/* The @ tag stays for follow-up questions: each question remembers what it was about, and the next one starts from there. */
const carriedTags = (msgs, index) => {
  const last = [...msgs].reverse().find((m) => m.role === "user" && Array.isArray(m.tags));
  return ((last && last.tags) || []).filter((tag) => index.some((d) => d.id === tag.id)); // a deleted document is let go
};
/* A follow-up that names a different material ("and YETI?") is no longer about the carried one. */
const namesAnother = (question, index, tags, levers) => findNames(question, index, levers).some((d) => !tags.some((tag) => tag.id === d.id));
/* The company last researched online in this chat, until the person removes it. */
const carriedCompany = (msgs) => {
  for (let i = msgs.length - 1; i >= 0; i--) {
    if (msgs[i].companyDropped) return "";
    const asked = msgs[i].web && msgs[i].web.company && msgs[i].web.company.asked;
    if (asked) return asked;
  }
  return "";
};
const needsDisclaimer = (m) => m.role === "ai" && !m.greeting && ((!m.refused && !!m.text) || webWorked(m));

export function ChatPanel({ t, lang, index, levers, openPreview, flash, msgs, setMsgs, setConfirm }) {
  const me = window.storage?.remote ? window.storage.user : null; // who is signed in: their avatar sits beside their questions
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ step: null, found: null }); // what the server is doing right now
  const [writing, setWriting] = useState(false); // words are on the screen: the thinking card steps aside
  const [draftStore] = useState(createDraftStore); // the words themselves live outside this screen's state (see DraftAnswer)
  const revealRef = useRef(null);
  const abortRef = useRef(null); // the question being answered now, so "Stop" can end it
  const [mention, setMention] = useState(null);   // {query} while "@…" is being typed
  const [mIdx, setMIdx] = useState(0);
  const [taggedDocs, setTaggedDocs] = useState([]); // [{id,title}] forced into retrieval
  const inputElRef = useRef(null);
  const [sugg, setSugg] = useState(null);
  const [suggBusy, setSuggBusy] = useState(false);
  const scrollBoxRef = useRef(null); // the scrolling chat box
  const [webOn, setWebOn] = useState(readWebPref); // the "WebSearch" switch
  const models = useModels(flash); // the AI model the person writes with (see src/lib/useModels.js)

  useEffect(() => {
    if (index.length > 0 && window.innerWidth >= 900) {
      inputElRef.current?.focus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- focus once when the chat opens
  }, []);

  // only the in-browser mode reads every document for each question; on the hosted site the server searches, so nothing is downloaded
  useEffect(() => { if (!window.db?.ask) window.db?.warmDocuments(index.map((d) => d.id)); }, [index]);


  // Follow the newest message, but ONLY when one is added (or the "thinking" dots come or go). Changing an existing message (opening Sources, rating it) must leave the
  // reading position alone. The chat box itself scrolls, never the whole page.
  const messageCount = msgs.length;
  const smallLayout = () => !!(window.matchMedia && window.matchMedia("(max-width: 899px)").matches); // up to 899px the whole page scrolls; above it the chat box does
  const calm = () => !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const scrollToEnd = () => {
    const behavior = calm() ? "auto" : "smooth";
    if (smallLayout()) window.scrollTo({ top: document.documentElement.scrollHeight, behavior });
    else { const box = scrollBoxRef.current; if (box) box.scrollTo({ top: box.scrollHeight, behavior }); }
  };
  useEffect(() => { const box = scrollBoxRef.current; if (box) box.scrollTo({ top: box.scrollHeight, behavior: "smooth" }); if (smallLayout() && messageCount > 0) window.scrollTo({ top: document.documentElement.scrollHeight, behavior: calm() ? "auto" : "smooth" });
  }, [messageCount, busy]);

  // "Jump to latest": shown only while the reader is away from the end of the chat (any screen size)
  const [showJump, setShowJump] = useState(false);
  useEffect(() => {
    const check = () => {
      const small = smallLayout(); const b = scrollBoxRef.current; const d = document.documentElement;
      const dist = small ? d.scrollHeight - (window.scrollY + window.innerHeight) : (b ? b.scrollHeight - b.scrollTop - b.clientHeight : 0);
      setShowJump(messageCount > 0 && dist > (small ? 170 : 120));
    };
    const box = scrollBoxRef.current;
    window.addEventListener("scroll", check, { passive: true }); window.addEventListener("resize", check);
    if (box) box.addEventListener("scroll", check, { passive: true });
    const timer = setInterval(check, 500); // an answer being written grows the chat without any scrolling
    const first = requestAnimationFrame(check);
    return () => { window.removeEventListener("scroll", check); window.removeEventListener("resize", check); if (box) box.removeEventListener("scroll", check); clearInterval(timer); cancelAnimationFrame(first); };
  }, [messageCount]);

  useEffect(() => {
    if (!index.length) { setSugg(null); return; }
    const fp = index.map((d) => d.id).sort().join(",");
    let cancelled = false;
    (async () => {
      const cached = await window.db.suggestionsGet();
      if (cached && cached.fp === fp && Array.isArray(cached.en) && Array.isArray(cached.zh)) {
        if (!cancelled) setSugg(cached);
        return;
      }
      if (window.storage?.remote && !window.storage.user?.isAdmin) { // a viewer: show the stored examples, even if the library changed since
        if (!cancelled) setSugg(cached && Array.isArray(cached.en) ? cached : null);
        return;
      }
      setSuggBusy(true);
      try {
        const docs = await window.db.getDocuments(index.slice(0, 12).map((d) => d.id));
        const outline = docs
          .map((d) => `- ${d.title} (${d.doc_type}, ${d.industry}): ${(d.sections || []).slice(0, 5).map((s) => s.heading).join("; ")}`)
          .join("\n");
        const j = await askAI(
          `Generate exactly 3 short example questions a YYC advisor could ask this internal knowledge base. Each must be answerable ONLY from the materials outlined below and mention concrete topics from them (max 14 words each). Return ONLY JSON: {"en": ["q1","q2","q3"]}\n\nMATERIALS:\n${outline}`, // [ZH disabled for now] was: {"en": [...], "zh": [...]} — zh in Simplified Chinese
          1500
        );
        if (!cancelled && Array.isArray(j.en)) {
          const rec = { fp, en: j.en.slice(0, 3), zh: [] /* [ZH disabled for now] j.zh.slice(0, 3) */ };
          await window.db.suggestionsSet(rec);
          setSugg(rec);
        }
      } catch { /* suggestions are optional */ }
      if (!cancelled) setSuggBusy(false);
    })();
    return () => { cancelled = true; };
  }, [index]);

  const onQChange = (val) => {
    setQ(val);
    const m = val.match(/@([^@]{0,40})$/);
    if (m) { setMention({ query: m[1] }); setMIdx(0); }
    else setMention(null);
  };

  const mentionCands = mention
    ? index
      .filter((d) => (d.title || "").toLowerCase().includes(mention.query.trim().toLowerCase()))
      .sort((a, b) => {
        const qq = mention.query.trim().toLowerCase();
        const aStarts = a.title.toLowerCase().startsWith(qq) ? 1 : 0;
        const bStarts = b.title.toLowerCase().startsWith(qq) ? 1 : 0;
        if (aStarts !== bStarts) return bStarts - aStarts; // prefix matches first
        return a.title.localeCompare(b.title); // then alphabetical
      })
      .slice(0, 6)
    : [];

  const pickMention = (d) => {
    setQ((cur) => cur.replace(/@([^@]{0,40})$/, `@${d.title} `));
    setTaggedDocs((tags) => (tags.some((x) => x.id === d.id) ? tags : [...tags, { id: d.id, title: d.title }]));
    setMention(null);
    inputElRef.current?.focus();
  };

  const onInputKeyDown = (e) => {
    if (mention && mentionCands.length > 0) {
      if (e.key === "ArrowDown") { e.preventDefault(); setMIdx((i) => Math.min(i + 1, mentionCands.length - 1)); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); setMIdx((i) => Math.max(i - 1, 0)); return; }
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); pickMention(mentionCands[mIdx]); return; }
      if (e.key === "Escape") { e.preventDefault(); setMention(null); return; }
    }
    if (e.key === "Enter") send();
    if (e.key === "Escape" && busy) stopAsk();
  };

  /* Ask the Brain. With the shared database (the hosted site) the SERVER does the work (POST /api/ask: search, AI, references, logging).
     Without it, the very same pipeline (server/ask/pipeline.js) runs here in the browser on the documents this browser holds. */
  const liveRef = useRef({ index, levers });
  liveRef.current = { index, levers };
  const localRetriever = useMemo(() => makeLocalRetriever(() => window.db.getDocuments(liveRef.current.index.map((d) => d.id)), { ttlMs: 30000 }), []);
  const askInBrowser = (payload, onStep) => runAsk(payload, {
    onStep, // no drafts here: this mode asks the AI through the plain proxy, and the answer is shown when it is complete
    llm: { json: (prompt, o = {}) => askAI(prompt, o.maxTokens || 1500, o.retries ?? 1) },
    retrieve: localRetriever.retrieve,
    records: async () => liveRef.current.levers,
    docIndex: async () => liveRef.current.index,
  });
  const hosted = !!window.db?.ask;
  const webAvailable = hosted && !!window.storage?.webSearch && !!window.storage?.user?.id; // needs the shared server, a signed-in person and the server's WEB_SEARCH switch
  const webActive = webOn && webAvailable;
  const flipWeb = (on) => { setWebOn(on); writeWebPref(on); };

  const carried = carriedTags(msgs, index);
  const dropCarried = (id) => setMsgs((ms) => {
    const at = ms.findLastIndex((m) => m.role === "user" && Array.isArray(m.tags));
    return ms.map((m, k) => (k === at ? { ...m, tags: m.tags.filter((tag) => tag.id !== id) } : m));
  });

  const company = webActive ? carriedCompany(msgs) : "";
  const dropCompany = () => setMsgs((ms) => ms.map((m, k) => (k === ms.length - 1 ? { ...m, companyDropped: true } : m)));

  /* Follows the steps of one question; `made()` gives the record that is kept with the answer. */
  const begin = () => {
    const controller = new AbortController();
    abortRef.current = { controller, at: Date.now() };
    return controller.signal;
  };
  const stopAsk = () => {
    const current = abortRef.current;
    if (current && Date.now() - current.at > 400) current.controller.abort(); // (the second click of a double click on "Ask" is not a "Stop")
  };
  /* what is left in the chat when an answer is stopped or breaks off: the words already shown, clearly marked */
  const partial = () => (draftStore.get() ? [{ role: "ai", text: draftStore.get(), stopped: true }] : []);
  const stoppedReply = () => (draftStore.get() ? partial() : [{ role: "ai", text: t.stoppedText, refused: true, stopped: true }]);

  const follow = (signal) => {
    const started = Date.now();
    setProgress({ step: null, found: null });
    const show = (text) => { draftStore.set(text); setWriting(!!text); };
    show("");
    revealRef.current?.stop();
    const reveal = createReveal(show, { instant: !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches });
    revealRef.current = reveal;
    return {
      onDraft: (d) => { if (!signal.aborted) reveal.push(d); }, // anything still arriving after "Stop" is ignored
      shown: reveal.finish, // resolves when everything that arrived has been shown
      end: () => { reveal.stop(); show(""); },
      onStep: (s) => !signal.aborted && setProgress((p) => ({ step: s.state === "start" ? s : p.step, found: s.id === "search" && s.state === "done" ? s.info : p.found })),
      made: (r) => (r.steps && r.steps.length ? { thinking: { steps: r.steps, ms: Date.now() - started, ...(r.model ? { model: r.model } : {}) } } : {}),
    };
  };

  useEffect(() => () => revealRef.current?.stop(), []);

  /* the materials already given since the last real question, so that "got more?" brings different ones */
  const alreadyGiven = (list = msgs) => {
    const from = list.findLastIndex((m) => m.role === "user" && !isMore(m.text));
    return from < 0 ? [] : [...new Set(list.slice(from + 1).flatMap((m) => (m.citations || []).map((c) => c.doc_id)))].filter(Boolean).slice(0, 40);
  };

  /* opts.regenerate: answer the last question again. The question stays, the old answer is replaced when the new one arrives (and kept if it fails), and what is typed in the box is left alone. */
  const send = async (forcedText, opts = {}) => {
    const at = msgs.findLastIndex((m) => m.role === "user");
    const regen = opts.regenerate === true && at >= 0;
    const question = (regen ? msgs[at].text : typeof forcedText === "string" ? forcedText : q).trim();
    if (!question || busy) return;
    if (!regen) setQ("");
    const before = regen ? msgs.slice(0, at + 1) : msgs; // the conversation as it was when the question was first asked, with the question itself
    if (isSmallTalk(question)) {
      setMsgs((m) => [...m, { role: "user", text: question }, { role: "ai", text: smallTalkReply(question, lang), greeting: true }]);
      return; // no search, no AI call, no log entry
    }
    const typed = taggedDocs.filter((td) => question.includes(td.title));
    const tags = regen ? (msgs[at].tags || []) : typed.length ? typed : namesAnother(question, index, carried, levers) ? [] : carried;
    if (!regen) setMsgs((m) => [...m, { role: "user", text: question, tags }]);
    setBusy(true);
    const payload = {
      question,
      // error and "Stopped" lines are not part of the conversation
      history: msgs.slice(0, regen ? at : msgs.length).filter((m) => !m.failed && !(m.stopped && m.refused)).slice(-4).map((m) => ({ role: m.role, text: m.text || "" })),
      taggedIds: tags.map((tag) => tag.id),
      ...(isMore(question) ? { seenIds: alreadyGiven(before) } : {}),
      ...(regen ? { regenerate: true } : {}),
      ...(webActive ? { web: true } : {}), // only when the switch is on: otherwise nothing online is ever asked
      ...(models.chosen ? { model: models.chosen } : {}), // the model this person picked; the server uses it only if it is on and set up, else the Recommended one
      ...(company ? { lastCompany: company } : {}),
    };
    if (!regen) setTaggedDocs([]);
    const signal = begin();
    const run = follow(signal);
    try {
      let r;
      if (hosted) {
        try { r = await abortable(window.db.ask(payload, run.onStep, run.onDraft, signal), signal); } catch (e) { if (e.kind !== "unavailable") throw e; } // this server has no /api/ask yet: do it here instead
      }
      if (!r) r = await abortable(askInBrowser(payload, run.onStep), signal);
      if (r.answerable) await abortable(run.shown(), signal); // finish writing it out before the finished answer takes its place
      // materials recognised by name are kept like @ tags: shown above the input, carried to the follow-up, removable
      if (!tags.length && r.named?.length) setMsgs((m) => { const at = m.findLastIndex((x) => x.role === "user"); return m.map((x, k) => (k === at ? { ...x, tags: r.named } : x)); });
      if (!r.answerable) {
        setMsgs((m) => [...(regen ? m.slice(0, at + 1) : m), { role: "ai", refused: true, text: t.refused, closest: r.closest, retrieved: r.retrieved, logId: r.logId, web: r.web, ...run.made(r) }]);
        if (!r.gapLogged) await window.db.gapAdd(question); // on the hosted site the server has already put it on the Gap list
      } else {
        setMsgs((m) => [...(regen ? m.slice(0, at + 1) : m), { role: "ai", text: r.text, marked: r.marked, citations: r.citations, evidence: r.evidence, retrieved: r.retrieved, unsupportedFigures: r.unsupportedFigures, uncited: r.uncited, logId: r.logId, greeting: r.kind === "greeting" || r.kind === "library", followups: r.followups, web: r.web, ...run.made(r) }]);
      }
    } catch (e) {
      if (!signal.aborted) { const kept = partial(); setMsgs((m) => [...m, ...kept, { role: "ai", refused: true, failed: true, text: describeAskError(e, t) }]); }
      else if (signal.reason !== "clear") { const kept = stoppedReply(); setMsgs((m) => [...m, ...kept]); }
    }
    run.end();
    setBusy(false);
  };

  /* "Wrong company?": research again with the company the person typed. Only the online part is redone; the library answer is not asked for again. */
  const rerunWeb = async (i, company) => {
    if (busy) return;
    const question = (msgs.slice(0, i).reverse().find((x) => x.role === "user") || {}).text || "";
    if (!question) return;
    setBusy(true);
    setProgress({ step: null, found: null });
    const signal = begin();
    try {
      const r = await abortable(window.db.ask({ question, history: [], web: true, webOnly: true, company, internal: msgs[i].text || "" }, undefined, undefined, signal), signal);
      setMsgs((ms) => [...ms, { role: "ai", text: "", web: r.web }]);
    } catch (e) {
      if (signal.reason !== "clear") { const kept = signal.aborted ? stoppedReply() : [{ role: "ai", refused: true, text: describeAskError(e, t) }]; setMsgs((ms) => [...ms, ...kept]); }
    }
    setBusy(false);
  };

  /* "Find solutions in our library": search our own materials for the causes the advisor ticked. Nothing is searched online. */
  const findSolutions = async (causes, issue) => {
    if (busy) return;
    const question = `${t.causeAsk} ${causes.map((c) => c.text).join("; ")}`.slice(0, 1900);
    setMsgs((ms) => [...ms, { role: "user", text: question }]); // no "tags": a carried @ tag stays for the next question
    setBusy(true);
    const signal = begin();
    const run = follow(signal);
    try {
      const r = await abortable(window.db.ask({ question, history: [], causes, issue }, run.onStep, undefined, signal), signal);
      setMsgs((ms) => [...ms, { role: "ai", text: r.text, marked: r.marked, citations: r.citations, evidence: r.evidence, retrieved: r.retrieved, unsupportedFigures: r.unsupportedFigures, uncited: r.uncited, logId: r.logId, ...run.made(r) }]);
    } catch (e) {
      if (signal.reason !== "clear") { const kept = signal.aborted ? stoppedReply() : [{ role: "ai", refused: true, text: describeAskError(e, t) }]; setMsgs((ms) => [...ms, ...kept]); }
    }
    run.end();
    setBusy(false);
  };

  /* thumbs up / down on an answer; pressing the same one again takes it back */
  const rate = async (i, rating) => {
    const m = msgs[i];
    if (!m || !m.logId || !window.db?.askFeedback) return;
    const next = m.rating === rating ? 0 : rating;
    setMsgs((ms) => ms.map((x, k) => (k === i ? { ...x, rating: next || null } : x)));
    try { await window.db.askFeedback(m.logId, next); } catch { setMsgs((ms) => ms.map((x, k) => (k === i ? { ...x, rating: m.rating || null } : x))); }
  };

  const clearChat = () => { abortRef.current?.controller.abort("clear"); setMsgs([]); }; // an answer on its way is dropped too
  const askClearChat = () => { // clearing is for good, so it asks first (the same question box as every other removal)
    if (!setConfirm) { clearChat(); return; }
    setConfirm({ title: t.clearChatTitle, message: t.clearChatMsg, confirmLabel: t.clearChat, onConfirm: clearChat });
  };
  const composerRef = useRef(null);
  useEffect(() => { // when the box is too narrow to keep a roomy question line beside the buttons, the buttons shrink to their icons (one row: first WebSearch, then the model too)
    const box = composerRef.current;
    if (!box || typeof ResizeObserver === "undefined") return undefined;
    const mq = window.matchMedia ? window.matchMedia("(max-width: 899px)") : null;
    const apply = () => {
      const w = box.getBoundingClientRect().width; const two = !!(mq && mq.matches);
      const [wsAt, mpAt] = two ? [370, 300] : [760, 620]; // the widths below which each one goes to icon only
      box.dataset.ws = w < wsAt ? "icon" : "full"; box.dataset.mp = w < mpAt ? "icon" : "full";
    };
    apply();
    const ro = new ResizeObserver(apply); ro.observe(box);
    if (mq && mq.addEventListener) mq.addEventListener("change", apply);
    return () => { ro.disconnect(); if (mq && mq.removeEventListener) mq.removeEventListener("change", apply); };
  }, []);
  const inputWrapRef = useRef(null);
  useEffect(() => { // on small screens the question box sticks just above the bottom bar, or just above the on-screen keyboard when that is open
    const wrap = inputWrapRef.current; const nav = document.querySelector(".yyc-botnav");
    if (!wrap) return undefined;
    const vv = window.visualViewport;
    const apply = () => {
      const navH = nav ? Math.round(nav.getBoundingClientRect().height) : 0;
      const kb = vv ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0;
      wrap.style.setProperty("--yyc-stick-bottom", (kb > 120 ? kb : navH) + "px");
    };
    apply();
    const ro = typeof ResizeObserver !== "undefined" && nav ? new ResizeObserver(apply) : null; if (ro) ro.observe(nav);
    window.addEventListener("resize", apply); if (vv) { vv.addEventListener("resize", apply); vv.addEventListener("scroll", apply); }
    return () => { if (ro) ro.disconnect(); window.removeEventListener("resize", apply); if (vv) { vv.removeEventListener("resize", apply); vv.removeEventListener("scroll", apply); } };
  }, []);
  const headRef = useRef(null);
  const [clearFloats, setClearFloats] = useState(false); // the title has scrolled out of view under the top bar (phones and tablets): the button follows the reader
  useEffect(() => {
    const head = headRef.current; const bar = document.querySelector(".yyc-topbar");
    if (!head || !bar || typeof IntersectionObserver === "undefined") return undefined;
    const top = Math.round(bar.getBoundingClientRect().height);
    const io = new IntersectionObserver(([e]) => setClearFloats(!e.isIntersecting && e.boundingClientRect.top < top), { rootMargin: `-${top}px 0px 0px 0px`, threshold: 0 });
    io.observe(head);
    return () => io.disconnect();
  }, []);
  useEffect(() => { // the sticky head sits right under the top bar, whatever height that bar has on this screen
    const bar = document.querySelector(".yyc-topbar"); const head = headRef.current;
    if (!bar || !head || typeof ResizeObserver === "undefined") return undefined;
    const apply = () => head.style.setProperty("--yyc-topbar-h", Math.max(0, Math.round(bar.getBoundingClientRect().height) - 1) + "px");
    apply();
    const ro = new ResizeObserver(apply); ro.observe(bar);
    return () => ro.disconnect();
  }, []);

  const lastAsked = msgs.findLastIndex((m) => m.role === "user");
  /* puts the last question back in the box, with the materials that were tagged with @, to be changed and sent again */
  const editLast = () => {
    const m = msgs[lastAsked];
    setQ(m.text);
    setTaggedDocs((m.tags || []).filter((tag) => m.text.includes(`@${tag.title}`) && index.some((d) => d.id === tag.id)));
    setMention(null);
    inputElRef.current?.focus();
  };

  return (
    <div style={{paddingBottom: 0, marginBottom: 0}}>
      <style>{COMPOSER_STYLES}</style>
      <div ref={headRef} className="yyc-section-head yyc-ask-head">
        <div>
          <h1 className="yyc-section-title">{t.tabs.chat}</h1>
        </div>
        <div className="yyc-chat-head-tools">
          <span className="yyc-clear-slot-wrap">
            {msgs.length > 0 && <button type="button" className={`yyc-btn-secondary yyc-clear-btn${clearFloats ? " is-floating" : ""}`} onClick={askClearChat} aria-label={t.clearChat} title={t.clearChat} style={{ padding: "8px 14px" }}><Icon name="trash" size={16} className="yyc-clear-ic" /><span className="yyc-clear-label">{t.clearChat}</span></button>}
          </span>
        </div>
      </div>

      {index.length === 0 && (
        <div style={{ color: P.redText, fontSize: 13, marginBottom: 14, fontWeight: 600 }}>{t.noDocsChat}</div>
      )}

      <div className="yyc-chat-wrap">
        <div className="yyc-chat-scroll" ref={scrollBoxRef}>
          {msgs.length === 0 ? (
            <div className="yyc-ask-empty" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", justifyContent: "center", minHeight: "100%", flexShrink: 0, color: P.faint, textAlign: "left", padding: 20 }}>
              <div className="yyc-ask-empty-ic" style={{ width: 60, height: 60, flexShrink: 0, borderRadius: 18, background: P.brandSoft, color: P.brandText, display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 16 }}>
                <Icon name="brain" size={26} />
              </div>
              <div style={{ fontSize: 15, fontWeight: 700, color: P.ink, marginBottom: 6 }}>Ask the Brain</div>
              <div style={{ fontSize: 13, maxWidth: 380, lineHeight: 1.55 }}>{t.chatIntro}</div>
              {index.length > 0 && (suggBusy || (sugg && (sugg[lang] || []).length > 0)) && (
                <div className="yyc-ask-empty-try" style={{ marginTop: 20, width: "100%" }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: P.faint, textTransform: "uppercase", letterSpacing: ".06em", marginBottom: 2 }}>
                    {t.tryAsking}
                  </div>
                  {suggBusy ? (
                    <div role="status" aria-busy="true" aria-label={t.loadingSuggestions} style={{ display: "grid", gap: 8, marginTop: 8, maxWidth: 420 }}>
                      {[0, 1, 2].map((k) => <Skeleton key={k} h={40} r={11} />)}
                    </div>
                  ) : (
                    (sugg[lang] || []).map((s, k) => (
                      <button key={k} className="yyc-sugg-chip" onClick={() => send(s)}>{s}</button>
                    ))
                  )}
                </div>
              )}
            </div>
          ) : (
            msgs.map((m, i) => (
              <div key={i} className={`yyc-msg-row ${m.role === "user" ? "is-user" : ""}`}>
                {m.role === "ai" && (
                  <div className={`yyc-avatar is-ai ${m.refused ? "is-refused" : ""}`}><BrandMark size={32} /></div>
                )}
                {m.role === "user" && i === lastAsked && !busy && <button type="button" className="yyc-turn-side" title={t.editAsk} aria-label={t.editAsk} onClick={editLast}><Icon name="pencil" size={15} /></button>}
                <div className="yyc-msg-col" style={{ maxWidth: "82%", textAlign: m.role === "user" ? "right" : undefined }}>
                  {(m.role === "user" || m.refused || m.text) && (
                  <div className={`yyc-bubble ${m.role === "user" ? "is-user" : m.refused ? "is-refused" : "is-ai"}`}>
                    {m.role === "ai" && !m.refused ? <MarkdownLite text={m.marked || m.text} cites={m.citations} evidence={m.evidence} onCite={openPreview} /> : m.text}
                    {m.refused && m.closest && (
                      <div style={{ marginTop: 8, paddingTop: 8, borderTop: `1px dashed ${P.lineDark}`, fontStyle: "normal", fontSize: 12.5 }}>
                        <b>{t.closestMatch}:</b>{" "}
                        <button className="yyc-why-doclink" onClick={() => openPreview(m.closest.doc_id)}>{m.closest.doc_title}</button>
                        {m.closest.section ? ` · ${m.closest.section}` : ""}{" — "}{t.belowThresholdNote}
                      </div>
                    )}
                  </div>
                  )}
                  {m.role === "ai" && !m.refused && (m.unsupportedFigures?.length > 0 || m.uncited) && (
                    <div className="yyc-ans-note">
                      {m.unsupportedFigures?.length > 0 && <div>{t.figuresWarn.replace("{list}", m.unsupportedFigures.join(", "))}</div>}
                      {m.uncited && <div>{t.uncitedNote}</div>}
                    </div>
                  )}
                  {m.role === "ai" && m.stopped && !m.refused && <div className="yyc-ans-note">{t.stoppedNote}</div>}
                  {i === lastAsked && !busy && <button type="button" className="yyc-turn-under" title={t.editAsk} aria-label={t.editAsk} onClick={editLast}><Icon name="pencil" size={15} /></button>}
                  {m.failed && i === msgs.length - 1 && !busy && lastAsked >= 0 && <button type="button" className="yyc-turn-btn" onClick={() => send("", { regenerate: true })}>{t.retryAsk}</button>}
                  {m.role === "ai" && m.thinking && <ThinkingSummary t={t} thinking={m.thinking} />}
                  {m.role === "ai" && m.web && <WebResearch web={m.web} t={t} busy={busy} onRerun={(c) => rerunWeb(i, c)} onFind={findSolutions} />}
                  {m.role === "ai" && (canCopy(m) || m.logId || sourceCounts(m, t).any) && (
                    <div className="yyc-msg-actions">
                      {canCopy(m) && (
                        <CopyButton className="yyc-chip-btn" showLabel label="Copy answer" done="Answer copied with its sources"
                          getText={() => formatAnswer({ question: msgs[i - 1] && msgs[i - 1].role === "user" ? msgs[i - 1].text : "", answer: m.text, citations: m.citations, web: m.web, disclaimer: needsDisclaimer(m) ? t.aiDisclaimer : "", titleOf: (id) => (index.find((d) => d.id === id) || {}).title })} />
                      )}
                      {m.logId && (
                        <>
                          <button type="button" className={`yyc-tb-btn ${m.rating === 1 ? "is-on" : ""}`} aria-pressed={m.rating === 1} title={t.fbUp} aria-label={t.fbUp} onClick={() => rate(i, 1)}><Icon name="thumbUp" size={15} /></button>
                          <button type="button" className={`yyc-tb-btn ${m.rating === -1 ? "is-on is-down" : ""}`} aria-pressed={m.rating === -1} title={t.fbDown} aria-label={t.fbDown} onClick={() => rate(i, -1)}><Icon name="thumbDown" size={15} /></button>
                        </>
                      )}
                      {i === msgs.length - 1 && !busy && lastAsked >= 0 && !m.refused && !m.greeting && !m.stopped && !m.failed && (
                        <>
                          <span className="yyc-msg-sep" aria-hidden="true" />
                          <button type="button" className="yyc-chip-btn yyc-regen" title={t.regenerate} aria-label={t.regenerate} onClick={() => send("", { regenerate: true })}><Icon name="refresh" size={15} /><span className="yyc-regen-label">{t.regenerateShort}</span></button>
                        </>
                      )}
                      {sourceCounts(m, t).any && (
                        <button type="button" className="yyc-src-btn" aria-expanded={!!m.srcOpen} aria-controls={`src-${i}`} onClick={() => setMsgs((ms) => ms.map((x, k) => (k === i ? { ...x, srcOpen: !x.srcOpen } : x)))}>
                          {t.srcTitle}
                          {sourceCounts(m, t).label && <span className="yyc-src-counts">{sourceCounts(m, t).label}</span>}
                          {sourceCounts(m, t).total > 0 && <span className="yyc-src-total">{sourceCounts(m, t).total}</span>}
                          <span className="yyc-src-chev" aria-hidden="true"><Icon name="chevronDown" size={12} /></span>
                        </button>
                      )}
                    </div>
                  )}
                  {m.role === "ai" && m.srcOpen && <SourcesPanel id={`src-${i}`} m={m} t={t} openPreview={openPreview} />}
                  {needsDisclaimer(m) && <div className="yyc-ai-note">{t.aiDisclaimer}</div>}
                  {m.role === "ai" && i === msgs.length - 1 && !busy && m.followups?.length > 0 && (
                    <div className="yyc-followups" role="group" aria-label={t.askNext}>
                      <span className="yyc-followups-label">{t.askNext}</span>
                      {m.followups.map((f) => <button type="button" key={f} className="yyc-followup" onClick={() => send(f)}>{f}</button>)}
                    </div>
                  )}
                </div>
                {m.role === "user" && <Avatar name={me && me.name} email={me && me.email} size={32} />}
              </div>
            ))
          )}
          {busy && <DraftAnswer store={draftStore} scroller={scrollBoxRef} note={progress.step?.id === "online" ? t.think.live.online : t.draftNote} />}
          {busy && !writing && (
            <div className="yyc-msg-row">
              <div className="yyc-avatar is-ai"><BrandMark size={32} /></div>
              <ThinkingLive t={t} step={progress.step} found={progress.found}
                note={webActive && !progress.step && !(msgs[msgs.length - 1] || {}).text?.startsWith(t.causeAsk) ? t.webSearching : ""} />
            </div>
          )}
        </div>

        <div className="yyc-chat-input-wrap" ref={inputWrapRef} style={{ position: "relative" }}>
          {showJump && !mention && (
            <button type="button" className="yyc-jump" onClick={scrollToEnd} aria-label={busy ? t.jumpLatestWriting : t.jumpLatest} title={t.jumpLatest}>
              <Icon name="chevronDown" size={20} stroke={2.2} />{busy && <span className="yyc-jump-dot" aria-hidden="true" />}
            </button>
          )}
          {mention && mentionCands.length > 0 && (
            <div className="yyc-mention-pop">
              {mentionCands.map((d, i) => (
                <button
                  key={d.id}
                  className={`yyc-kbar-item ${i === mIdx ? "is-active" : ""}`}
                  onMouseEnter={() => setMIdx(i)}
                  onClick={() => pickMention(d)}
                >
                  <span className="yyc-kbar-badge">{t.kbarDoc}</span>
                  <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.title}</span>
                </button>
              ))}
            </div>
          )}
          {taggedDocs.length > 0 && (
            <div className="yyc-tag-row">
              {taggedDocs.map((td) => (
                <span key={td.id} className="yyc-tag-chip">
                  @{td.title}
                  <button onClick={() => setTaggedDocs((tags) => tags.filter((x) => x.id !== td.id))}>×</button>
                </span>
              ))}
            </div>
          )}
          {((taggedDocs.length === 0 && carried.length > 0) || company) && (
            <div className="yyc-carried-row">
              {taggedDocs.length === 0 && carried.length > 0 && (
                <span className="yyc-carried-group">
                  <span className="yyc-carried-label">{t.askingAbout}</span>
                  {carried.map((tag) => (
                    <span key={tag.id} className="yyc-tag-chip">
                      {tag.title}
                      <button type="button" aria-label={`${t.askingStop} ${tag.title}`} title={`${t.askingStop} ${tag.title}`} onClick={() => dropCarried(tag.id)}>×</button>
                    </span>
                  ))}
                </span>
              )}
              {company && (
                <span className="yyc-carried-group">
                  <span className="yyc-carried-label">{t.askingOnline}</span>
                  <span className="yyc-tag-chip">
                    {company}
                    <button type="button" aria-label={`${t.askingStop} ${company}`} title={`${t.askingStop} ${company}`} onClick={dropCompany}>×</button>
                  </span>
                </span>
              )}
            </div>
          )}
          {webActive && <div className="yyc-web-note" role="status"><Icon name="globe" size={13} /> {t.webSwitchPhoneNote}</div>}
          <div className="yyc-composer" ref={composerRef}>
            <span className="yyc-wsw">
              <button type="button" className="yyc-ws" role="switch" aria-checked={webActive} aria-disabled={!webAvailable} aria-describedby="yyc-ws-tip" onClick={() => { if (webAvailable) flipWeb(!webActive); }}
                onKeyDown={(e) => { if (e.key === "Escape") { const tip = document.getElementById("yyc-ws-tip"); if (tip) { tip.classList.add("is-hidden"); setTimeout(() => tip.classList.remove("is-hidden"), 1200); } } }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="8" /><path d="M3 11h16M11 3c2.8 2.5 2.8 13.5 0 16M11 3c-2.8 2.5-2.8 13.5 0 16" /><circle className="yyc-ws-lens" cx="18" cy="18" r="3.6" strokeWidth="2" /><path d="M20.6 20.6l1.9 1.9" strokeWidth="2.2" /></svg>
                <span className="yyc-ws-name">{t.webSwitch}</span>
                <span className="yyc-ws-mini" aria-hidden="true" />
              </button>
              <span id="yyc-ws-tip" role="tooltip" className="yyc-ws-tip">{webAvailable ? t.webSwitchHint : hosted ? t.webSwitchNotOn : t.webSwitchNeedsServer}</span>
            </span>
            <span className="yyc-cmp-vr" aria-hidden="true" />
            <input
              ref={inputElRef}
              value={q} onChange={(e) => onQChange(e.target.value)} onKeyDown={onInputKeyDown}
              placeholder={t.chatPh} disabled={index.length === 0} className="yyc-chat-input" aria-label={t.chatPh}
            />
            <span className="yyc-cmp-hr" aria-hidden="true" />
            <ModelPicker models={models} flash={flash} />
            {busy ? (
              <button key="stop" type="button" className="yyc-btn-primary yyc-iconify yyc-send yyc-stop" onClick={stopAsk} title={t.stopAsk} style={{ padding: "11px 22px" }}>
                <span className="yyc-send-icon yyc-stop-icon" aria-hidden="true" /><span className="yyc-btn-label">{t.stopAsk}</span>
              </button>
            ) : (
              <button key="send" className="yyc-btn-primary yyc-iconify yyc-send" onClick={send} disabled={!q.trim() || index.length === 0} title={t.send} style={{ padding: "11px 22px" }}>
                <Icon name="arrowRight" size={17} className="yyc-send-icon" /><span className="yyc-btn-label">{t.send}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
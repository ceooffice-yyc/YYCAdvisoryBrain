// A minimal, injection-safe renderer for AI answers: paragraphs, headings, bullet and numbered lists, **bold**, and (online research only) [W3] source tags.
// It builds React elements only (never innerHTML), so model output can never inject markup. Moved here from ChatPanel.jsx so the online research box can use it too.

import { memo } from "react";
import { CiteLink } from "./CiteLink.jsx";
/* [W3] becomes a small numbered link to online source 3. A tag with no matching source, or a link that is not http(s), is dropped, never shown as a dead number. */
function renderInline(s, keyBase, sources, cites, onCite, evidence) {
  return String(s).split(/(\*\*[^*]+\*\*|\s?\[W\d+\]|\s?\[S\d+\])/g).map((p, i) => {
    if (/^\*\*[^*]+\*\*$/.test(p)) return <strong key={keyBase + i}>{renderInline(p.slice(2, -2), `${keyBase}${i}-`, sources, cites, onCite, evidence)}</strong>;
    const own = /^\s?\[S(\d+)\]$/.exec(p); // [S2]: a small link to reference 2 in the library
    if (own) {
      const c = cites?.[Number(own[1]) - 1];
      if (!c || !onCite) return null;
      const where = `${c.doc_title}${c.section ? `, ${c.section}` : ""}`;
      return <CiteLink key={keyBase + i} cite={c} evidence={evidence} onOpen={onCite} className="yyc-wtag yyc-stag" label={`Source ${own[1]}: ${where}`}>{own[1]}</CiteLink>;
    }
    const tag = /^\s?\[W(\d+)\]$/.exec(p);
    if (!tag) return p;
    const src = (sources || []).find((x) => x.n === Number(tag[1]));
    if (!src || !/^https?:\/\//i.test(src.url)) return null;
    return (
      <a key={keyBase + i} className="yyc-wtag" href={src.url} target="_blank" rel="noopener noreferrer" title={`${src.title}${src.domain ? ` (${src.domain})` : ""}`} aria-label={`Online source ${src.n}: ${src.title}`}>{src.n}</a>
    );
  });
}

// memo: an answer that has not changed is not worked out again when something else on the screen does
export const MarkdownLite = memo(function MarkdownLite({ text, sources, cites, onCite, evidence }) {
  const blocks = [];
  let list = null;
  const flush = () => { if (list) { blocks.push(list); list = null; } };
  String(text || "").split(/\r?\n/).forEach((raw) => {
    const line = raw.trimEnd();
    const b = line.match(/^\s*[-*•]\s+(.*)$/);
    const n = line.match(/^\s*(\d+)[.)]\s+(.*)$/);
    if (b || n) {
      const type = b ? "ul" : "ol";
      if (!list || list.type !== type) { flush(); list = { type, start: n ? Number(n[1]) : 1, items: [] }; }
      list.items.push(b ? b[1] : n[2]);
      return;
    }
    flush();
    if (!line.trim()) return;
    const h = line.match(/^#{1,4}\s+(.*)$/);
    blocks.push(h ? { type: "h", text: h[1] } : { type: "p", text: line });
  });
  flush();
  return (
    <div className="yyc-md">
      {blocks.map((bl, i) => {
        if (bl.type === "ul" || bl.type === "ol") {
          const Tag = bl.type;
          return <Tag key={i} start={bl.type === "ol" ? bl.start : undefined}>{bl.items.map((it, j) => <li key={j}>{renderInline(it, `${i}-${j}-`, sources, cites, onCite, evidence)}</li>)}</Tag>;
        }
        if (bl.type === "h") return <div key={i} className="yyc-md-h">{renderInline(bl.text, `${i}-`, sources, cites, onCite, evidence)}</div>;
        return <p key={i}>{renderInline(bl.text, `${i}-`, sources, cites, onCite, evidence)}</p>;
      })}
    </div>
  );
});

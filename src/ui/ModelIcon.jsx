// Plain line icons for the AI models: drawn in the text colour, no brand colours. The shapes are our own, not the companies' logos.
const SHAPES = {
  gpt: <><path d="M12 2.8l7.9 4.55v9.3L12 21.2l-7.9-4.55v-9.3z" /><path d="M12 8.2v7.6M8.4 10.1l7.2 3.8M15.6 10.1l-7.2 3.8" /></>,
  qwen: <><circle cx="11" cy="11" r="6.6" /><path d="M15.4 15.6l4.1 4.1" /><circle cx="11" cy="11" r="1.7" fill="currentColor" stroke="none" /></>,
  gem: <path fill="currentColor" stroke="none" d="M12 2.6c.8 4.7 4.7 8.6 9.4 9.4-4.7.8-8.6 4.7-9.4 9.4-.8-4.7-4.7-8.6-9.4-9.4 4.7-.8 8.6-4.7 9.4-9.4z" />,
  other: <><rect x="6" y="6" width="12" height="12" rx="2.5" /><path d="M9.5 2.5v3.5M14.5 2.5v3.5M9.5 18v3.5M14.5 18v3.5M2.5 9.5H6M2.5 14.5H6M18 9.5h3.5M18 14.5h3.5" /></>,
};
const iconKeyOf = (m) => { const s = `${(m && m.id) || ""} ${(m && m.label) || ""}`.toLowerCase(); return s.includes("gemini") ? "gem" : s.includes("qwen") ? "qwen" : /gpt|oss/.test(s) ? "gpt" : "other"; };

/* framed: the thin outlined square used in lists; without it the icon stands alone (inside the chip) */
export function ModelIcon({ model, size = 16, framed = false }) {
  const svg = <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" style={{ flexShrink: 0 }}>{SHAPES[iconKeyOf(model)]}</svg>;
  if (!framed) return svg;
  const box = size + 16;
  return <span className="yyc-mp-tile" style={{ width: box, height: box }} aria-hidden="true">{svg}</span>;
}

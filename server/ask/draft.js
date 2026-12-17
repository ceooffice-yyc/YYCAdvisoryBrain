// The answer while it is still being written. The AI replies with JSON ({"answerable":..,"answer":"..","followups":[..]}), so the text so far
// is read out of the unfinished reply. Nothing is shown unless the AI has already said it can answer. PURE JavaScript (server and browser).
import { SOURCE_TAG, HALF_TAG, normalizeTags } from './tags.js';

const ESCAPES = { n: '\n', t: '\t', r: '', b: '', f: '', '"': '"', '\\': '\\', '/': '/' };

export function partialAnswer(content) {
  const text = String(content || '');
  const start = /"answer"\s*:\s*"/.exec(text);
  if (!start || !/"answerable"\s*:\s*true/.test(text.slice(0, start.index))) return '';
  let out = '';
  for (let i = start.index + start[0].length; i < text.length && text[i] !== '"'; i++) {
    if (text[i] !== '\\') { out += text[i]; continue; }
    const next = text[++i];
    if (next === undefined) break; // the escape is not complete yet
    if (next === 'u') {
      const hex = text.slice(i + 1, i + 5);
      if (!/^[0-9a-f]{4}$/i.test(hex)) break;
      out += String.fromCharCode(parseInt(hex, 16));
      i += 4;
    } else out += ESCAPES[next] ?? next;
  }
  // the source tags ([C2], [R3]) are not for the reader, including one that is only half written
  return closeMarks(normalizeTags(out).replace(new RegExp(` ?${SOURCE_TAG.source}`, 'gi'), '').replace(new RegExp(` ?${HALF_TAG.source}`, 'i'), ''));
}

/* bold or a heading that is only half written must not show its ** or ### */
function closeMarks(text) {
  const s = text.replace(/(^|\n)#{1,4} ?$/, '$1').replace(/(^|[^*])\*$/, '$1');
  const at = s.lastIndexOf('\n') + 1;
  const line = s.slice(at);
  const open = line.lastIndexOf('**');
  return line.split('**').length % 2 === 0 ? s.slice(0, at) + line.slice(0, open) + line.slice(open + 2) : s;
}

/* -> onContent(reply so far) that tells `onDraft` only what changed: { at, add } = keep the first `at` characters, then add this */
export function draftSender(onDraft) {
  let sent = '';
  return (content) => {
    const next = partialAnswer(content);
    if (next === sent || (!next && !sent)) return;
    let at = 0;
    while (at < sent.length && sent[at] === next[at]) at++;
    sent = next;
    try { onDraft({ at, add: next.slice(at) }); } catch { /* showing the draft must never break the answer */ }
  };
}

// The "how did the search do" line under a question in the Ask log. PURE: numbers in, one line of text out.
// row.search is what the server saved with the question (counts, scores; see server/ask/retrievalStats.js), row.timings the time each step took.
// Rows from before the numbers were saved have no search: they show only the times, or nothing.

export function searchLine(row, t) {
  const s = row && row.search;
  const tm = row && row.timings;
  const parts = [];
  const secs = (ms) => `${(ms / 1000).toFixed(1)}s`;
  if (s) {
    if (s.nothing_found) parts.push(t.askLogNothing);
    else {
      const withUsed = (found, used, word) => `${found} ${word}${used != null && Number(used) !== Number(found) ? ` (${used} ${t.askLogUsed})` : ''}`;
      parts.push(withUsed(Number(s.passages_found) || 0, s.passages_used, t.askLogPassages));
      if (Number(s.records_found) > 0) parts.push(withUsed(Number(s.records_found), s.records_used, t.askLogRecords));
      const top = String(s.passage_scores || '').split(',')[0].trim(); // best first; tagged materials are not in these (see retrievalStats.js)
      if (top) parts.push(`${t.askLogTop} ${top}`);
      if (s.score_gap !== null && s.score_gap !== undefined) parts.push(`${t.askLogGap} ${s.score_gap}`);
      if (Number(s.tagged_materials) > 0) parts.push(`${t.askLogTagged} ${s.tagged_materials}`);
    }
  }
  if (tm && Number(tm.retrieve) > 0) parts.push(`${t.askLogSearchTime} ${secs(Number(tm.retrieve))}`);
  if (tm && Number(tm.answer) > 0) parts.push(`${t.askLogAnswerTime} ${secs(Number(tm.answer))}`);
  return parts.join(" · ");
}

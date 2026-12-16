// What the search did, as plain numbers for the usage monitor (server/trace.js). PURE JavaScript.
// Numbers and material IDs only: never the question, never passage text, never material titles (a title can hold a client's name).
//
// Two different scales are reported and must not be mixed: passage scores (meaning + keyword search) and record scores (keyword ranking of lever records).

const TOP = 6;
const round = (n) => Math.round(n * 10000) / 10000;
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/* chunks: [{doc_id, score}]   records: ranked lever records [{doc_id, _score}]   used: { passages, records } after the size budget   ms: time the search took */
export function retrievalSummary({ chunks = [], records = [], mode = null, used = {}, ms = null } = {}) {
  const passages = [...chunks].sort((a, b) => num(b.score) - num(a.score));
  // A passage from a material the person tagged with @ is given the best possible score so it comes first. That says nothing about how well the
  // search did, so the scores and the gap are worked out from the passages the search itself found.
  const searched = passages.filter((c) => !c.pinned);
  const tagged = new Set(passages.filter((c) => c.pinned).map((c) => c.doc_id));
  const passageScores = searched.slice(0, TOP).map((c) => round(num(c.score)));
  const recordScores = records.slice(0, TOP).map((r) => round(num(r._score)));
  const materials = [...new Set([...passages.map((c) => c.doc_id), ...records.map((r) => r.doc_id)].filter(Boolean))].slice(0, TOP);
  const nothing = !passages.length && !records.length;
  const gap = passageScores.length > 1 ? round(passageScores[0] - passageScores[1]) : null;
  const usedTotal = num(used.passages) + num(used.records);
  return {
    metadata: {
      mode: mode || 'unknown',
      passages_found: passages.length,
      tagged_materials: tagged.size,
      records_found: records.length,
      passages_used: num(used.passages),
      records_used: num(used.records),
      passage_scores: passageScores.join(', '),
      record_scores: recordScores.join(', '),
      score_gap: gap,
      material_ids: materials.join(', '),
      nothing_found: nothing,
      ...(Number.isFinite(ms) ? { search_ms: Math.round(ms) } : {}),
    },
    scores: {
      ...(passageScores.length ? { retrieval_top_score: passageScores[0] } : {}),
      ...(gap !== null ? { retrieval_score_gap: gap } : {}),
      retrieval_results_used: usedTotal,
      retrieval_nothing_found: nothing ? 1 : 0,
    },
  };
}

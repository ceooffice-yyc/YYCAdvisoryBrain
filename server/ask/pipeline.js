// Ask the Brain, start to finish. PURE JavaScript: no network, database or browser APIs of its own. Everything it needs comes in as `deps`,
// so the same pipeline runs on the hosted server (server/ask/serverDeps.js), in the browser for the no-database local mode
// (src/askLocal.js), and in tests and the evaluation script with fakes.
//
//   1 understand   server/ask/router.js       intent (list or question), standalone rewrite, keywords        (1 small AI call)
//   2 retrieve     deps.retrieve              the best chunks: keyword + meaning on the server, BM25 in the browser
//   3 context      server/ask/context.js      lever records + chunks -> tagged text within the size budget
//   4 answer       server/ask/prompt.js       the answer, tagged with its sources                           (1 AI call)
//   5 finalize     server/ask/postprocess.js  references, evidence, match %, closest document: all built in code
//   6 verify       server/ask/verify.js       figures in the answer that appear nowhere in the sources
//
// deps = {
//   llm:      { json(prompt, { maxTokens, retries }) -> parsed JSON object },
//   retrieve: async ({ question, standalone, keywords, taggedIds }) -> { chunks:[{doc_id,pos,heading,text,score}], docs:[{id,title,doc_type,industry,sections}], mode },
//   records:  async () -> all lever records,
//   docIndex: async () -> [{ id, title, doc_type, industry }],
//   now?:     () -> ms
//   onStep?:  ({ id, state: 'start' | 'done', ms?, info? })   progress for the chat screen (server/ask/steps.js)
// }

import { isSmallTalk, smallTalkReply, analyzeQuestion, searchHints, detectLever } from './router.js';
import { rankRecords, buildContext } from './context.js';
import { buildAnswerPrompt } from './prompt.js';
import { finalizeAnswer } from './postprocess.js';
import { stepLog } from './steps.js';
import { findNames } from './names.js';
import { draftSender } from './draft.js';
import { cleanFollowups, fallbackFollowups } from './followups.js';
import { retrievalSummary } from './retrievalStats.js';
import { isMore, quickAnswer, NOTHING_MORE, MORE_OF_WHAT } from './quick.js';

export class AskError extends Error {
  constructor(kind, message, extra = {}) { super(message); this.kind = kind; Object.assign(this, extra); }
}

const MAX_QUESTION = 2000;

/* the last few chat messages, shortened, as plain text for the prompts */
export function formatHistory(history) {
  const list = (Array.isArray(history) ? history : []).slice(-4);
  return list
    .map((m, k) => `${m && m.role === 'user' ? 'Q' : 'A'}: ${String((m && m.text) || '').slice(0, k === list.length - 1 ? 900 : 300)}`)
    .join('\n');
}

const empty = { citations: [], evidence: [], closest: null, retrieved: [], unsupportedFigures: [], uncited: false };

/* an answer written from the library's own data: no search, no AI call, nothing to cite */
const fromLibrary = (text, question, ms) => ({ ...empty, kind: 'library', answerable: true, text, notes: { intent: 'library', standalone: question, keywords: [], mode: 'library' }, trace: { ms: { total: ms } } });

export async function runAsk(input, deps) {
  const now = deps.now || Date.now;
  const t0 = now();
  const question = String((input && input.question) || '').trim().slice(0, MAX_QUESTION);
  if (!question) throw new AskError('bad_request', 'Empty question');
  if (isSmallTalk(question)) return { ...empty, kind: 'greeting', answerable: true, text: smallTalkReply(question), notes: {}, trace: {} };

  let history = formatHistory(input.history);
  const steps = stepLog(deps.onStep, now);
  let records;
  let index;
  try {
    [records, index] = await Promise.all([deps.records(), deps.docIndex()]);
  } catch (e) {
    throw new AskError('retrieval_failed', `Search failed: ${e.message}`);
  }
  // documents the person is asking about: tagged with @ in this message, or carried over from an earlier one by the chat screen
  let taggedIds = Array.isArray(input.taggedIds) ? input.taggedIds.slice(0, 5) : [];

  const quick = taggedIds.length ? null : quickAnswer(question, { records, index });
  if (quick) return fromLibrary(quick, question, now() - t0);

  // "got more?": the same search as the question before it, without the materials already given
  const more = !taggedIds.length && isMore(question);
  let asked = question;
  let seen = new Set();
  if (more) {
    const before = (Array.isArray(input.history) ? input.history : []).filter((m) => m && m.role === 'user' && !isMore(m.text)).pop();
    if (!before) return fromLibrary(MORE_OF_WHAT, question, now() - t0);
    asked = String(before.text).slice(0, MAX_QUESTION);
    history = '';
    seen = new Set(Array.isArray(input.seenIds) ? input.seenIds : []);
    records = records.filter((r) => !seen.has(r.doc_id));
  }
  // nothing tagged: the materials the question names are worked out from the library's titles
  const named = taggedIds.length || more ? [] : findNames(asked, index, records);
  if (named.length) taggedIds = named.map((d) => d.id);
  const about = taggedIds.map((id) => (index.find((d) => d.id === id) || {}).title).filter(Boolean);
  steps.start('understand'); // only now: the answers above need no thinking, so the screen is not told of any
  const analysis = await analyzeQuestion(asked, history, deps.llm, { about, levers: [...new Set(records.map((r) => r.lever))].filter((l) => l !== 'others') }); // "others" is the catch-all, never a lever the person named
  const t1 = now();
  // the search must not depend on the AI remembering the name: add it if neither the question nor the rewrite has it
  const wording = `${asked} ${analysis.standalone}`.toLowerCase();
  if (about.length && !about.some((title) => wording.includes(title.toLowerCase()))) analysis.standalone = `${analysis.standalone} (about ${about.join(', ')})`;
  if (more) analysis.intent = 'list';
  const hints = searchHints(analysis, asked);
  const keywordText = hints.join(' ');
  steps.end('understand', { intent: analysis.intent, standalone: analysis.standalone, keywords: (analysis.keywords || []).slice(0, 8) });
  steps.start('search');

  let retrieval;
  try {
    // a rewrite is only trusted when there is a conversation to resolve; a first question is searched exactly as typed
    retrieval = await deps.retrieve({ question: asked, standalone: history ? analysis.standalone : asked, keywords: hints, taggedIds });
  } catch (e) {
    throw new AskError('retrieval_failed', `Search failed: ${e.message}`);
  }
  const t2 = now();

  const docs = new Map(index.map((d) => [d.id, { ...d, sections: [] }]));
  (retrieval.docs || []).forEach((d) => docs.set(d.id, { ...(docs.get(d.id) || {}), ...d }));
  const chunks = (retrieval.chunks || []).filter((c) => docs.has(c.doc_id) && !seen.has(c.doc_id));
  const isList = analysis.intent === 'list';
  const ranked = rankRecords({
    question: asked, keywordText, records, titleOf: (id) => docs.get(id) && docs.get(id).title,
    limit: isList ? analysis.count : 6, lever: isList ? analysis.lever : null, diverse: isList, focusIds: taggedIds,
    topic: analysis.lever || detectLever(analysis.standalone), // what a comparison is about
  });

  const found = [...new Set(chunks.map((c) => c.doc_id))].map((id) => docs.get(id).title);
  steps.end('search', { library: index.length, passages: chunks.length, records: ranked.length, mode: retrieval.mode, materialCount: found.length, materials: found.slice(0, 6) });

  const base = {
    ...(named.length ? { named } : {}), // so the screen can show who this was taken to be about, and let it be removed
    notes: { intent: analysis.intent, count: analysis.count, lever: analysis.lever || null, keywords: analysis.keywords, standalone: analysis.standalone, analysis: analysis.source, mode: retrieval.mode, chunks: chunks.length, records: ranked.length },
  };
  if (more && !chunks.length && !ranked.length) return fromLibrary(NOTHING_MORE, question, now() - t0);
  // nothing at all was found: say so without spending an AI call
  // the numbers go to the usage monitor and are kept with the question in the ask log (trace.search): counts, scores and IDs, never text
  let search = null;
  const reportSearch = (used) => {
    const summary = retrievalSummary({ chunks, records: ranked, mode: retrieval.mode, used, ms: t2 - t1 });
    search = summary.metadata;
    if (deps.onRetrieval) deps.onRetrieval(summary);
  };
  if (!chunks.length && !ranked.length) reportSearch({});
  if (!chunks.length && !ranked.length) return { ...empty, ...base, kind: 'answer', answerable: false, text: '', steps: steps.done, trace: { search, ms: { analysis: t1 - t0, retrieve: t2 - t1, answer: 0, total: now() - t0 } } };

  steps.start('write');
  const context = buildContext({ chunks, docs, records: ranked, focusIds: taggedIds });
  reportSearch({ passages: context.usedChunks.length, records: context.usedRecords.length });
  const prompt = buildAnswerPrompt({ question: more ? `${asked} (give other examples: the ones from other materials were already given)` : question, history, sourcesBlock: context.sourcesBlock, recordsBlock: context.recordsBlock, intent: analysis.intent, count: analysis.count, about });
  const raw = await deps.llm.json(prompt, { maxTokens: 2000, retries: 1, expectedOutput: 900, ...(deps.onDraft ? { onContent: draftSender(deps.onDraft) } : {}) });
  const t3 = now();
  steps.end('write', { passages: context.usedChunks.length, records: context.usedRecords.length });
  steps.start('check');

  const final = finalizeAnswer({ raw, context, question, keywordText, docs, docIds: index.map((d) => d.id), mode: retrieval.mode, allChunks: chunks });
  steps.end('check', { sources: (final.citations || []).length, unmatched: (final.unsupportedFigures || []).length, covered: final.answerable !== false });
  if (more && final.answerable === false) return fromLibrary(NOTHING_MORE, question, now() - t0); // not a gap in the library: it was answered a moment ago
  const seenDocs = new Map();
  [...chunks].sort((a, b) => b.score - a.score).forEach((c) => { if (!seenDocs.has(c.doc_id)) seenDocs.set(c.doc_id, { doc_id: c.doc_id, title: docs.get(c.doc_id).title, score: Number((c.score || 0).toFixed(4)) }); });
  // "Ask next": the AI's suggestions when they pass the checks, otherwise plain ones from what the search found
  let followups = [];
  if (final.answerable) {
    followups = cleanFollowups(raw && raw.followups, question);
    if (!followups.length) {
      const used = (final.citations || []).map((c) => c.doc_title);
      followups = fallbackFollowups({ question: asked, titles: [...seenDocs.values()].map((d) => d.title), used: [...used, ...about], levers: ranked.map((r) => r.lever), asked: analysis.lever });
    }
  }
  return {
    ...final,
    ...(followups.length ? { followups } : {}),
    ...base,
    kind: 'answer',
    steps: steps.done,
    retrieved: [...seenDocs.values()],
    trace: {
      chunkRefs: context.usedChunks.map((c) => `${c.doc_id}#${c.pos}`),
      recordRefs: context.usedRecords.map((r) => r.id),
      promptChars: prompt.length,
      search,
      ms: { analysis: t1 - t0, retrieve: t2 - t1, answer: t3 - t2, total: now() - t0 },
    },
  };
}

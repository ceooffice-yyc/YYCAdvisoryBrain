// What the search is actually given: follow-up questions and questions that are not in English.
import test from 'node:test';
import assert from 'node:assert/strict';
import { runAsk } from '../server/ask/pipeline.js';
import { buildAnalysisPrompt } from '../server/ask/router.js';
import { searchChunks } from '../server/indexing.js';

const FOLLOW_UP = 'what about 60/40?';
const FULL = 'Is a 60/40 ownership split between co-founders better than 50/50?';

/* runs the pipeline up to the search and returns what the search received */
async function searchInput({ question, history = [], analysis }) {
  let seen;
  await runAsk({ question, history }, {
    llm: { json: async (p) => { if (p.startsWith('You prepare')) { if (!analysis) throw new Error('rate limited'); return analysis; } return { answerable: false, answer: '' }; } },
    retrieve: async (args) => { seen = args; return { chunks: [], docs: [], mode: 'hybrid' }; },
    records: async () => [],
    docIndex: async () => [],
  });
  return seen;
}

/* runs the index search with Gemini and the database faked, and returns the text that was embedded and the keyword query */
async function sent(question, keywords, options) {
  const realFetch = globalThis.fetch;
  const out = {};
  globalThis.fetch = async (url, init) => {
    out.embedded = JSON.parse(init.body).requests[0].content.parts[0].text;
    return { ok: true, json: async () => ({ embeddings: [{ values: Array(768).fill(0.1) }] }) };
  };
  try {
    await searchChunks({ rpc: async (fn, args) => { out.query = args.query_text; return { data: [], error: null }; } }, { GEMINI_API_KEY: 'test-key' }, question, keywords, options);
  } finally {
    globalThis.fetch = realFetch;
  }
  return out;
}

test('a follow-up is searched with the rewritten full question', async () => {
  const history = [{ role: 'user', text: 'Is it mandatory to avoid 50/50 ownership?' }, { role: 'ai', text: 'No.' }];
  const seen = await searchInput({ question: FOLLOW_UP, history, analysis: { intent: 'question', standalone: FULL, keywords: ['deadlock'] } });
  assert.equal(seen.standalone, FULL);
  const out = await sent(seen.question, seen.keywords, { standalone: seen.standalone });
  assert.equal(out.embedded, FULL); // meaning search
  assert.match(out.query, /ownership/); // keyword search
});

test('a first question is searched as typed, even if the AI rewords it', async () => {
  const seen = await searchInput({ question: 'Should partners split equally?', analysis: { intent: 'question', standalone: 'Something else entirely', keywords: [] } });
  assert.equal(seen.standalone, 'Should partners split equally?');
  const out = await sent(seen.question, seen.keywords, { standalone: seen.standalone });
  assert.equal(out.embedded, 'Should partners split equally?');
});

test('if the analysis call fails, the typed question is searched', async () => {
  const seen = await searchInput({ question: FOLLOW_UP, history: [{ role: 'user', text: 'About ownership' }] });
  assert.equal(seen.standalone, FOLLOW_UP);
  assert.equal((await sent(seen.question, seen.keywords, {})).embedded, FOLLOW_UP);
});

test('the rewrite is not lost when there are many keywords', async () => {
  const many = Array.from({ length: 60 }, (_, i) => `word${i}`);
  const out = await sent(FOLLOW_UP, many, { standalone: FULL });
  assert.match(out.query, /founders/);
});

test('Chinese questions: English keywords are asked for and reach the keyword search', async () => {
  const question = '两个合伙人应该平分股权吗？';
  assert.match(buildAnalysisPrompt(question, ''), /ALWAYS IN ENGLISH/);
  const seen = await searchInput({ question, analysis: { intent: 'question', standalone: question, keywords: ['co-founders', 'equal shareholding'] } });
  const out = await sent(seen.question, seen.keywords, { standalone: seen.standalone });
  assert.equal(out.embedded, question); // the meaning model reads Chinese itself
  assert.equal(out.query, 'co or founders or equal or shareholding');
});

// The golden questions file stays well formed, and its no-cost questions really cost nothing (checked on every push; the rest need the library: npm run eval).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { runAsk } from '../server/ask/pipeline.js';

const { questions } = JSON.parse(fs.readFileSync(new URL('../eval/golden.json', import.meta.url), 'utf8'));

test('GOLDEN-01 every question has its own id, a known type and what it needs', () => {
  assert.equal(new Set(questions.map((q) => q.id)).size, questions.length);
  for (const q of questions) {
    assert.ok(['answer', 'partial', 'list', 'refuse', 'free', 'more'].includes(q.type), q.id);
    assert.ok(q.q, q.id);
    if (q.type === 'answer' || q.type === 'partial') assert.ok(q.docs && q.docs.length, q.id);
    if (q.type === 'more') assert.ok(q.history && q.seen, q.id);
    if (q.type === 'free') assert.ok(['greeting', 'library'].includes(q.kind), q.id);
  }
});

test('GOLDEN-02 greetings and library questions are answered without search or AI', async () => {
  const deps = {
    llm: { json: async () => { throw new Error('AI called'); } },
    retrieve: async () => { throw new Error('searched'); },
    records: async () => [{ id: '1', doc_id: 'a', lever: 'price' }],
    docIndex: async () => [{ id: 'a', title: 'Alpha', created: 1 }],
  };
  for (const q of questions.filter((x) => x.type === 'free')) {
    const out = await runAsk({ question: q.q }, deps);
    assert.equal(out.kind, q.kind, q.id);
    if (q.has) assert.ok(out.text.includes(q.has), q.id);
  }
});

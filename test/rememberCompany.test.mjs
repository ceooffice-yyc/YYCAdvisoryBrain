// Online research remembers the company from earlier in the chat. A fake AI and a fake search: no network. All names are invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startOnline } from '../server/ask/web.js';

const ENV = { WEB_SEARCH: 'on', GEMINI_SEARCH_API_KEY: 'k', GEMINI_SEARCH_MODEL: 'm-a' };
const LAST = 'Zentora Foods Sdn Bhd';

/* which company would be researched for this message? */
async function picked(question, focus, lastCompany = LAST) {
  const state = await startOnline({
    question, history: '', lastCompany, env: ENV, sleep: async () => {}, log: () => {},
    llm: { json: async () => { if (!focus) throw new Error('rate limited'); return focus; } },
    fetchImpl: async () => { throw new Error('no network in tests'); },
  });
  return state.focus.company;
}

test('a follow-up with a problem and no name uses the earlier company', async () => {
  assert.equal(await picked('any government grants?', { company: null, issue: 'government grants' }), LAST);
});
test('a follow-up that points back at the company uses it too', async () => {
  assert.equal(await picked('tell me more about them', { company: null, issue: null }), LAST);
});
test('a newly named company wins', async () => {
  assert.equal(await picked('now Acme Bakery has the same problem', { company: 'Acme Bakery', issue: 'cash flow' }), 'Acme Bakery');
});
test('a remark with no problem in it does not start a search', async () => {
  assert.equal(await picked('ok noted, that helps a lot', { company: null, issue: null }), '');
});
test('if the message cannot be read, the old company is not guessed', async () => {
  assert.equal(await picked('now Acme Bakery has the same problem', null), '');
});
test('what is remembered is cleaned like anything else that is searched', async () => {
  assert.equal(await picked('any grants?', { company: null, issue: 'grants' }, 'Zentora Foods (boss@zentora.example)'), 'Zentora Foods');
  assert.equal(await picked('any grants?', { company: null, issue: 'grants' }, 'my company'), '');
});

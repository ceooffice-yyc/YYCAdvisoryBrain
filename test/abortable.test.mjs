// "Stop" ends the wait at once.
import test from 'node:test';
import assert from 'node:assert/strict';
import { abortable } from '../src/lib/abortable.js';

test('STOP-01 the wait ends when stopped; otherwise the result or the error comes through', async () => {
  assert.equal(await abortable(Promise.resolve('ok'), new AbortController().signal), 'ok');
  await assert.rejects(abortable(Promise.reject(new Error('broke')), new AbortController().signal), /broke/);
  const c = new AbortController();
  const waiting = abortable(new Promise(() => {}), c.signal);
  c.abort();
  await assert.rejects(waiting, { name: 'AbortError' });
  await assert.rejects(abortable(Promise.reject(new Error('late')), c.signal), { name: 'AbortError' });
});

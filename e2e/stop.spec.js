// Stop, edit, try again, and following the answer on a phone. The server is made up.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { signedInAs } from './helpers.js';

const reply = { kind: 'answer', answerable: true, logId: 'log-1', text: 'A finished answer.', citations: [], evidence: [], retrieved: [] };
const words = 'The bakery added a small delivery fee and kept its regular customers. ';

async function openAsk(page) {
  await signedInAs(page);
  await page.addInitScript(() => { // an /api/ask that sends its lines only when the test says so, and honours "Stop"
    const real = window.fetch.bind(window);
    window.asked = [];
    window.fetch = (url, init) => {
      if (!String(url).includes('/api/ask')) return real(url, init);
      window.asked.push(JSON.parse(init.body));
      const stream = new ReadableStream({ start(c) {
        window.say = (o) => c.enqueue(new TextEncoder().encode(JSON.stringify(o) + '\n'));
        window.finish = (status, body) => { window.say({ done: { status, body } }); c.close(); };
        init.signal?.addEventListener('abort', () => { window.aborted = (window.aborted || 0) + 1; c.error(new DOMException('Stopped', 'AbortError')); });
      } });
      return Promise.resolve(new Response(stream, { headers: { 'content-type': 'application/x-ndjson' } }));
    };
  });
  await page.goto('/');
  await page.locator('.yyc-doc').first().waitFor({ timeout: 15_000 });
  await page.locator('.yyc-nav-item:visible, .yyc-botnav-item:visible').filter({ hasText: 'Ask the Brain' }).first().click();
}
const ask = async (page, q) => {
  const before = await page.evaluate(() => window.asked.length);
  await page.getByPlaceholder(/Ask anything/).fill(q);
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.asked.length)).toBe(before + 1);
};
const write = (page, text) => page.evaluate((add) => window.say({ draft: { at: 0, add } }), text);
const stop = async (page) => { await page.waitForTimeout(500); await page.getByRole('button', { name: 'Stop', exact: true }).click(); };

for (const size of [{ width: 1280, height: 800 }, { width: 375, height: 667 }]) {
  test(`STOP-UI stop, edit and try again (${size.width}px)`, async ({ page }) => {
    await page.setViewportSize(size);
    await openAsk(page);
    const box = page.getByPlaceholder(/Ask anything/);

    await ask(page, 'first question');
    await stop(page); // before any words
    await expect(page.getByText('Stopped.', { exact: true })).toBeVisible();
    await expect(page.locator('.yyc-typing')).toHaveCount(0);
    expect(await page.evaluate(() => window.aborted)).toBe(1);

    await ask(page, 'second question');
    await write(page, words);
    await expect(page.locator('.yyc-draft')).toContainText('delivery fee');
    await page.waitForTimeout(500);
    await stop(page); // part of the way
    await expect(page.locator('.yyc-draft')).toHaveCount(0);
    await expect(page.getByText(/Stopped before it finished/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Copy answer' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Edit question' }).click();
    await expect(box).toHaveValue('second question');
    await expect(box).toBeFocused();

    await ask(page, 'third question');
    expect(await page.evaluate(() => window.asked.at(-1).history.map((m) => m.text))).not.toContain('Stopped.');
    await page.evaluate(() => window.finish(500, { error: 'The server broke.' }));
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
    expect((await new AxeBuilder({ page }).include('.yyc-chat-wrap').analyze()).violations).toEqual([]);
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect.poll(() => page.evaluate(() => window.asked.at(-1).question)).toBe('third question');
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
    await page.evaluate((body) => window.finish(200, body), reply);
    await expect(page.getByText('A finished answer.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit question' })).toHaveCount(1); // only the last question

    await ask(page, 'fourth question');
    await page.getByRole('button', { name: 'Clear chat' }).click();
    await expect(page.locator('.yyc-msg-row')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Ask', exact: true })).toBeVisible();
  });
}

test('FOLLOW-UI on a phone the page follows the words, until the reader scrolls up', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await openAsk(page);
  await ask(page, 'long question');
  const bottomInView = () => page.evaluate(() => document.querySelector('.yyc-draft')?.getBoundingClientRect().bottom <= window.innerHeight - document.querySelector('.yyc-botnav').offsetHeight + 1);
  await write(page, words.repeat(40));
  await expect.poll(async () => (await page.locator('.yyc-draft').textContent()).length, { timeout: 20_000 }).toBeGreaterThan(words.length * 38);
  expect(await bottomInView()).toBe(true);
  const stopBox = await page.getByRole('button', { name: 'Stop', exact: true }).boundingBox(); // always within reach, above the menu
  expect(stopBox.y + stopBox.height).toBeLessThanOrEqual(667 - (await page.locator('.yyc-botnav').boundingBox()).height);
  expect(stopBox.height).toBeGreaterThanOrEqual(44);
  await page.mouse.move(180, 300);
  await page.mouse.wheel(0, -500);
  await page.waitForTimeout(500);
  const at = await page.evaluate(() => window.scrollY);
  await page.evaluate((o) => window.say({ draft: o }), { at: words.length * 40, add: words.repeat(20) }); // added to the end, as the server does
  await expect.poll(async () => (await page.locator('.yyc-draft').textContent()).length, { timeout: 20_000 }).toBeGreaterThan(words.length * 58);
  expect(await page.evaluate(() => window.scrollY)).toBe(at);
});

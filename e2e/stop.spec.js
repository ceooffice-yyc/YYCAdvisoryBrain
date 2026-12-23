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
    await page.getByRole('dialog').getByRole('button', { name: 'Clear chat' }).click(); // it asks first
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

test('REGEN-01 Edit question is an icon with a name, and Regenerate replaces the last answer (keeping it if the new one fails)', async ({ page }) => {
  await openAsk(page);
  const box = page.getByPlaceholder(/Ask anything/);
  const done = (text) => page.evaluate((body) => window.finish(200, body), { ...reply, text });

  await ask(page, 'how do I price delivery');
  await done('First answer.');
  await expect(page.getByText('First answer.')).toBeVisible();

  const edit = page.getByRole('button', { name: 'Edit question' });
  await expect(edit).toHaveCount(1);
  await expect(edit).toHaveText(''); // an icon, no words
  expect(await edit.locator('svg').count()).toBe(1);
  await expect(edit).toHaveAttribute('title', 'Edit question');

  // regenerate: same question again, nothing typed into the box is lost, the question is not shown twice
  await box.fill('a half typed follow-up');
  await page.getByRole('button', { name: 'Regenerate answer' }).click();
  await expect.poll(() => page.evaluate(() => window.asked.length)).toBe(2);
  const second = await page.evaluate(() => window.asked.at(-1));
  expect(second.question).toBe('how do I price delivery');
  expect(second.regenerate).toBe(true);
  expect(second.history).toEqual([]); // the first answer is not fed back in as if it were history
  await expect(box).toHaveValue('a half typed follow-up');
  await expect(page.getByText('First answer.')).toBeVisible(); // the old one stays until the new one arrives
  await done('Second answer.');
  await expect(page.getByText('Second answer.')).toBeVisible();
  await expect(page.getByText('First answer.')).toHaveCount(0);
  await expect(page.locator('.yyc-bubble.is-user')).toHaveCount(1);

  // a failed regenerate keeps the answer we had and shows the error under it
  await page.getByRole('button', { name: 'Regenerate answer' }).click();
  await expect.poll(() => page.evaluate(() => window.asked.length)).toBe(3);
  await page.evaluate(() => window.finish(500, { error: 'The server broke.' }));
  await expect(page.getByText('Second answer.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Regenerate answer' })).toHaveCount(0); // only on a good last answer
  await page.getByRole('button', { name: 'Try again' }).click(); // Try again is a regenerate too: the question is not repeated on screen
  await expect.poll(() => page.evaluate(() => window.asked.length)).toBe(4);
  await done('Third answer.');
  await expect(page.getByText('Third answer.')).toBeVisible();
  await expect(page.getByText('Second answer.')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  await expect(page.locator('.yyc-bubble.is-user')).toHaveCount(1);
});

test('REGEN-02 there is no Regenerate on a refusal, and Edit question keeps a 44px target on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await openAsk(page);
  await ask(page, 'something we do not cover');
  await page.evaluate(() => window.finish(200, { kind: 'answer', answerable: false, logId: 'log-2', text: '', citations: [], evidence: [], retrieved: [] }));
  await expect(page.getByRole('button', { name: 'Edit question' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Regenerate answer' })).toHaveCount(0);
  const b = await page.getByRole('button', { name: 'Edit question' }).boundingBox();
  expect(b.width).toBeGreaterThanOrEqual(44); expect(b.height).toBeGreaterThanOrEqual(44);
  await ask(page, 'a covered question');
  await page.evaluate((body) => window.finish(200, body), reply);
  const r = await page.getByRole('button', { name: 'Regenerate answer' }).boundingBox();
  expect(r.width).toBeGreaterThanOrEqual(34); expect(r.height).toBeGreaterThanOrEqual(34);
  expect((await new AxeBuilder({ page }).include('.yyc-chat-wrap').analyze()).violations).toEqual([]);
});

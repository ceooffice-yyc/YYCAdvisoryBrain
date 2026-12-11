// The answer appears word by word while it is written, then "Ask next" buttons. The server is made up.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { signedInAs, library } from './helpers.js';

const text = 'The bakery added a small delivery fee. Regular customers stayed, and the fee covered the rider. '.repeat(4).trim();
const body = { kind: 'answer', answerable: true, logId: 'log-1', text, citations: [], evidence: [], retrieved: [], followups: ['How did customers react?', 'What did Northwind do about this?'] };

for (const scheme of ['light', 'dark']) {
  for (const size of [{ width: 1280, height: 800 }, { width: 375, height: 667 }]) {
    test(`LIVE-UI the draft appears, then the answer and its buttons; a click asks it (${size.width}px, ${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize(size);
      await signedInAs(page);
      await page.addInitScript(() => { // an /api/ask that sends its lines only when the test says so
        const real = window.fetch.bind(window);
        window.asked = [];
        window.fetch = (url, init) => {
          if (!String(url).includes('/api/ask')) return real(url, init);
          window.asked.push(JSON.parse(init.body));
          const stream = new ReadableStream({ start(c) { window.say = (o) => c.enqueue(new TextEncoder().encode(JSON.stringify(o) + '\n')); window.hangUp = () => c.close(); } });
          return Promise.resolve(new Response(stream, { headers: { 'content-type': 'application/x-ndjson' } }));
        };
      });
      await page.goto('/');
      await page.locator('.yyc-doc').first().waitFor({ timeout: 15_000 });
      await page.locator('.yyc-nav-item:visible, .yyc-botnav-item:visible').filter({ hasText: 'Ask the Brain' }).first().click();
      await page.getByPlaceholder(/Ask anything/).fill('delivery fees?');
      await page.getByRole('button', { name: 'Ask', exact: true }).click();
      await page.waitForFunction(() => !!window.say);
      await page.evaluate((add) => { window.say({ step: { id: 'write', state: 'start' } }); window.say({ draft: { at: 0, add } }); }, text.slice(0, 200));
      await expect(page.locator('.yyc-draft')).toContainText('The bakery added');
      await expect(page.getByText(/Still writing/)).toBeVisible();
      await expect(page.locator('.yyc-typing')).toHaveCount(0); // the thinking card has stepped aside
      await page.waitForTimeout(600);
      expect((await new AxeBuilder({ page }).include('.yyc-chat-scroll').analyze()).violations).toEqual([]);
      await page.evaluate((done) => { window.say({ done: { status: 200, body: done } }); window.hangUp(); }, body);
      await expect(page.locator('.yyc-draft')).toHaveCount(0);
      await expect(page.getByRole('group', { name: 'Ask next' }).getByRole('button')).toHaveCount(2);
      expect((await new AxeBuilder({ page }).include('.yyc-chat-scroll').analyze()).violations).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.getByRole('button', { name: 'How did customers react?' }).click();
      await expect.poll(() => page.evaluate(() => window.asked.at(-1).question)).toBe('How did customers react?');
      await expect(page.locator('.yyc-followups')).toHaveCount(0); // gone once the next question is on its way
    });
  }
}

for (const size of [{ width: 1280, height: 800 }, { width: 375, height: 667 }]) {
  test(`LIVE-UI headings, bold and numbered references that open the material (${size.width}px)`, async ({ page }) => {
    await page.setViewportSize(size);
    await signedInAs(page);
    const cite = { doc_id: 'd1', doc_title: 'Acme Bakery: delivery fees without losing customers', section: 'Pricing' };
    const done = { ...body, followups: [], text: 'Both protect margin.\n\n### Acme Bakery\n- **Delivery fee:** added a small fee.', marked: 'Both protect margin.\n\n### Acme Bakery\n- **Delivery fee:** added a small fee. [S1]', citations: [cite] };
    await page.route('**/api/ask', (route) => route.fulfill({ json: done }));
    await page.route('**/api/db', (route) => { // opening a material asks for the whole document
      const sent = route.request().postDataJSON() || {};
      return sent.op === 'document' ? route.fulfill({ json: { doc: library().docs.find((d) => d.id === sent.id) } }) : route.fallback();
    });
    await page.goto('/');
    await page.locator('.yyc-doc').first().waitFor({ timeout: 15_000 });
    await page.locator('.yyc-nav-item:visible, .yyc-botnav-item:visible').filter({ hasText: 'Ask the Brain' }).first().click();
    await page.getByPlaceholder(/Ask anything/).fill('compare delivery fees');
    await page.getByRole('button', { name: 'Ask', exact: true }).click();
    await expect(page.locator('.yyc-md-h')).toHaveText('Acme Bakery');
    await expect(page.locator('.yyc-md strong')).toHaveText('Delivery fee:');
    await page.getByRole('button', { name: /^Sources/ }).click();
    await expect(page.locator('.yyc-cite-n')).toHaveText('1');
    expect((await new AxeBuilder({ page }).include('.yyc-chat-scroll').analyze()).violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole('button', { name: /^Source 1: Acme Bakery/ }).click();
    await expect(page.locator('.yyc-preview-head')).toContainText('Acme Bakery');
  });
}

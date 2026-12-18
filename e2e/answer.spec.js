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
      await expect(page.locator('.yyc-draft-row .yyc-avatar svg rect').first()).toBeVisible(); // the writer's avatar is the same brand mark as in every other answer (it was once a white icon on nothing, so it looked blank)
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

/* the preview card of a reference: on every width it is fully on screen, on top, and clear of the phone's bottom menu */
const SIZES = [[320, 568, true], [375, 667, true], [412, 915, true], [768, 1024, true], [667, 375, true], [1280, 800, false], [1920, 1080, false], [1024, 600, false]];
for (const [width, height, touch] of SIZES) {
  test.describe(`preview card ${width}x${height}${touch ? ' touch' : ''}`, () => {
    test.use({ viewport: { width, height }, hasTouch: touch });
    test(`LIVE-UI a reference shows its card, then opens the material (${width}x${height})`, async ({ page }) => {
      await signedInAs(page);
      const cite = { doc_id: 'd1', doc_title: 'Acme Bakery: delivery fees without losing customers', section: 'Pricing' };
      const marked = `${'The bakery kept its menu prices. '.repeat(12)}[S1]`;
      const done = { ...body, followups: [], text: 'x', marked, citations: [cite], evidence: [{ ...cite, passage: 'The bakery added a small delivery fee and kept its menu prices unchanged. '.repeat(3), relevance: 80 }] };
      await page.route('**/api/ask', (route) => route.fulfill({ json: done }));
      await page.route('**/api/db', (route) => {
        const sent = route.request().postDataJSON() || {};
        return sent.op === 'document' ? route.fulfill({ json: { doc: library().docs.find((d) => d.id === sent.id) } }) : route.fallback();
      });
      await page.goto('/');
      await page.locator('.yyc-doc').first().waitFor({ timeout: 15_000 });
      await page.locator('.yyc-nav-item:visible, .yyc-botnav-item:visible').filter({ hasText: 'Ask the Brain' }).first().click();
      await page.getByPlaceholder(/Ask anything/).fill('delivery fees?');
      await page.getByRole('button', { name: 'Ask', exact: true }).click();
      const number = page.getByRole('button', { name: /^Source 1:/ });
      await number.scrollIntoViewIfNeeded();
      const card = page.locator('.yyc-peek');
      const check = async () => {
        await expect(card).toBeVisible();
        await expect(card).toContainText('delivery fee');
        const seen = await card.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const nav = document.querySelector('.yyc-botnav');
          const floor = nav && nav.offsetHeight ? nav.getBoundingClientRect().top : window.innerHeight;
          const top = document.elementFromPoint(r.x + r.width / 2, r.y + 6);
          return { inside: r.left >= 0 && r.top >= 0 && r.right <= document.documentElement.clientWidth && r.bottom <= floor, onTop: el.contains(top) };
        });
        expect(seen).toEqual({ inside: true, onTop: true });
      };
      if (touch) await number.tap(); else await number.hover();
      await check();
      await expect(page.locator('.yyc-preview-head')).toHaveCount(0); // only the card so far
      expect((await new AxeBuilder({ page }).include('.yyc-peek').analyze()).violations).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(card).toHaveCount(0);
      if (touch) { await number.tap(); await check(); await card.getByRole('button', { name: 'Open document' }).tap(); }
      else await number.click();
      await expect(page.locator('.yyc-preview-head')).toContainText('Acme Bakery');
      await expect(card).toHaveCount(0);
    });
  });
}

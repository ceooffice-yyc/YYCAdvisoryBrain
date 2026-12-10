// "How this answer was made": live progress comes line by line, and the finished steps stay folded under the answer until clicked. The server is made up.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { signedInAs } from './helpers.js';

const steps = [
  { id: 'understand', ms: 800, info: { standalone: 'How did the bakery handle delivery fees?', keywords: ['delivery', 'fee'] } },
  { id: 'search', ms: 300, info: { library: 32, passages: 12, records: 6, materialCount: 8, materials: ['Bakery', 'Cafe'] } },
  { id: 'write', ms: 2400, info: { passages: 9, records: 4 } },
  { id: 'check', ms: 20, info: { sources: 2, unmatched: 0, covered: true } },
];
const body = { kind: 'answer', answerable: true, logId: 'log-1', text: 'The bakery added a small delivery fee.', citations: [], evidence: [], retrieved: [], steps };
const ndjson = [...steps.map((s) => ({ step: { ...s, state: 'done' } })), { done: { status: 200, body } }].map((l) => JSON.stringify(l)).join('\n') + '\n';

for (const size of [{ width: 1280, height: 800 }, { width: 375, height: 667 }]) {
  test(`STEPS-UI the answer's steps are folded, then show what each did and how long it took (${size.width}px)`, async ({ page }) => {
    await page.setViewportSize(size);
    const sent = [];
    await signedInAs(page);
    await page.route('**/api/ask', (route) => { sent.push(route.request().postDataJSON()); return route.fulfill({ status: 200, contentType: 'application/x-ndjson', body: ndjson }); });
    await page.goto('/');
    await page.locator('.yyc-doc').first().waitFor({ timeout: 15_000 });
    await page.locator('.yyc-nav-item:visible, .yyc-botnav-item:visible').filter({ hasText: 'Ask the Brain' }).first().click();
    await page.getByPlaceholder(/Ask anything/).fill('delivery fees?');
    await page.getByRole('button', { name: 'Ask', exact: true }).click();
    await expect(page.getByText('The bakery added a small delivery fee.')).toBeVisible({ timeout: 15_000 });
    expect(sent[0].stream).toBe(true);

    const summary = page.locator('.yyc-think summary');
    await expect(summary).toContainText('How this answer was made');
    await expect(page.getByText('Searched the library')).toBeHidden(); // folded away
    await summary.click();
    await expect(page.getByText('Searched the library')).toBeVisible();
    await expect(page.getByText('Searched 32 materials and picked 12 passages and 6 strategy records.')).toBeVisible();
    await expect(page.getByText('From: Bakery, Cafe and 6 more')).toBeVisible();
    await expect(page.getByText('2.4 s')).toBeVisible();
    await expect(page.getByText('No unmatched figures found.')).toBeVisible();
    const found = await new AxeBuilder({ page }).include('.yyc-think').analyze();
    expect(found.violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await summary.click();
    await expect(page.getByText('Searched the library')).toBeHidden();
  });
}

for (const scheme of ['light', 'dark']) {
  test(`STEPS-LIVE the line, the step bar and the draft lines follow what the server reports (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width: 375, height: 667 });
    await signedInAs(page);
    await page.addInitScript(() => { // an /api/ask that sends its lines only when the test says so
      const real = window.fetch.bind(window);
      window.fetch = (url, init) => {
        if (!String(url).includes('/api/ask')) return real(url, init);
        const body = new ReadableStream({ start(c) { window.say = (o) => c.enqueue(new TextEncoder().encode(JSON.stringify(o) + '\n')); window.hangUp = () => c.close(); } });
        return Promise.resolve(new Response(body, { headers: { 'content-type': 'application/x-ndjson' } }));
      };
    });
    await page.goto('/');
    await page.locator('.yyc-doc').first().waitFor({ timeout: 15_000 });
    await page.locator('.yyc-nav-item:visible, .yyc-botnav-item:visible').filter({ hasText: 'Ask the Brain' }).first().click();
    await page.getByPlaceholder(/Ask anything/).fill('delivery fees?');
    await page.getByRole('button', { name: 'Ask', exact: true }).click();
    await expect(page.getByText('Thinking…')).toBeVisible();
    await page.waitForFunction(() => !!window.say);
    await page.evaluate(() => window.say({ step: { id: 'search', state: 'start' } }));
    await expect(page.getByText('Searching the library…')).toBeVisible();
    await expect(page.locator('.yyc-think-bar i.is-done')).toHaveCount(1);
    await expect(page.locator('.yyc-think-draft')).toHaveCount(0);
    await page.evaluate((info) => { window.say({ step: { id: 'search', state: 'done', ms: 300, info } }); window.say({ step: { id: 'write', state: 'start' } }); }, steps[1].info);
    await expect(page.getByText('Writing from 12 passages in 8 materials…')).toBeVisible();
    await expect(page.locator('.yyc-think-draft b')).toHaveCount(3);
    await page.waitForTimeout(1500);
    expect((await new AxeBuilder({ page }).include('.yyc-typing').analyze()).violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.evaluate((done) => { window.say({ done: { status: 200, body: done } }); window.hangUp(); }, body);
    await expect(page.locator('.yyc-typing')).toHaveCount(0);
    await expect(page.locator('.yyc-think summary')).toBeVisible();
  });
}

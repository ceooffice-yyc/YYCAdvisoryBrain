// One typeface for the whole site, served by the site itself (/fonts), with the system fonts only as the fallback.
// The checks read what the browser REALLY drew (the platform font of the text), not just what the stylesheet says.
import { test, expect } from '@playwright/test';
import { seed } from './helpers.js';

async function platformFonts(page, selector) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
  const { root } = await cdp.send('DOM.getDocument');
  const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
  expect(nodeId, `${selector} is on the page`).toBeTruthy();
  const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
  return fonts;
}
async function open(page) {
  await seed(page);
  await page.goto('/');
  await page.locator('.yyc-doc').first().waitFor({ timeout: 20_000 });
}

test('FONT-01 the site draws its text in its own Inter file, in every weight it uses, and the file comes from the site', async ({ page }) => {
  const file = page.waitForResponse((r) => r.url().endsWith('/fonts/inter-5.3.2-latin.woff2'));
  await open(page);
  const res = await file;
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toMatch(/font\/woff2|application\/octet-stream|application\/font-woff2/);
  expect((await res.body()).length).toBeGreaterThan(40_000);
  await page.evaluate(() => document.fonts.ready);

  // a material's own text: the first element inside a card that holds words directly (the card itself holds none)
  await page.evaluate(() => { const w = document.createTreeWalker(document.querySelector('.yyc-doc'), NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) if (n.textContent.trim().length > 8) { n.parentElement.id = 'doc-text-probe'; break; } });
  for (const selector of ['.yyc-nav-item', '#doc-text-probe', 'h1']) {
    const fonts = await platformFonts(page, selector);
    const inter = fonts.find((f) => f.familyName === 'Inter');
    expect(inter, `${selector} is drawn in Inter (got ${fonts.map((f) => f.familyName).join(', ')})`).toBeTruthy();
    expect(inter.isCustomFont, `${selector}: it is the file from the site, not a copy installed on the computer`).toBe(true);
  }
  // the page before and after the stylesheet uses one list, starting with Inter
  const stacks = await page.evaluate(() => ({ body: getComputedStyle(document.body).fontFamily, root: getComputedStyle(document.documentElement).fontFamily }));
  expect(stacks.body.startsWith('Inter')).toBe(true);
  expect(stacks.body).toBe(stacks.root);
  expect(await page.evaluate(() => [...document.fonts].filter((f) => f.family.replace(/"/g, '') === 'Inter').every((f) => f.weight === '100 900'))).toBe(true); // a variable font: 650 and 750 are exact
});

test('FONT-02 if the font file cannot be downloaded the text still shows at once in the fallback, and nothing breaks', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.route('**/fonts/**', (route) => route.abort());
  await open(page);
  await expect(page.locator('.yyc-nav-item').first()).toBeVisible();
  await expect(page.getByText('Acme Bakery').first()).toBeVisible();
  const fonts = await platformFonts(page, '.yyc-nav-item');
  expect(fonts.length).toBeGreaterThan(0);
  expect(fonts.some((f) => f.familyName === 'Inter'), 'with the file blocked, Inter is not claimed').toBe(false);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280);
  expect(errors).toEqual([]);
});

test('FONT-03 Chinese text is not drawn with Inter (it has no Chinese letters): a Chinese font of the device is used', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { const p = document.createElement('p'); p.id = 'zh-probe'; p.textContent = '中文测试 Chinese'; document.body.appendChild(p); });
  const fonts = await platformFonts(page, '#zh-probe');
  const names = fonts.map((f) => f.familyName);
  expect(names.length).toBeGreaterThan(1); // Inter for the Latin letters, another font for the Chinese ones
  const chinese = fonts.filter((f) => f.familyName !== 'Inter');
  expect(chinese.length, `a font other than Inter drew the Chinese (${names.join(', ')})`).toBeGreaterThan(0);
});

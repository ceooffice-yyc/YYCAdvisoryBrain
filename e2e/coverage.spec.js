// Knowledge Base > "Lever coverage": the bars are blue. Medium blue by default; the chosen lever is dark blue and the others are pale; a lever with nothing stays a faint line.
import { test, expect } from '@playwright/test';
import { seed } from './helpers.js';

test('COV-01 the coverage bars are medium blue, the chosen lever goes dark and the rest pale, and clearing brings them back', async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'light', baseURL });
  const page = await ctx.newPage();
  await seed(page);
  await page.goto('/');
  await page.locator('.yyc-doc').first().waitFor({ timeout: 20_000 });
  const bars = page.locator('.yyc-stat.is-coverage [title*="click to filter"]');
  const colours = () => bars.evaluateAll((els) => els.map((e) => ({ title: e.getAttribute('title'), bg: getComputedStyle(e).backgroundColor })));
  const MEDIUM = 'rgb(38, 171, 226)', DARK = 'rgb(10, 79, 114)', PALE = 'rgba(38, 171, 226, 0.35)';

  const start = await colours();
  expect(start.length).toBeGreaterThan(5);
  const withData = start.filter((b) => !/: 0 —/.test(b.title));
  expect(withData.length).toBeGreaterThan(0);
  for (const b of withData) expect(b.bg, b.title).toBe(MEDIUM); // nothing chosen: all medium blue
  for (const b of start.filter((x) => /: 0 —/.test(x.title))) expect(b.bg, b.title).not.toBe(MEDIUM); // no records: not a blue bar

  const pick = withData[1].title; // choose one lever
  await bars.evaluateAll((els, t) => els.find((e) => e.getAttribute('title') === t).click(), pick);
  await page.waitForTimeout(450); // the colour eases in over 0.2s
  const chosen = await colours();
  for (const b of chosen.filter((x) => !/: 0 —/.test(x.title))) expect(b.bg, b.title).toBe(b.title === pick ? DARK : PALE);

  await bars.evaluateAll((els, t) => els.find((e) => e.getAttribute('title') === t).click(), pick); // click it again: the filter is cleared
  await page.waitForTimeout(450);
  for (const b of (await colours()).filter((x) => !/: 0 —/.test(x.title))) expect(b.bg, b.title).toBe(MEDIUM);
  // and the tile itself is blue, not green
  const accent = await page.locator('.yyc-stat.is-coverage').evaluate((el) => getComputedStyle(el, '::before').backgroundColor);
  expect(accent).toBe('rgb(24, 119, 181)');
  await ctx.close();
});

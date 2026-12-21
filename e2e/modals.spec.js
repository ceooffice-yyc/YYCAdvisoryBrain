// Pop-ups: the page behind one stays still (MOD-01 to MOD-04) and the large ones keep one height with their header and buttons in place (MOD-05 to MOD-09).
// Runs on the invented library in the browser's own storage; nothing reaches a server.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { seed, unlockAdmin, watch } from './helpers.js';

async function openKb(page) {
  await seed(page);
  await page.goto('/');
  await page.locator('.yyc-doc').first().waitFor({ timeout: 15_000 });
}
/* makes the page taller than the window, so it has a scroll bar to lose, and scrolls it a little */
const tallPage = (page, y = 300) => page.evaluate((to) => { const s = document.createElement('div'); s.id = 'test-spacer'; s.style.cssText = 'height:4000px;width:1px'; document.body.appendChild(s); window.scrollTo(0, to); return window.scrollY; }, y);
const openPreview = async (page) => { await page.locator('.yyc-doc').first().click(); await expect(page.locator('.yyc-modal-sheet')).toBeVisible(); await page.waitForTimeout(450); }; // it scales in; measure after that
const box = (loc) => loc.evaluate((e) => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; });

test.describe('pop-ups on a desktop screen', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('MOD-01/02/03 the page behind a pop-up does not scroll, does not shift sideways, and is where it was after closing', async ({ page }) => {
    const problems = watch(page);
    await openKb(page);
    expect(await tallPage(page, 300)).toBe(300);
    const before = await box(page.locator('.yyc-section-title').first());
    await openPreview(page);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe('hidden');
    expect(await box(page.locator('.yyc-section-title').first())).toEqual(before); // the lost scroll bar did not move the page sideways
    await page.mouse.move(40, 400); await page.mouse.wheel(0, 900); // over the dark backdrop
    expect(await page.evaluate(() => window.scrollY)).toBe(300);
    // scrolling the pop-up itself to its end does not carry on to the page
    await page.locator('.yyc-preview-body').hover();
    await page.mouse.wheel(0, 5000); await page.mouse.wheel(0, 5000);
    expect(await page.evaluate(() => window.scrollY)).toBe(300);
    await page.keyboard.press('Escape');
    await expect(page.locator('.yyc-modal-sheet')).toHaveCount(0);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).not.toBe('hidden');
    expect(await page.evaluate(() => window.scrollY)).toBe(300);
    expect(problems).toEqual([]);
  });

  test('MOD-04 with pop-ups on top of each other, the page unlocks only when the last one is gone', async ({ page }) => {
    await openKb(page);
    const locked = () => page.evaluate(() => document.documentElement.classList.contains('yyc-scroll-locked'));
    await page.evaluate(() => { for (const id of ['a', 'b']) { const d = document.createElement('div'); d.className = 'yyc-modal-backdrop'; d.id = 'fake-' + id; document.body.appendChild(d); } });
    await expect.poll(locked).toBe(true);
    await page.evaluate(() => document.getElementById('fake-a').remove());
    await page.waitForTimeout(100);
    expect(await locked()).toBe(true); // one is still open
    await page.evaluate(() => document.getElementById('fake-b').remove());
    await expect.poll(locked).toBe(false);
  });

  test('MOD-05/06 the material window keeps one height and place when the tab changes, and its header stays while the content scrolls', async ({ page }) => {
    await openKb(page);
    await openPreview(page);
    const modal = page.locator('.yyc-modal-sheet');
    const first = await box(modal);
    const sizes = [first];
    for (const name of ['Lever records', 'Summary']) {
      await page.locator('.yyc-seg-btn').filter({ hasText: name }).click();
      await page.waitForTimeout(250);
      sizes.push(await box(modal));
    }
    for (const s of sizes) expect(s).toEqual(first); // same height, same top: it does not jump
    expect(first.h).toBeGreaterThan(500);
    // the header is not part of what scrolls
    const head = page.locator('.yyc-preview-head');
    const headBefore = await box(head);
    await page.locator('.yyc-preview-body').evaluate((e) => { e.scrollTop = e.scrollHeight; });
    expect(await box(head)).toEqual(headBefore);
    expect(await page.locator('.yyc-preview-close').isVisible()).toBe(true);
  });

  test('MOD-05 the "opening the document" window is the same size as the document window, so nothing jumps when it arrives', async ({ page }) => {
    await openKb(page);
    // hold the document back so the placeholder stays on screen
    await page.route('**/*PreviewModal*', async (route) => { await new Promise((r) => setTimeout(r, 1500)); return route.continue(); });
    await page.locator('.yyc-doc').first().click();
    const loading = page.locator('.yyc-modal-fixed').first();
    await expect(loading).toBeVisible();
    await page.waitForTimeout(450);
    const a = await box(loading);
    await expect(page.locator('.yyc-preview-head')).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(450);
    expect(await box(page.locator('.yyc-modal-sheet'))).toEqual(a);
  });

  test('MOD-05/06 the lever categories window keeps one height across its tabs, with its Save button always in sight', async ({ page }) => {
    await openKb(page);
    await unlockAdmin(page);
    await page.locator('.yyc-nav-item:visible').filter({ hasText: 'Lever Explorer' }).first().click();
    await page.getByRole('button', { name: 'Manage lever categories' }).click();
    const modal = page.locator('.yyc-edit-record-modal');
    await expect(modal).toBeVisible();
    await page.waitForTimeout(450);
    const a = await box(modal);
    await page.getByRole('button', { name: 'Create new' }).click();
    await page.waitForTimeout(250);
    expect(await box(modal)).toEqual(a);
    await page.getByRole('button', { name: 'Edit existing' }).click();
    await page.waitForTimeout(250);
    expect(await box(modal)).toEqual(a);
    // scroll the content to its end: a Save button of the visible tab is inside the window
    await page.locator('.yyc-modal-scroll').evaluate((e) => { e.scrollTop = e.scrollHeight; });
    const save = page.locator('.yyc-mgr-foot .yyc-btn-primary').first();
    await expect(save).toBeInViewport();
    const m = await box(modal), s = await box(save);
    expect(s.y).toBeGreaterThanOrEqual(m.y); expect(s.y + s.h).toBeLessThanOrEqual(m.y + m.h);
  });

  test('MOD-07 a small pop-up stays as tall as its text', async ({ page }) => {
    await openKb(page);
    await page.getByRole('button', { name: 'Unlock admin' }).first().click();
    const small = page.locator('.yyc-modal').first();
    await expect(small).toBeVisible();
    await expect(small).not.toHaveClass(/yyc-modal-fixed/);
    expect((await box(small)).h).toBeLessThan(400);
  });

  for (const scheme of ['light', 'dark']) {
    test(`MOD-09 the material window passes the accessibility scan (${scheme}) and still closes with Escape`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: scheme });
      const page = await ctx.newPage();
      await openKb(page);
      await openPreview(page);
      const res = await new AxeBuilder({ page }).include('.yyc-modal-sheet').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      expect(res.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(page.locator('.yyc-modal-sheet')).toHaveCount(0);
      await ctx.close();
    });
  }
});

test.describe('pop-ups on a phone', () => {
  for (const [w, h] of [[320, 640], [375, 667], [768, 1024]]) {
    test(`MOD-08 the material window fits a ${w} px screen without sideways scrolling and keeps one height`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await openKb(page);
      await openPreview(page);
      const modal = page.locator('.yyc-modal-sheet');
      const a = await box(modal);
      expect(a.x).toBeGreaterThanOrEqual(0); expect(a.x + a.w).toBeLessThanOrEqual(w); expect(a.y + a.h).toBeLessThanOrEqual(h);
      await page.locator('.yyc-seg-btn').filter({ hasText: 'Lever records' }).click();
      await page.waitForTimeout(250);
      expect(await box(modal)).toEqual(a);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    });
  }
});

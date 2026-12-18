// Light / dark / Auto: the quick toggle (sidebar), the Appearance choice (profile pop-up), the saved choice, and the circle animation.
import { test, expect } from '@playwright/test';
import { seed, signedInAs } from './helpers.js';

async function open(page, { scheme = 'light', reduced = true, width = 1280, height = 800 } = {}) {
  await page.setViewportSize({ width, height });
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await seed(page);
  await signedInAs(page, { admin: false, email: 'mei.ling@yyc-example.test', name: 'Mei Ling Tan' });
  await page.goto('/');
  await page.locator('.yyc-doc').first().waitFor({ timeout: 15_000 });
}
const html = (page) => page.locator('html');
const paper = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const stored = (page) => page.evaluate(() => localStorage.getItem('yyc-theme'));
const toggle = (page) => page.locator('.yyc-sidebar .yyc-theme-btn');

test('THEME-01 with nothing chosen the app follows the device, and the toggle offers the other theme', async ({ page }) => {
  await open(page, { scheme: 'dark' });
  await expect(html(page)).not.toHaveAttribute('data-theme', /.+/);
  await expect(toggle(page)).toContainText('Light theme');
  await expect(toggle(page)).toContainText('Auto');
  await expect(toggle(page)).toHaveAccessibleName('Light theme Auto');
  await expect(toggle(page)).toHaveAttribute('title', /Switch to light theme/);
  expect(await paper(page)).not.toBe('rgb(234, 245, 252)');
});

test('THEME-02 the toggle switches to a manual choice that is saved and kept after a reload, before the page is drawn', async ({ page }) => {
  await open(page, { scheme: 'dark' });
  await toggle(page).click();
  await expect(html(page)).toHaveAttribute('data-theme', 'light');
  expect(await stored(page)).toBe('light');
  await expect(toggle(page)).toContainText('Dark theme');
  await expect(toggle(page)).toContainText('Manual');
  await expect.poll(() => paper(page)).toBe('rgb(234, 245, 252)');
  await page.reload();
  await page.locator('.yyc-doc').first().waitFor({ timeout: 15_000 });
  await expect(html(page)).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('meta#yyc-theme-color')).toHaveAttribute('content', '#EAF5FC');
  // and back again
  await toggle(page).click();
  await expect(html(page)).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('meta#yyc-theme-color')).toHaveAttribute('content', '#0D1720');
});

test('THEME-03 the saved choice is applied by the first script, before the app has loaded', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('yyc-theme', 'dark'));
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { window.__themeAtLoad = document.documentElement.getAttribute('data-theme'); }));
  await page.goto('/');
  expect(await page.evaluate(() => window.__themeAtLoad)).toBe('dark');
});

test('THEME-04 a switch plays a circle of the new theme from the button, and the page is normal again afterwards', async ({ page }) => {
  await open(page, { scheme: 'light', reduced: false });
  await page.evaluate(() => { window.__seen = []; new MutationObserver(() => window.__seen.push(document.documentElement.className)).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] }); });
  await toggle(page).click();
  await expect(html(page)).toHaveClass(/yyc-vt/); // the circle is growing
  await expect(html(page)).toHaveAttribute('data-theme', 'dark');
  await expect(html(page)).not.toHaveClass(/yyc-vt/, { timeout: 4000 }); // finished: nothing left behind
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  expect(await stored(page)).toBe('dark');
});

test('THEME-05 with reduced motion the switch is instant: no animation at all', async ({ page }) => {
  await open(page, { scheme: 'light', reduced: true });
  await page.evaluate(() => { window.__vt = false; new MutationObserver(() => { if (document.documentElement.classList.contains('yyc-vt') || document.documentElement.classList.contains('yyc-theme-fade')) window.__vt = true; }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] }); });
  await toggle(page).click();
  await expect(html(page)).toHaveAttribute('data-theme', 'dark');
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__vt)).toBe(false);
});

test('THEME-06 the profile pop-up has Auto / Light / Dark: a manual choice stays until Auto is picked again', async ({ page }) => {
  await open(page, { scheme: 'dark' });
  await page.locator('.yyc-profile-btn:visible').first().click();
  const dlg = page.getByRole('dialog', { name: 'Your profile' });
  const group = dlg.getByRole('radiogroup', { name: 'Appearance' });
  await expect(group.getByRole('radio', { name: 'Auto' })).toHaveAttribute('aria-checked', 'true');
  await group.getByRole('radio', { name: 'Light' }).click();
  await expect(html(page)).toHaveAttribute('data-theme', 'light');
  await expect(group.getByRole('radio', { name: 'Light' })).toHaveAttribute('aria-checked', 'true');
  expect(await stored(page)).toBe('light');
  // arrow keys move the choice
  await group.getByRole('radio', { name: 'Light' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(html(page)).toHaveAttribute('data-theme', 'dark');
  await expect(group.getByRole('radio', { name: 'Dark' })).toBeFocused();
  await group.getByRole('radio', { name: 'Auto' }).click();
  await expect(html(page)).not.toHaveAttribute('data-theme', /.+/);
  expect(await stored(page)).toBeNull();
  await expect(page.locator('meta#yyc-theme-color')).toHaveCount(0);
});

test('THEME-07 on Auto the app follows the device while it is open; a manual choice does not', async ({ page }) => {
  await open(page, { scheme: 'light' });
  const before = await paper(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(toggle(page)).toContainText('Light theme');
  await expect.poll(() => paper(page)).not.toBe(before);
  await toggle(page).click(); // now manual: light
  await expect(html(page)).toHaveAttribute('data-theme', 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(html(page)).toHaveAttribute('data-theme', 'light');
});

test('THEME-08 on a phone the toggle is a round 44 px icon in the top bar, with a name for screen readers', async ({ page }) => {
  await open(page, { width: 375, height: 667 });
  const btn = page.locator('.yyc-topbar .yyc-theme-btn');
  await expect(btn).toBeVisible();
  const box = await btn.boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(44); expect(box.height).toBeGreaterThanOrEqual(44);
  await expect(btn).toHaveAccessibleName(/Switch to (dark|light) theme/);
  await btn.click();
  await expect(html(page)).toHaveAttribute('data-theme', 'dark');
});

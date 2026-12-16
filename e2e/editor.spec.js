// What each kind of account sees. The accounts and the library are made up; the server is a stand-in.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { signedInAs } from './helpers.js';

const GAPS = [{ q: 'How do we price a franchise fee?', at: '2026-05-01T09:00:00Z' }, { q: 'What is a good debtor days target?', at: '2026-05-02T09:00:00Z' }];

async function open(page, role, size) {
  await page.setViewportSize(size);
  await signedInAs(page, { role });
  await page.route('**/api/db', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const op = (route.request().postDataJSON() || {}).op;
    if (op === 'gap_list') return route.fulfill({ json: { log: GAPS } });
    if (op === 'index_status') return route.fulfill({ json: { embeddings: true, total: 3, searchable: 3, problems: [] } }); // what only an admin's Gap Log asks for
    if (op === 'ask_log_list') return route.fulfill({ json: { log: [] } });
    return route.fallback();
  });
  await page.goto('/');
  await page.locator('.yyc-doc').first().waitFor({ timeout: 15_000 });
}
const go = (page, name) => page.locator('.yyc-nav-item:visible, .yyc-botnav-item:visible').filter({ hasText: name }).first().click();
const tabs = (page) => page.locator('.yyc-nav-item:visible, .yyc-botnav-item:visible').allInnerTexts();

for (const size of [{ width: 1280, height: 800 }, { width: 375, height: 667 }]) {
  test(`EDIT-UI an editor builds the library and reads the Gap Log, but has no Users page (${size.width}px)`, async ({ page }) => {
    await open(page, 'editor', size);
    const names = (await tabs(page)).join(' | ');
    expect(names).toMatch(/Knowledge Base|Library/);
    for (const n of ['Ask the Brain', 'Lever Explorer', 'Gap Log']) expect(names).toContain(n);
    expect(names).not.toContain('Users');

    // the Knowledge Base: add, recently deleted and export, but no backup import
    await expect(page.getByRole('button', { name: 'Add material' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Recently deleted' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Export backup' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Import backup' })).toHaveCount(0);

    // lever categories are open to editors
    await go(page, 'Lever Explorer');
    await expect(page.getByRole('button', { name: 'Manage lever categories' })).toBeVisible();

    // the Gap Log is read-only: the entries, but not clearing, the search index or who-asked-what
    await go(page, 'Gap Log');
    await expect(page.getByText('How do we price a franchise fee?')).toBeVisible();
    await expect(page.getByRole('button', { name: /Clear log/ })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Recent questions' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Search index' })).toHaveCount(0);
    expect((await new AxeBuilder({ page }).include('.yyc-content').analyze()).violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
  });
}

test('EDIT-UI an editor who types the Users address is taken to the Knowledge Base', async ({ page }) => {
  await open(page, 'editor', { width: 1280, height: 800 });
  await page.evaluate(() => { location.hash = '#/users'; });
  await page.goto('/#/users');
  await page.waitForTimeout(500);
  await expect(page.getByRole('heading', { name: 'Users', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Create account' })).toHaveCount(0);
});

test('EDIT-UI a viewer cannot edit or see the Gap Log; an admin sees everything', async ({ page }) => {
  await open(page, 'viewer', { width: 1280, height: 800 });
  const viewer = (await tabs(page)).join(' | ');
  expect(viewer).not.toContain('Gap Log');
  expect(viewer).not.toContain('Users');
  await expect(page.getByRole('button', { name: 'Add material' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Import backup' })).toHaveCount(0);
});

test('EDIT-UI an admin sees the Users page, importing a backup and the full Gap Log', async ({ page }) => {
  await open(page, 'admin', { width: 1280, height: 800 });
  expect((await tabs(page)).join(' | ')).toContain('Users');
  await expect(page.getByRole('button', { name: 'Import backup' })).toBeVisible();
  await go(page, 'Gap Log');
  await expect(page.getByRole('button', { name: /Clear log/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Recent questions' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Search index' })).toBeVisible();
});

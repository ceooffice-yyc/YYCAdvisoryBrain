// The Ask log (admins, under the Gap Log) shows how the search did for each question. The server is a stand-in.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { signedInAs } from './helpers.js';

const LOG = [
  { id: 'l1', created_at: '2026-12-16T02:00:00Z', user_email: 'sarah.tan@yyc-example.test', question: 'How did Acme price its franchise fee?', answerable: true, mode: 'hybrid', ms: 7900, unsupported: [], feedback: null,
    search: { mode: 'hybrid', passages_found: 15, passages_used: 10, records_found: 6, records_used: 6, passage_scores: '0.0318, 0.0301', score_gap: 0.0017, tagged_materials: 1, nothing_found: false },
    timings: { analysis: 900, retrieve: 2831, answer: 4100, total: 7900 } },
  { id: 'l2', created_at: '2026-12-15T02:00:00Z', user_email: 'daniel.lim@yyc-example.test', question: 'What is a good debtor days target?', answerable: false, mode: 'hybrid', ms: 1200, unsupported: [], feedback: null,
    search: { mode: 'hybrid', nothing_found: true }, timings: { analysis: 300, retrieve: 700, answer: 0, total: 1200 } },
  { id: 'l3', created_at: '2026-11-01T02:00:00Z', user_email: 'old.row@yyc-example.test', question: 'An older question', answerable: false, mode: 'keyword', ms: 5000, unsupported: [], feedback: null, search: null, timings: null }, // saved before the numbers were
];

for (const size of [{ width: 1280, height: 800 }, { width: 375, height: 667 }]) {
  test(`LOG-09 ${size.width}px: each question shows how the search did; an older one shows no search line; nothing overflows`, async ({ page }) => {
    await page.setViewportSize(size);
    await signedInAs(page);
    await page.route('**/api/db', async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      const op = (route.request().postDataJSON() || {}).op;
      if (op === 'gap_list') return route.fulfill({ json: { log: [] } });
      if (op === 'index_status') return route.fulfill({ json: { embeddings: true, total: 3, searchable: 3, problems: [] } });
      if (op === 'ask_log_list') return route.fulfill({ json: { log: LOG } });
      return route.fallback();
    });
    await page.goto('/');
    await page.locator('.yyc-doc').first().waitFor({ timeout: 15_000 });
    await page.locator('.yyc-nav-item:visible, .yyc-botnav-item:visible').filter({ hasText: 'Gap Log' }).first().click();
    await expect(page.getByText('How did Acme price its franchise fee?')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('15 passages (10 used) · 6 records · top score 0.0318 · gap 0.0017 · tagged materials 1 · search 2.8s · answer 4.1s')).toBeVisible();
    await expect(page.getByText('nothing found · search 0.7s')).toBeVisible();
    const old = page.locator('div', { has: page.getByText('An older question') }).last();
    await expect(old).not.toContainText('passages');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const theme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: theme });
      const scan = await new AxeBuilder({ page }).analyze();
      expect(scan.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target + ' ' + (n.any[0] && n.any[0].message)).join(' / ')}`), theme).toEqual([]);
    }
  });
}

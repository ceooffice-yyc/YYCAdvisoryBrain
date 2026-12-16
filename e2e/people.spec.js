// Users > People: one row per person, the role is a dropdown, the status is a label of the same height, and the rare or risky actions sit behind a "⋯" menu.
// The accounts are made up; the server is a stand-in.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { signedInAs } from './helpers.js';

const PEOPLE = [
  { id: 'u1', email: 'a.long.email.address@yyc-example.test', role: 'admin', accepted: true, lastSignInAt: '2026-12-16T01:00:00Z' },
  { id: 'u2', email: 'owner@yyc-example.test', role: 'admin', roleLocked: true, accepted: true, lastSignInAt: '2026-12-15T09:00:00Z' },
  { id: 'u3', email: 'sarah.tan@yyc-example.test', role: 'editor', accepted: true, lastSignInAt: '2026-12-16T00:05:00Z' },
  { id: 'u4', email: 'daniel.lim@yyc-example.test', role: 'viewer', accepted: true, mustChange: true },
  { id: 'u5', email: 'aisha.rahman@yyc-example.test', role: 'viewer', accepted: false },
  { id: 'u6', email: 'kevin.wong@yyc-example.test', role: 'viewer', accepted: true, disabled: true, lastSignInAt: '2026-12-02T03:30:00Z' },
];

async function open(page, size, { emailInvites = false } = {}) {
  await page.setViewportSize(size);
  await signedInAs(page);
  const sent = [];
  await page.route('**/api/db', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const body = route.request().postDataJSON() || {};
    if (body.op === 'users_list') return route.fulfill({ json: { users: PEOPLE, emailInvites } });
    if (body.op === 'requests_list') return route.fulfill({ json: { requests: [], schemaMissing: false } });
    if (body.op === 'account_events') return route.fulfill({ json: { events: [], retentionDays: 365 } });
    if (['user_set_role', 'user_set_disabled', 'user_temp_password', 'user_send_reset'].includes(body.op)) { sent.push(body); return route.fulfill({ json: body.op === 'user_temp_password' ? { email: 'x', password: 'abcd-efgh-jkmn-pqrs' } : {} }); }
    return route.fallback();
  });
  await page.goto('/');
  await page.locator('.yyc-doc').first().waitFor({ timeout: 15_000 });
  await page.locator('.yyc-botnav-item:visible, .yyc-nav-item:visible').filter({ hasText: 'Users' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Users' })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.yyc-ppl-row:not(.yyc-ppl-head)')).toHaveCount(PEOPLE.length);
  return sent;
}
const row = (page, email) => page.locator('.yyc-ppl-row').filter({ hasText: email });
const more = (page, email) => page.getByRole('button', { name: `Actions for ${email}` });

for (const size of [{ width: 1280, height: 800 }, { width: 375, height: 667 }]) {
  test(`PEO-01 ${size.width}px: the role and the status line up, and the rare actions are behind a menu`, async ({ page }) => {
    await open(page, size);
    // the role is shown once, and the status says what is going on in a few words
    await expect(row(page, 'daniel.lim').getByText('Password not changed')).toBeVisible();
    await expect(row(page, 'aisha.rahman').getByText('Invite not opened')).toBeVisible();
    await expect(row(page, 'kevin.wong').getByText('Disabled', { exact: true })).toBeVisible();
    await expect(row(page, 'sarah.tan').getByText('Active', { exact: true })).toBeVisible();
    await expect(row(page, 'sarah.tan').getByLabel('Role for sarah.tan@yyc-example.test')).toHaveValue('editor');
    // yourself and the admin set in the server settings cannot be changed here
    await expect(row(page, 'a.long.email').getByLabel(/^Role for/)).toHaveCount(0);
    await expect(row(page, 'a.long.email').getByText('(you)')).toBeVisible();
    await expect(more(page, 'a.long.email.address@yyc-example.test')).toHaveCount(0);
    await expect(row(page, 'owner@').getByLabel(/^Role for/)).toHaveCount(0);
    await expect(row(page, 'owner@').getByText('Admin', { exact: true })).toBeVisible();
    // no button of its own for the risky actions
    await expect(page.getByRole('button', { name: /^(Temporary password|Disable|Enable)$/ })).toHaveCount(0);
    // the role control and the status label are the same height, in every row
    for (const email of ['sarah.tan', 'daniel.lim', 'kevin.wong']) {
      const r = row(page, email);
      const a = await r.locator('.yyc-ppl-role').boundingBox();
      const b = await r.locator('.yyc-ppl-badge').boundingBox();
      expect(Math.abs(a.height - b.height), email).toBeLessThanOrEqual(1);
      expect(Math.abs((a.y + a.height / 2) - (b.y + b.height / 2)), email).toBeLessThanOrEqual(1.5); // and on one line
    }
    // one row is one block: the menu button stays inside the row, and the page does not scroll sideways
    const rb = await row(page, 'sarah.tan').boundingBox();
    const mb = await more(page, 'sarah.tan@yyc-example.test').boundingBox();
    expect(mb.x + mb.width).toBeLessThanOrEqual(rb.x + rb.width + 0.5);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
  });

  test(`PEO-02 ${size.width}px: the menu works with the mouse and the keyboard, and the last row's menu is not cut off`, async ({ page }) => {
    const sent = await open(page, size);
    const btn = more(page, 'daniel.lim@yyc-example.test');
    await btn.click();
    const menu = page.getByRole('menu', { name: 'Actions for daniel.lim@yyc-example.test' });
    await expect(menu.getByRole('menuitem')).toHaveText([/Set temporary password/, /Disable account/]); // no email invites: no reset item
    await expect(menu.getByRole('menuitem').first()).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(menu.getByRole('menuitem').nth(1)).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
    await expect(btn).toBeFocused();
    await btn.click();
    await page.getByRole('heading', { level: 1, name: 'Users' }).click(); // a click elsewhere closes it
    await expect(menu).toHaveCount(0);

    // the last row: the menu opens upwards and stays on the screen
    await more(page, 'kevin.wong@yyc-example.test').click();
    const last = page.getByRole('menu', { name: 'Actions for kevin.wong@yyc-example.test' });
    await expect(last.getByRole('menuitem', { name: /Enable account/ })).toBeVisible();
    const box = await last.boundingBox();
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(size.width);
    await page.keyboard.press('Escape');

    // a temporary password still asks first, then shows the one-time password
    await btn.click();
    await menu.getByRole('menuitem', { name: /Set temporary password/ }).click();
    await expect(page.getByText('Set a temporary password for daniel.lim@yyc-example.test?')).toBeVisible();
    await page.getByRole('button', { name: 'Set temporary password', exact: true }).click();
    await expect(page.getByText('abcd-efgh-jkmn-pqrs')).toBeVisible();
    expect(sent.map((s) => [s.op, s.id])).toEqual([['user_temp_password', 'u4']]);
  });
}

test('PEO-03 disabling and enabling ask first and send the right change; a role change asks too', async ({ page }) => {
  const sent = await open(page, { width: 1280, height: 800 });
  await more(page, 'sarah.tan@yyc-example.test').click();
  await page.getByRole('menuitem', { name: /Disable account/ }).click();
  await expect(page.getByText('Disable sarah.tan@yyc-example.test?')).toBeVisible();
  await page.keyboard.press('Escape'); // backing out changes nothing
  await expect.poll(() => sent.length).toBe(0);

  await more(page, 'sarah.tan@yyc-example.test').click();
  await page.getByRole('menuitem', { name: /Disable account/ }).click();
  await page.getByRole('button', { name: 'Disable', exact: true }).click();
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toMatchObject({ op: 'user_set_disabled', id: 'u3', disabled: true });

  await more(page, 'kevin.wong@yyc-example.test').click();
  await page.getByRole('menuitem', { name: /Enable account/ }).click();
  await page.getByRole('button', { name: 'Enable', exact: true }).click();
  await expect.poll(() => sent.length).toBe(2);
  expect(sent[1]).toMatchObject({ op: 'user_set_disabled', id: 'u6', disabled: false });

  await row(page, 'daniel.lim').getByLabel('Role for daniel.lim@yyc-example.test').selectOption('editor');
  await expect(page.getByText('Make daniel.lim@yyc-example.test an editor?')).toBeVisible();
  await page.getByRole('button', { name: 'Make editor' }).click();
  await expect.poll(() => sent.length).toBe(3);
  expect(sent[2]).toMatchObject({ op: 'user_set_role', id: 'u4', role: 'editor' });
});

test('PEO-04 with email invites on, the menu also offers a reset email', async ({ page }) => {
  await open(page, { width: 1280, height: 800 }, { emailInvites: true });
  await more(page, 'daniel.lim@yyc-example.test').click();
  await expect(page.getByRole('menuitem')).toHaveText([/Send reset email/, /Set temporary password/, /Disable account/]);
});

for (const size of [{ width: 1280, height: 800 }, { width: 375, height: 667 }]) {
  test(`PEO-05 ${size.width}px: nothing fails the accessibility scan in either theme, with a menu open`, async ({ page }) => {
    await open(page, size);
    await more(page, 'daniel.lim@yyc-example.test').click();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const theme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: theme });
      const scan = await new AxeBuilder({ page }).include('#users-panel').analyze();
      expect(scan.violations.map((v) => `${v.id}: ${v.nodes.length}`), theme).toEqual([]);
    }
  });
}

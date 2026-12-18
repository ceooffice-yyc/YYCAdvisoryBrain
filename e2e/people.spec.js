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

const REQUESTS = [
  { id: 'q1', email: 'new.person@yyc-example.test', name: 'New Person', status: 'pending', requested_at: '2026-12-14T02:00:00Z', note: 'Joining the audit team next week.' },
  { id: 'q2', email: 'second.one.with.a.rather.long.address@yyc-example.test', name: 'Second Person', status: 'pending', requested_at: '2026-12-15T02:00:00Z', hasPassword: true },
];

async function open(page, size, { emailInvites = false, requests = [], extra = [] } = {}) {
  await page.setViewportSize(size);
  await page.clock.setFixedTime(new Date('2026-12-16T12:00:00Z')); // "2 hours ago" must not depend on today's date
  await signedInAs(page);
  const sent = [];
  const people = [...PEOPLE, ...extra].map((p) => ({ ...p })); // the stand-in server remembers a role change
  sent.hold = false; // set to true to keep the next role change waiting; sent.release() then lets it finish
  await page.route('**/api/db', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const body = route.request().postDataJSON() || {};
    if (body.op === 'users_list') return route.fulfill({ json: { users: people, emailInvites } });
    if (body.op === 'requests_list') return route.fulfill({ json: { requests, schemaMissing: false } });
    if (body.op === 'account_events') return route.fulfill({ json: { events: [], retentionDays: 365 } });
    if (body.op === 'user_set_name') {
      sent.push(body);
      if (sent.nameFail) return route.fulfill({ status: 400, json: { error: 'That account was not found.' } });
      const p = people.find((x) => x.id === body.id);
      p.name = String(body.name).trim().replace(/\s+/g, ' ');
      return route.fulfill({ json: { email: p.email, name: p.name } });
    }
    if (body.op === 'user_set_role') {
      sent.push(body);
      if (sent.hold) await new Promise((resolve) => { sent.release = resolve; });
      people.find((p) => p.id === body.id).role = body.role;
      return route.fulfill({ json: {} });
    }
    if (['user_set_role', 'user_set_disabled', 'user_temp_password', 'user_send_reset', 'request_decide', 'requests_reject_all'].includes(body.op)) { sent.push(body); return route.fulfill({ json: body.op === 'user_temp_password' ? { email: 'x', password: 'abcd-efgh-jkmn-pqrs' } : {} }); }
    return route.fallback();
  });
  await page.goto('/');
  await page.locator('.yyc-doc').first().waitFor({ timeout: 15_000 });
  await page.locator('.yyc-botnav-item:visible, .yyc-nav-item:visible').filter({ hasText: 'Users' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Users' })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.yyc-ppl-row:not(.yyc-ppl-head)')).toHaveCount(PEOPLE.length + extra.length);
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
    // the role control and the status label sit on one line, in every row. A status text that is too long for its fixed cell wraps INSIDE it and the tag grows
    // taller (it depends on the font of the machine), so the heights are only the same where the two cells stretch together: in the narrow card.
    for (const email of ['sarah.tan', 'daniel.lim', 'kevin.wong']) {
      const r = row(page, email);
      const a = await r.locator('.yyc-ppl-role').boundingBox();
      const b = await r.locator('.yyc-ppl-badge').boundingBox();
      expect(Math.abs((a.y + a.height / 2) - (b.y + b.height / 2)), email).toBeLessThanOrEqual(1.5);
      expect(a.height, email).toBeGreaterThanOrEqual(32);
      expect(b.height, email).toBeGreaterThanOrEqual(32);
      if (size.width < 760) expect(Math.abs(a.height - b.height), email).toBeLessThanOrEqual(1);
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
    await expect(menu.getByRole('menuitem')).toHaveText([/Add name/, /Set temporary password/, /Disable account/]); // no email invites: no reset item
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
  await expect(page.getByRole('menuitem')).toHaveText([/Add name/, /Send reset email/, /Set temporary password/, /Disable account/]);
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

const goRequests = (page) => page.getByRole('tab', { name: /^Requests/ }).click();
const reqRow = (page, email) => page.locator('.yyc-req-row').filter({ hasText: email });

for (const size of [{ width: 1280, height: 800 }, { width: 375, height: 667 }]) {
  test(`PEO-06 ${size.width}px: a request has its role, Approve and Reject in one tidy row, and Approve sends the chosen role`, async ({ page }) => {
    const sent = await open(page, size, { requests: REQUESTS });
    await goRequests(page);
    await expect(page.locator('.yyc-req-row')).toHaveCount(2);
    const r = reqRow(page, 'new.person@');
    await expect(r.getByText('Joining the audit team next week.')).toBeVisible();
    await expect(page.getByRole('button', { name: /^More ways to approve/ })).toHaveCount(0); // one way in: no menu
    // the role, Approve and Reject are the same height (a touch target on a phone), and the page does not scroll sideways
    const heights = await Promise.all([r.locator('.yyc-ppl-role'), r.getByRole('button', { name: 'Approve New Person' }), r.getByRole('button', { name: 'Reject New Person' })].map(async (l) => (await l.boundingBox()).height));
    if (size.width > 900) expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(1);
    else for (const h of heights.slice(1)) expect(h).toBeGreaterThanOrEqual(40);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    const a = await r.getByRole('button', { name: 'Approve New Person' }).boundingBox();
    const b = await r.getByRole('button', { name: 'Reject New Person' }).boundingBox();
    expect(a.x + a.width).toBeLessThanOrEqual(size.width);
    expect(b.x + b.width).toBeLessThanOrEqual(size.width);

    await r.getByLabel('Role for new.person@yyc-example.test').selectOption('editor');
    await r.getByRole('button', { name: 'Approve New Person' }).click();
    await expect(page.getByText('Approve New Person?')).toBeVisible();
    await page.getByRole('button', { name: 'Approve and create account', exact: true }).click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toMatchObject({ op: 'request_decide', id: 'q1', decision: 'approve', role: 'editor', mode: 'password' });
  });

  test(`PEO-07 ${size.width}px: with email invites the usual way is Approve and invite, and the other way is in a menu; Reject asks first`, async ({ page }) => {
    const sent = await open(page, size, { emailInvites: true, requests: REQUESTS });
    await goRequests(page);
    const r = reqRow(page, 'new.person@');
    await r.getByRole('button', { name: 'Approve and invite New Person' }).click();
    await page.getByRole('button', { name: 'Approve and invite', exact: true }).click();
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toMatchObject({ op: 'request_decide', id: 'q1', decision: 'approve', role: 'viewer', mode: 'email' });

    await r.getByRole('button', { name: 'More ways to approve New Person' }).click();
    await expect(page.getByRole('menuitem')).toHaveText([/Approve with a temporary password/]);
    await page.getByRole('menuitem').click();
    await page.getByRole('button', { name: 'Approve and create account', exact: true }).click();
    await expect.poll(() => sent.length).toBe(2);
    expect(sent[1]).toMatchObject({ id: 'q1', decision: 'approve', mode: 'password' });

    await reqRow(page, 'second.one').getByRole('button', { name: 'Reject Second Person' }).click();
    await expect(page.getByText('Reject Second Person?')).toBeVisible();
    await page.getByRole('button', { name: 'Reject', exact: true }).click();
    await expect.poll(() => sent.length).toBe(3);
    expect(sent[2]).toMatchObject({ id: 'q2', decision: 'reject' });
    await page.getByRole('button', { name: 'Reject all' }).click();
    await page.getByRole('button', { name: 'Reject all', exact: true }).last().click();
    await expect.poll(() => sent.length).toBe(4);
    expect(sent[3].op).toBe('requests_reject_all');
  });

  test(`PEO-08 ${size.width}px: the Requests tab passes the accessibility scan in both themes, with the menu open`, async ({ page }) => {
    await open(page, size, { emailInvites: true, requests: REQUESTS });
    await goRequests(page);
    await page.getByRole('button', { name: 'More ways to approve New Person' }).click();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const theme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: theme });
      const scan = await new AxeBuilder({ page }).include('#users-panel').analyze();
      expect(scan.violations.map((v) => `${v.id}: ${v.nodes.length}`), theme).toEqual([]);
    }
  });
}

test('PEO-09 while a role change is being saved, that person\'s dropdown is locked and shows the new role, then it unlocks', async ({ page }) => {
  const sent = await open(page, { width: 1280, height: 800 });
  sent.hold = true;
  const pick = row(page, 'daniel.lim').getByLabel('Role for daniel.lim@yyc-example.test');
  await expect(pick).toBeEnabled();
  await pick.selectOption('editor');
  await page.getByRole('button', { name: 'Make editor' }).click();
  await expect.poll(() => sent.length).toBe(1); // the server has the request and has not answered
  await expect(pick).toBeDisabled();
  await expect(pick).toHaveValue('editor'); // it shows what is being saved, not the old role
  await expect(row(page, 'sarah.tan').getByLabel('Role for sarah.tan@yyc-example.test')).toBeEnabled(); // only that person is locked
  sent.release();
  await expect(pick).toBeEnabled();
  await expect(pick).toHaveValue('editor');
  await expect(page.getByText('Role changed')).toBeVisible();
});

test('PEO-10 if the change fails, the dropdown unlocks and goes back to the role they had', async ({ page }) => {
  const sent = await open(page, { width: 1280, height: 800 });
  await page.route('**/api/db', async (route) => {
    if (route.request().method() === 'POST' && (route.request().postDataJSON() || {}).op === 'user_set_role') return route.fulfill({ status: 500, json: { error: 'The database is busy.' } });
    return route.fallback();
  });
  const pick = row(page, 'daniel.lim').getByLabel('Role for daniel.lim@yyc-example.test');
  await pick.selectOption('editor');
  await page.getByRole('button', { name: 'Make editor' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'The database is busy.' })).toBeVisible();
  await expect(pick).toBeEnabled();
  await expect(pick).toHaveValue('viewer');
  expect(sent.length).toBe(0);
});

const STRESS = [
  { id: 'u7', email: 'a.very.long.email.address.for.the.finance.team.lead.who.joined.last.week@yyc-advisors-holdings-sdn-bhd.example.com', role: 'editor', accepted: true, lastSignInAt: '2026-12-11T01:00:00Z' },
  { id: 'u8', email: 'new.hire@yyc-example.test', role: 'viewer', accepted: true, mustChange: true },
];

test('PEO-11 the tiles count the people, and the tiles, chips and search narrow the list down', async ({ page }) => {
  await open(page, { width: 1280, height: 800 });
  const tile = (name) => page.locator('.yyc-ppl-tile').filter({ hasText: name });
  await expect(tile('People').locator('b')).toHaveText('6');
  await expect(tile('Admins').locator('b')).toHaveText('2');
  await expect(tile('Editors').locator('b')).toHaveText('1');
  await expect(tile('Need attention').locator('b')).toHaveText('2'); // the unopened invite and the unchanged temporary password; a disabled account is not "needing attention"
  const rows = page.locator('.yyc-ppl-row:not(.yyc-ppl-head)');
  await expect(page.getByText('Showing 6 of 6')).toBeVisible();

  await tile('Need attention').click();
  await expect(tile('Need attention')).toHaveAttribute('aria-pressed', 'true');
  await expect(rows).toHaveCount(2);
  await expect(page.getByText('Showing 2 of 6')).toBeVisible();
  await tile('Need attention').click(); // clicking it again lets go of the filter
  await expect(rows).toHaveCount(6);

  await page.getByRole('group', { name: 'Show' }).getByRole('button', { name: /^Viewers/ }).click();
  await expect(rows).toHaveCount(3);
  await page.getByRole('group', { name: 'Show' }).getByRole('button', { name: /^All/ }).click();

  const search = page.getByRole('searchbox', { name: 'Search people' });
  await search.fill('  SARAH ');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('sarah.tan@yyc-example.test');
  await search.fill('nobody-called-this');
  await expect(rows).toHaveCount(0);
  await expect(page.getByText('Nobody matches.')).toBeVisible();
  await page.getByRole('button', { name: 'Show everyone' }).click();
  await expect(rows).toHaveCount(6);
  await expect(search).toHaveValue('');
});

test('PEO-12 the Role, Status and Last active cells are fixed: every tag is the same size and the columns line up, even with a very long email', async ({ page }) => {
  await open(page, { width: 1280, height: 800 }, { extra: STRESS });
  const boxes = async (sel) => (await page.locator(sel).evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x), w: Math.round(r.width) }; })));
  const roles = await boxes('.yyc-ppl-row:not(.yyc-ppl-head) .yyc-ppl-role');
  const states = await boxes('.yyc-ppl-row:not(.yyc-ppl-head) .yyc-ppl-badge');
  const seen = await boxes('.yyc-ppl-row:not(.yyc-ppl-head) .yyc-ppl-seen');
  expect(new Set(roles.map((b) => b.w))).toEqual(new Set([136]));
  expect(new Set(states.map((b) => b.w))).toEqual(new Set([200]));
  expect(new Set(roles.map((b) => b.x)).size, 'the Role column').toBe(1);
  expect(new Set(states.map((b) => b.x)).size, 'the Status column').toBe(1);
  expect(new Set(seen.map((b) => b.x)).size, 'the Last active column').toBe(1);
  // the long email wraps inside its own cell: it makes that row taller, and pushes nothing sideways
  const long = row(page, 'a.very.long.email');
  const normal = row(page, 'sarah.tan');
  expect((await long.boundingBox()).height).toBeGreaterThan((await normal.boundingBox()).height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280);
  const email = await long.locator('.yyc-ppl-who > div').boundingBox();
  const roleBox = await long.locator('.yyc-ppl-role').boundingBox();
  expect(email.x + email.width).toBeLessThanOrEqual(roleBox.x);
});

test('PEO-13 375px: each person is a card, Role and Status are two equal halves of the same height, and Last active reads in words', async ({ page }) => {
  await open(page, { width: 375, height: 667 }, { extra: STRESS });
  for (const email of ['sarah.tan', 'daniel.lim', 'new.hire', 'kevin.wong']) {
    const r = row(page, email);
    const role = await r.locator('.yyc-ppl-role').boundingBox();
    const state = await r.locator('.yyc-ppl-badge').boundingBox();
    expect(Math.abs(role.width - state.width), email + ' width').toBeLessThanOrEqual(1);
    expect(Math.abs(role.height - state.height), email + ' height').toBeLessThanOrEqual(1);
    expect(Math.abs(role.y - state.y), email + ' top').toBeLessThanOrEqual(1);
  }
  await expect(row(page, 'sarah.tan').getByText('Last active')).toHaveCount(0); // the words come from the style, not the text: the cell itself still says when
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  expect(await page.locator('.yyc-ppl-head').evaluate((e) => getComputedStyle(e).display)).toBe('none'); // no table header in card form
});

test('PEO-14 "last active" is short words with the exact time as a tooltip; someone who never signed in says Never', async ({ page }) => {
  await open(page, { width: 1280, height: 800 });
  const seen = (email) => row(page, email).locator('.yyc-ppl-seen');
  await expect(seen('a.long.email')).toHaveText('11 hours ago'); // 01:00 against a clock fixed at 12:00
  await expect(seen('owner@')).toHaveText('Yesterday');
  await expect(seen('kevin.wong')).toHaveText('2 weeks ago');
  await expect(seen('daniel.lim')).toHaveText('Never');
  await expect(seen('kevin.wong')).toHaveAttribute('title', /2\/12\/2026|12\/2\/2026|Dec/);
  await expect(seen('daniel.lim')).toHaveAttribute('title', 'Has not signed in yet');
});

test('PEO-15 1280px: when a status text is too long for its cell it wraps inside the tag, which grows taller but not wider, and stays centred beside the role', async ({ page }) => {
  await open(page, { width: 1280, height: 800 });
  await page.addStyleTag({ content: '.yyc-ppl-badge { font-size: 22px !important; }' }); // forces the wrap whatever font the machine has
  const r = row(page, 'daniel.lim');
  const a = await r.locator('.yyc-ppl-role').boundingBox();
  const b = await r.locator('.yyc-ppl-badge').boundingBox();
  expect(Math.round(b.width), 'the tag does not get wider').toBe(200);
  expect(b.height, 'the tag grows taller').toBeGreaterThan(a.height + 10);
  expect(Math.abs((a.y + a.height / 2) - (b.y + b.height / 2)), 'still centred beside the role').toBeLessThanOrEqual(1.5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280);
});

const emails = (page) => page.locator('.yyc-ppl-row:not(.yyc-ppl-head) .yyc-ppl-who').evaluateAll((els) => els.map((e) => (e.textContent.match(/\S+@\S+/) || [''])[0].replace(/^[A-Z]+/, ''))); // the avatar's initials come first in the text, then the email

test('PEO-16 1280px: clicking a heading sorts the people, clicking it again reverses, and the heading says which way', async ({ page }) => {
  await open(page, { width: 1280, height: 800 });
  const head = (name) => page.locator('.yyc-ppl-head').getByRole('button', { name: new RegExp(`^${name}`) });
  const order = async () => (await emails(page)).map((e) => e.split('@')[0]);
  await expect(page.getByLabel('Sort', { exact: true })).toBeHidden(); // the drop-down is for a narrow room only
  await head('Person').click();
  expect(await order()).toEqual(['a.long.email.address', 'aisha.rahman', 'daniel.lim', 'kevin.wong', 'owner', 'sarah.tan']);
  await expect(head('Person')).toHaveAccessibleName('Person, sorted ascending');
  await head('Person').click();
  expect((await order())[0]).toBe('sarah.tan');
  await expect(head('Person')).toHaveAccessibleName('Person, sorted descending');
  await head('Role').click(); // admins first
  expect(await order()).toEqual(['a.long.email.address', 'owner', 'sarah.tan', 'aisha.rahman', 'daniel.lim', 'kevin.wong']);
  await expect(head('Person')).toHaveAccessibleName('Person'); // only one heading is sorted at a time
  await head('Status').click(); // needs attention first: the unchanged password, the unopened invite, then disabled, then active
  expect((await order()).slice(0, 4)).toEqual(['daniel.lim', 'aisha.rahman', 'kevin.wong', 'a.long.email.address']);
  await head('Last active').click(); // most recent first; "never" is the oldest
  expect(await order()).toEqual(['a.long.email.address', 'sarah.tan', 'owner', 'kevin.wong', 'aisha.rahman', 'daniel.lim']);
  // sorting and filtering work together
  await page.getByRole('group', { name: 'Show' }).getByRole('button', { name: /^Viewers/ }).click();
  expect(await order()).toEqual(['kevin.wong', 'aisha.rahman', 'daniel.lim']);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280);
});

test('PEO-17 375px: the headings are hidden and a Sort drop-down does the same job', async ({ page }) => {
  await open(page, { width: 375, height: 667 });
  const order = async () => (await emails(page)).map((e) => e.split('@')[0]);
  await expect(page.locator('.yyc-ppl-head')).toBeHidden();
  const sort = page.getByLabel('Sort', { exact: true });
  await expect(sort).toBeVisible();
  await sort.selectOption({ label: 'Person Z to A' });
  expect((await order())[0]).toBe('sarah.tan');
  await sort.selectOption({ label: 'Status: needs attention first' });
  expect((await order()).slice(0, 2)).toEqual(['daniel.lim', 'aisha.rahman']);
  await sort.selectOption({ label: 'Default order' });
  expect((await order())[0]).toBe('a.long.email.address');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

// After a change the row must show it at once. The reads that follow (people, activity) happen in the background, and the requests list is not read at all.
async function holdReads(page) {
  const seen = [];
  const gate = { open: () => {} };
  const closed = new Promise((resolve) => { gate.open = resolve; });
  let watching = false;
  await page.route('**/api/db', async (route) => {
    if (route.request().method() !== 'POST' || !watching) return route.fallback();
    const op = (route.request().postDataJSON() || {}).op;
    seen.push(op);
    if (op === 'users_list' || op === 'account_events') await closed; // the background read is still on its way
    return route.fallback();
  });
  return { seen, start: () => { watching = true; }, release: gate.open };
}

test('PEO-18 a role change shows on the row and unlocks the dropdown without waiting for the lists to be read again', async ({ page }) => {
  const sent = await open(page, { width: 1280, height: 800 });
  const reads = await holdReads(page);
  reads.start();
  const pick = row(page, 'sarah.tan').getByLabel('Role for sarah.tan@yyc-example.test');
  await pick.selectOption('viewer');
  await page.getByRole('button', { name: 'Make viewer' }).click();
  await expect(page.getByText('Role changed')).toBeVisible({ timeout: 4000 });
  await expect(pick).toBeEnabled();
  await expect(pick).toHaveValue('viewer');
  expect(sent.filter((b) => b.op === 'user_set_role')).toHaveLength(1);
  await expect.poll(() => reads.seen.includes('users_list')).toBe(true); // it does read the people again, but in the background
  expect(reads.seen).not.toContain('requests_list'); // nothing about requests changed
  reads.release();
});

test('PEO-19 disabling and enabling show on the row at once, and the tiles follow', async ({ page }) => {
  await open(page, { width: 1280, height: 800 });
  const reads = await holdReads(page);
  reads.start();
  await more(page, 'sarah.tan@yyc-example.test').click();
  await page.getByRole('menuitem', { name: /Disable account/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Disable', exact: true }).click();
  await expect(page.getByText('Account disabled')).toBeVisible({ timeout: 4000 });
  await expect(row(page, 'sarah.tan').getByText('Disabled', { exact: true })).toBeVisible();
  await more(page, 'kevin.wong@yyc-example.test').click();
  await page.getByRole('menuitem', { name: /Enable account/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Enable', exact: true }).click();
  await expect(page.getByText('Account enabled')).toBeVisible({ timeout: 4000 });
  await expect(row(page, 'kevin.wong').getByText('Active', { exact: true })).toBeVisible();
  expect(reads.seen).not.toContain('requests_list');
  reads.release();
});

test('PEO-20 if a role change fails, the lists are read in full again and the row goes back', async ({ page }) => {
  await open(page, { width: 1280, height: 800 });
  await page.route('**/api/db', async (route) => {
    if (route.request().method() === 'POST' && (route.request().postDataJSON() || {}).op === 'user_set_role') return route.fulfill({ status: 500, json: { error: 'The database is busy.' } });
    return route.fallback();
  });
  const reads = await holdReads(page);
  reads.start();
  reads.release();
  const pick = row(page, 'sarah.tan').getByLabel('Role for sarah.tan@yyc-example.test');
  await pick.selectOption('viewer');
  await page.getByRole('button', { name: 'Make viewer' }).click();
  await expect(page.getByText('The database is busy.')).toBeVisible();
  await expect(pick).toHaveValue('editor');
  await expect(pick).toBeEnabled();
  await expect.poll(() => reads.seen.includes('requests_list')).toBe(true); // a failure re-reads everything, so the screen is certain to be right
});

// An admin gives or changes a person's full name: it shows on the row (with the email under it), is found by search, and the menu then says "Edit name".
test('PEO-21 an admin can add a name for someone: the row shows it, the email stays under it, and search finds it', async ({ page }) => {
  const sent = await open(page, { width: 1280, height: 800 });
  const email = 'sarah.tan@yyc-example.test';
  await expect(row(page, 'sarah.tan').locator('.yyc-ppl-email')).toHaveCount(0); // no name yet: the email is the label
  await more(page, email).click();
  await page.getByRole('menuitem', { name: 'Add name' }).click();
  const dlg = page.getByRole('dialog', { name: `Name for ${email}` });
  await expect(dlg).toBeVisible();
  await dlg.getByLabel('Full name').fill('  Sarah   Tan Wei Ling ');
  await dlg.getByRole('button', { name: 'Save name' }).click();
  await expect(page.getByText('Name saved')).toBeVisible();
  await expect(dlg).toHaveCount(0);
  expect(sent.filter((b) => b.op === 'user_set_name')).toHaveLength(1);
  expect(sent.find((b) => b.op === 'user_set_name').id).toBe('u3');
  const r = row(page, 'sarah.tan');
  await expect(r.getByText('Sarah Tan Wei Ling', { exact: true })).toBeVisible();
  await expect(r.locator('.yyc-ppl-email')).toHaveText(email);
  await expect(r.getByLabel(`Role for ${email}`)).toHaveValue('editor'); // nothing else changed
  await page.getByRole('searchbox', { name: 'Search people' }).fill('wei ling');
  await expect(page.locator('.yyc-ppl-row:not(.yyc-ppl-head)')).toHaveCount(1);
  await expect(row(page, 'sarah.tan')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search people' }).fill('');
  await more(page, email).click();
  await expect(page.getByRole('menuitem', { name: 'Edit name' })).toBeVisible(); // it has a name now
});

test('PEO-22 an empty name is refused before anything is sent, and a server refusal keeps the dialog open', async ({ page }) => {
  const sent = await open(page, { width: 1280, height: 800 });
  const email = 'daniel.lim@yyc-example.test';
  await more(page, email).click();
  await page.getByRole('menuitem', { name: 'Add name' }).click();
  const dlg = page.getByRole('dialog', { name: `Name for ${email}` });
  await dlg.getByRole('button', { name: 'Save name' }).click();
  await expect(dlg.getByRole('alert')).toHaveText('Enter a name.');
  expect(sent.filter((b) => b.op === 'user_set_name')).toHaveLength(0);
  sent.nameFail = true;
  await dlg.getByLabel('Full name').fill('Daniel Lim');
  await dlg.getByRole('button', { name: 'Save name' }).click();
  await expect(dlg.getByRole('alert')).toHaveText('That account was not found.');
  await expect(dlg).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dlg).toHaveCount(0);
  await expect(row(page, 'daniel.lim').locator('.yyc-ppl-email')).toHaveCount(0); // nothing was applied
});

// Full names: your own (profile pop-up, sidebar) and, for admins, anyone's (Users > People > "Edit name"). The server is a stand-in.
import { test, expect } from '@playwright/test';
import { signedInAs, seed } from './helpers.js';

async function openProfile(page, who) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await seed(page);
  await signedInAs(page, { admin: false, ...who });
  const sent = [];
  await page.route('**/api/db', async (route) => {
    const body = route.request().method() === 'POST' ? (route.request().postDataJSON() || {}) : {};
    if (body.op !== 'profile_set_name') return route.fallback();
    sent.push(body);
    if (sent.fail) return route.fulfill({ status: 400, json: { error: 'Use 120 characters or fewer for the name.' } });
    return route.fulfill({ json: { email: who.email, name: String(body.name).trim().replace(/\s+/g, ' ') } });
  });
  await page.goto('/');
  await page.locator('.yyc-doc').first().waitFor({ timeout: 15_000 });
  await page.locator('.yyc-profile-btn:visible').first().click(); // its name is the person's name, not "Your profile"
  const dlg = page.getByRole('dialog', { name: 'Your profile' });
  await expect(dlg).toBeVisible();
  return { sent, dlg };
}

test('NAME-E1 the profile shows the full name with the email under it, and the sidebar shows the name', async ({ page }) => {
  const { dlg } = await openProfile(page, { email: 'mei.ling@yyc-example.test', name: 'Tan Mei Ling' });
  await expect(dlg.getByText('Tan Mei Ling', { exact: true })).toBeVisible();
  await expect(dlg.getByText('mei.ling@yyc-example.test · Viewer')).toBeVisible();
  await expect(dlg.getByRole('button', { name: 'Edit name' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.yyc-profile-btn').first()).toContainText('Tan Mei Ling');
});

test('NAME-E2 with no name yet the profile shows the email and offers "Add your name"', async ({ page }) => {
  const { dlg } = await openProfile(page, { email: 'bare@yyc-example.test', name: '' });
  await expect(dlg.getByText('bare@yyc-example.test', { exact: true })).toBeVisible();
  await expect(dlg.getByRole('button', { name: 'Add your name' })).toBeVisible();
});

test('NAME-E3 anyone can change their own name: it is tidied, saved, and shown at once in the profile and the sidebar', async ({ page }) => {
  const { sent, dlg } = await openProfile(page, { email: 'mei.ling@yyc-example.test', name: 'Tan Mei Ling' });
  await dlg.getByRole('button', { name: 'Edit name' }).click();
  const input = dlg.getByLabel('Your full name');
  await expect(input).toHaveValue('Tan Mei Ling'); // starts from the current name
  await input.fill('   Mei   Ling  Tan ');
  await dlg.getByRole('button', { name: 'Save name' }).click();
  await expect(dlg.getByText('Your name was saved.')).toBeVisible();
  await expect(dlg.getByText('Mei Ling Tan', { exact: true })).toBeVisible();
  expect(sent).toHaveLength(1);
  expect(sent[0].name).toBe('Mei Ling Tan'); // the form tidies the spaces before it sends
  await page.keyboard.press('Escape');
  await expect(page.locator('.yyc-profile-btn').first()).toContainText('Mei Ling Tan');
});

test('NAME-E4 an empty name is refused before anything is sent, and a refusal from the server stays on screen', async ({ page }) => {
  const { sent, dlg } = await openProfile(page, { email: 'mei.ling@yyc-example.test', name: 'Tan Mei Ling' });
  await dlg.getByRole('button', { name: 'Edit name' }).click();
  await dlg.getByLabel('Your full name').fill('   ');
  await dlg.getByRole('button', { name: 'Save name' }).click();
  await expect(dlg.getByRole('alert')).toHaveText('Enter a name.');
  expect(sent).toHaveLength(0);
  sent.fail = true;
  await dlg.getByLabel('Your full name').fill('A valid name');
  await dlg.getByRole('button', { name: 'Save name' }).click();
  await expect(dlg.getByRole('alert')).toContainText('120 characters or fewer');
  await expect(dlg.getByLabel('Your full name')).toHaveValue('A valid name'); // still editable, nothing lost
  await dlg.getByRole('button', { name: 'Cancel' }).click();
  await expect(dlg.getByText('Tan Mei Ling', { exact: true })).toBeVisible(); // the old name is still the name
});

test('NAME-E5 Log out is a light red button with dark red text', async ({ page }) => {
  const { dlg } = await openProfile(page, { email: 'mei.ling@yyc-example.test', name: 'Tan Mei Ling' });
  const out = dlg.getByRole('button', { name: 'Log out' });
  expect(await out.evaluate((b) => getComputedStyle(b).backgroundColor)).toBe('rgb(253, 236, 236)');
  expect(await out.evaluate((b) => getComputedStyle(b).color)).toBe('rgb(179, 38, 30)');
});

/* The avatar: two initials in Inter 600 on a calm colour from the email; the person icon when nothing says who it is. */
test('NAME-A1 the avatar shows two initials in the sidebar and the profile, in a medium weight, and is hidden from screen readers', async ({ page }) => {
  const { dlg } = await openProfile(page, { email: 'mei.ling@yyc-example.test', name: 'Mei Ling Tan' });
  const av = dlg.locator('.yyc-av');
  await expect(av).toHaveText('MT');
  await expect(av).toHaveAttribute('aria-hidden', 'true');
  expect(await av.evaluate((e) => getComputedStyle(e).fontWeight)).toBe('600');
  expect(await av.evaluate((e) => e.offsetWidth)).toBe(44); // the layout size: the pop-up is still scaling in, so its on-screen size is not 44 yet
  await page.keyboard.press('Escape');
  const side = page.locator('.yyc-profile-btn:visible .yyc-av').first();
  await expect(side).toHaveText('MT');
  expect(await side.evaluate((e) => e.offsetWidth)).toBe(30);
});

test('NAME-A2 a Chinese name shows the given name (the last two characters)', async ({ page }) => {
  const { dlg } = await openProfile(page, { email: 'mei.ling@yyc-example.test', name: '陈美玲' });
  await expect(dlg.locator('.yyc-av')).toHaveText('美玲');
});

test('NAME-A3 with no name and a one-part email the avatar is the person icon, not a lone letter', async ({ page }) => {
  const { dlg } = await openProfile(page, { email: 'owner@yyc-example.test' });
  const av = dlg.locator('.yyc-av');
  await expect(av).toHaveText('');
  await expect(av.locator('svg')).toBeVisible();
});

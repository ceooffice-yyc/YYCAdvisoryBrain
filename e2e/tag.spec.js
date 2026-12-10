// The @ tag stays for follow-up questions, is shown above the input, and can be removed. The server is made up: nothing reaches a real service.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { signedInAs } from './helpers.js';

const reply = { kind: 'answer', answerable: true, logId: 'log-1', text: 'An answer.', citations: [], evidence: [], retrieved: [] };

async function openAsk(page, answer = reply) {
  const bodies = [];
  await signedInAs(page);
  await page.route('**/api/ask', (route) => { bodies.push(route.request().postDataJSON()); return route.fulfill({ json: answer }); });
  await page.goto('/');
  await page.locator('.yyc-doc').first().waitFor({ timeout: 15_000 });
  await page.locator('.yyc-nav-item:visible, .yyc-botnav-item:visible').filter({ hasText: 'Ask the Brain' }).first().click();
  await expect(page.getByPlaceholder(/Ask anything/)).toBeVisible({ timeout: 15_000 });
  return bodies;
}
const send = async (page, bodies, q) => {
  const before = bodies.length;
  await page.getByPlaceholder(/Ask anything/).fill(q);
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  await expect.poll(() => bodies.length).toBe(before + 1);
  await expect(page.locator('.yyc-typing')).toHaveCount(0);
  return bodies.at(-1);
};
const tagAndSend = async (page, bodies, typed, rest) => {
  const box = page.getByPlaceholder(/Ask anything/);
  await box.fill(`volume of @${typed}`);
  await box.press('Enter'); // picks the suggestion
  const before = bodies.length;
  await box.press('End');
  await box.pressSequentially(rest);
  await box.press('Enter');
  await expect.poll(() => bodies.length).toBe(before + 1);
  await expect(page.locator('.yyc-typing')).toHaveCount(0);
  return bodies.at(-1);
};

for (const size of [{ width: 1280, height: 800 }, { width: 375, height: 667 }]) {
  test(`TAG-01 the tag carries to follow-ups, is replaced or dropped, and can be removed (${size.width}px)`, async ({ page }) => {
    await page.setViewportSize(size);
    const bodies = await openAsk(page);
    const label = page.locator('.yyc-carried-row');
    expect((await tagAndSend(page, bodies, 'Acme', 'please')).taggedIds).toEqual(['d1']);
    await expect(label).toContainText('Asking about:');
    await expect(label).toContainText('Acme Bakery');
    expect((await send(page, bodies, 'what about the price?')).taggedIds).toEqual(['d1']);
    expect((await send(page, bodies, 'and the cost?')).taggedIds).toEqual(['d1']);
    expect((await tagAndSend(page, bodies, 'Northwind', 'please')).taggedIds).toEqual(['d2']); // a new tag replaces it
    expect((await send(page, bodies, 'what did Acme Bakery do?')).taggedIds).toEqual([]); // naming another material drops it
    await tagAndSend(page, bodies, 'Northwind', 'please');
    const axe = await new AxeBuilder({ page }).include('.yyc-chat-input-wrap').analyze();
    expect(axe.violations.map((v) => v.id)).toEqual([]);
    await page.getByRole('button', { name: /Stop asking about Northwind/ }).click();
    await expect(label).toHaveCount(0);
    expect((await send(page, bodies, 'what about the price?')).taggedIds).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

for (const size of [{ width: 1280, height: 800 }, { width: 375, height: 667 }]) {
  test(`TAG-02 online research remembers the company until it is removed (${size.width}px)`, async ({ page }) => {
    await page.setViewportSize(size);
    const company = 'Zentora Foods Sdn Bhd';
    const bodies = await openAsk(page, { ...reply, web: { status: 'ok', company: { asked: company, matched: company, confidence: 'high' }, issue: 'cash flow', snapshot: '', solutions: 'Ideas.', sources: [], queries: [], notes: [] } });
    const label = page.locator('.yyc-carried-row');
    await page.getByRole('switch', { name: 'Search online' }).click({ force: true });
    expect((await send(page, bodies, `${company} has a cash flow problem`)).lastCompany).toBeUndefined();
    await expect(label).toContainText('Online research on:');
    await expect(label).toContainText(company);
    expect((await send(page, bodies, 'any government grants?')).lastCompany).toBe(company);
    await page.getByRole('switch', { name: 'Search online' }).click({ force: true }); // switched off: nothing is carried or shown
    await expect(label).toHaveCount(0);
    expect((await send(page, bodies, 'and the pricing?')).lastCompany).toBeUndefined();
    await page.getByRole('switch', { name: 'Search online' }).click({ force: true });
    const axe = await new AxeBuilder({ page }).include('.yyc-chat-input-wrap').analyze();
    expect(axe.violations.map((v) => v.id)).toEqual([]);
    await page.getByRole('button', { name: `Stop asking about ${company}` }).click();
    await expect(label).toHaveCount(0);
    expect((await send(page, bodies, 'what about inventory?')).lastCompany).toBeUndefined();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

for (const size of [{ width: 1280, height: 800 }, { width: 375, height: 667 }]) {
  test(`CAUSE-01 tick the causes, add one, and search our materials for them (${size.width}px)`, async ({ page }) => {
    await page.setViewportSize(size);
    const company = 'Zentora Foods Sdn Bhd';
    const web = { status: 'ok', company: { asked: company, matched: company, confidence: 'high' }, issue: 'cash flow', snapshot: '', solutions: '', queries: [], notes: [],
      causes: [{ text: 'Customers pay late', kind: 'reported', sources: [1] }, { text: 'Too much stock', kind: 'typical', sources: [] }],
      sources: [{ n: 1, title: 'News', domain: 'news.example', url: 'https://news.example/a' }] };
    const bodies = await openAsk(page, { ...reply, web });
    await page.getByRole('switch', { name: 'Search online' }).click({ force: true });
    await send(page, bodies, `${company} has a cash flow problem`);
    const go = page.getByRole('button', { name: 'Find solutions in our library' });
    await expect(go).toBeDisabled(); // nothing is ticked for the advisor
    await page.getByRole('checkbox', { name: /Customers pay late/ }).check();
    await page.getByRole('textbox', { name: 'Add a cause the client told you' }).fill('Lost a big contract');
    await page.getByRole('textbox', { name: 'Add a cause the client told you' }).press('Enter');
    await expect(page.getByRole('checkbox', { name: /Lost a big contract/ })).toBeChecked();
    const axe = await new AxeBuilder({ page }).include('.yyc-causes').analyze();
    expect(axe.violations.map((v) => v.id)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const before = bodies.length;
    await go.click();
    await expect.poll(() => bodies.length).toBe(before + 1);
    expect(bodies.at(-1).causes).toEqual([{ text: 'Customers pay late', from: 'web' }, { text: 'Lost a big contract', from: 'you' }]);
    expect(bodies.at(-1).issue).toBe('cash flow');
    expect(bodies.at(-1).web).toBeUndefined(); // nothing is searched online
    await expect(page.getByText('Find library solutions for: Customers pay late; Lost a big contract')).toBeVisible();
  });
}

for (const size of [{ width: 1280, height: 800 }, { width: 375, height: 667 }]) {
  test(`TAG-03 a material recognised by name is shown, carried to the follow-up and removable (${size.width}px)`, async ({ page }) => {
    await page.setViewportSize(size);
    const bodies = await openAsk(page, { ...reply, named: [{ id: 'd1', title: 'Acme Bakery' }] }); // what the server answers when the question names it
    const label = page.locator('.yyc-carried-row');
    expect((await send(page, bodies, 'what did acme bakery do?')).taggedIds).toEqual([]);
    await expect(label).toContainText('Asking about:');
    await expect(label).toContainText('Acme Bakery');
    expect((await send(page, bodies, 'and the price?')).taggedIds).toEqual(['d1']);
    await page.getByRole('button', { name: /Stop asking about Acme Bakery/ }).click();
    await expect(label).toHaveCount(0);
  });
}

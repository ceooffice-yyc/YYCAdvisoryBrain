// The AI model of Ask the Brain (MDL-01 to MDL-22, the screen part): an admin-only chip beside Clear chat, a panel to choose the main and fallback model, a test, a confirmation,
// and the model named in "How this answer was made". The server is made up (answers come from page.route), so no AI service is reached and no setting is really changed.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { seed, signedInAs, watch } from './helpers.js';

const MODELS = (ready = [true, true, true]) => [
  { id: 'gpt-oss-120b', label: 'GPT-OSS 120B', via: 'Groq', ready: ready[0] },
  { id: 'qwen3.8-27b', label: 'Qwen 3.8 27B', via: 'Groq', ready: ready[1] },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', via: 'Google', ready: ready[2] },
];

/* answers the three admin operations; records what was asked. */
async function fakeModels(page, { ready, testResult = { ok: true, ms: 640 }, setError = null } = {}) {
  const state = { choice: { primary: 'gpt-oss-120b', fallback: null }, calls: [] };
  await page.route('**/api/db', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const body = route.request().postDataJSON() || {};
    if (!String(body.op).startsWith('ai_model_')) return route.fallback();
    state.calls.push(body);
    if (body.op === 'ai_model_get') return route.fulfill({ json: { choice: state.choice, source: 'default', models: MODELS(ready) } });
    if (body.op === 'ai_model_test') return route.fulfill({ json: typeof testResult === 'function' ? testResult(body.id) : testResult });
    if (setError) return route.fulfill({ status: 400, json: { error: setError } });
    state.choice = { primary: body.primary, fallback: body.fallback || null };
    return route.fulfill({ json: { choice: state.choice, source: 'saved', models: MODELS(ready) } });
  });
  return state;
}
async function openAsk(page) {
  await page.goto('/');
  await page.locator('.yyc-doc').first().waitFor({ timeout: 15_000 });
  await page.locator('.yyc-nav-item:visible, .yyc-botnav-item:visible').filter({ hasText: 'Ask the Brain' }).first().click();
  await expect(page.getByPlaceholder(/Ask anything/)).toBeVisible({ timeout: 15_000 });
}
const chip = (page) => page.locator('.yyc-mp-chip');

test.describe('desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('MDL-01 an admin sees the model chip beside Clear chat; an editor or a viewer never does, and their screen never asks for it', async ({ browser }) => {
    test.setTimeout(90_000); // three browser sessions: slow on a busy machine
    for (const role of ['viewer', 'editor']) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await ctx.newPage();
      await seed(page);
      await signedInAs(page, { admin: false, role });
      const state = await fakeModels(page);
      await openAsk(page);
      await expect(chip(page)).toHaveCount(0);
      expect(state.calls).toEqual([]);
      await ctx.close();
    }
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    await seed(page);
    await signedInAs(page);
    await fakeModels(page);
    await openAsk(page);
    await expect(chip(page)).toBeVisible();
    await expect(chip(page)).toContainText('GPT-OSS 120B');
    await ctx.close();
  });

  test('MDL-02/03/07 choose a model, test it, confirm for everyone, and the chip shows the new model (no note in the chat)', async ({ page }) => {
    const problems = watch(page);
    await seed(page);
    await signedInAs(page);
    const state = await fakeModels(page);
    await openAsk(page);
    await chip(page).click();
    const panel = page.getByRole('dialog', { name: 'AI model for Ask the Brain' });
    await expect(panel).toBeVisible();
    await expect(panel).toContainText('changes the answers for everyone');
    await page.getByLabel('Main model', { exact: true }).selectOption('qwen3.8-27b');
    await page.getByLabel('Fallback model', { exact: true }).selectOption('gemini-3.5-flash-lite');
    await panel.getByRole('button', { name: 'Test', exact: true }).click();
    await expect(panel.getByText(/Works \(/)).toHaveCount(2);
    expect(state.calls.filter((c) => c.op === 'ai_model_test').map((c) => c.id).sort()).toEqual(['gemini-3.5-flash-lite', 'qwen3.8-27b']);
    await panel.getByRole('button', { name: 'Save…' }).click();
    // nothing is saved until it is confirmed
    await expect(panel).toContainText('Change the model for all users to Qwen 3.8 27B');
    expect(state.calls.some((c) => c.op === 'ai_model_set')).toBe(false);
    await panel.getByRole('button', { name: 'Yes, change it' }).click();
    await expect(panel).toBeHidden();
    expect(state.calls.find((c) => c.op === 'ai_model_set')).toMatchObject({ primary: 'qwen3.8-27b', fallback: 'gemini-3.5-flash-lite' });
    await expect(chip(page)).toContainText('Qwen 3.8 27B');
    await expect(page.locator('.yyc-chat-scroll')).not.toContainText(/model changed/i); // MDL-16
    expect(problems).toEqual([]);
  });

  test('MDL-06 the same model cannot be both; "None" is a valid fallback; Save waits for a change', async ({ page }) => {
    await seed(page);
    await signedInAs(page);
    await fakeModels(page);
    await openAsk(page);
    await chip(page).click();
    const panel = page.getByRole('dialog', { name: 'AI model for Ask the Brain' });
    await expect(panel.getByRole('button', { name: 'Save…' })).toBeDisabled(); // nothing changed yet
    await expect(page.getByLabel('Fallback model', { exact: true })).toHaveValue('');
    // the fallback list never offers the main model
    await expect(page.getByLabel('Fallback model', { exact: true }).locator('option', { hasText: 'GPT-OSS 120B' })).toHaveCount(0);
    // picking as main the model that is the fallback clears the fallback instead of leaving a clash
    await page.getByLabel('Fallback model', { exact: true }).selectOption('qwen3.8-27b');
    await page.getByLabel('Main model', { exact: true }).selectOption('qwen3.8-27b');
    await expect(page.getByLabel('Fallback model', { exact: true })).toHaveValue('');
  });

  test('MDL-05/07 a model that is not set up is greyed out, and a failed test says why in plain words and does not enable a clash', async ({ page }) => {
    await seed(page);
    await signedInAs(page);
    await fakeModels(page, { ready: [true, true, false], testResult: { ok: false, ms: 300, error: 'its rate limit is reached right now' } });
    await openAsk(page);
    await chip(page).click();
    const panel = page.getByRole('dialog', { name: 'AI model for Ask the Brain' });
    await expect(page.getByLabel('Main model', { exact: true }).locator('option', { hasText: 'Gemini' })).toBeDisabled();
    await expect(page.getByLabel('Main model', { exact: true }).locator('option', { hasText: 'Gemini' })).toContainText('not set up');
    await page.getByLabel('Main model', { exact: true }).selectOption('qwen3.8-27b');
    await panel.getByRole('button', { name: 'Test', exact: true }).click();
    await expect(panel).toContainText('Failed: its rate limit is reached right now');
  });

  test('MDL-07/08 when the server refuses the save, the reason is shown, the panel stays open and the chip keeps the old model', async ({ page }) => {
    await seed(page);
    await signedInAs(page);
    await fakeModels(page, { setError: 'Qwen 3.8 27B did not pass the test: its reply could not be read as JSON. The setting was not changed.' });
    await openAsk(page);
    await chip(page).click();
    const panel = page.getByRole('dialog', { name: 'AI model for Ask the Brain' });
    await page.getByLabel('Main model', { exact: true }).selectOption('qwen3.8-27b');
    await panel.getByRole('button', { name: 'Save…' }).click();
    await panel.getByRole('button', { name: 'Yes, change it' }).click();
    await expect(panel.getByRole('alert')).toContainText('did not pass the test');
    await expect(panel).toBeVisible();
    await expect(chip(page)).toContainText('GPT-OSS 120B');
  });

  test('MDL-02/22 the panel works by keyboard: Escape closes it and puts focus back on the chip; it passes the accessibility scan in both themes', async ({ browser }) => {
    for (const scheme of ['light', 'dark']) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: scheme });
      const page = await ctx.newPage();
      await seed(page);
      await signedInAs(page);
      await fakeModels(page);
      await openAsk(page);
      await chip(page).focus();
      await page.keyboard.press('Enter');
      const panel = page.getByRole('dialog', { name: 'AI model for Ask the Brain' });
      await expect(panel).toBeVisible();
      const res = await new AxeBuilder({ page }).include('.yyc-mp').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      expect(res.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(panel).toBeHidden();
      await expect(chip(page)).toBeFocused();
      await ctx.close();
    }
  });

  test('MDL-13 an answer says which model wrote it, and the fallback is named as such', async ({ page }) => {
    await seed(page);
    await signedInAs(page);
    await fakeModels(page);
    let n = 0;
    await page.route('**/api/ask', (route) => {
      n += 1;
      const model = n === 1 ? { id: 'qwen3.8-27b', label: 'Qwen 3.8 27B', fellBack: false } : { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', fellBack: true };
      return route.fulfill({ json: { kind: 'answer', answerable: true, logId: `l${n}`, text: 'Prices rose.', citations: [], evidence: [], retrieved: [], model, steps: [{ id: 'write', ms: 900, info: { passages: 1, records: 0 } }] } });
    });
    await openAsk(page);
    for (const q of ['How were prices raised?', 'And what about costs?']) {
      await page.getByPlaceholder(/Ask anything/).fill(q);
      await page.getByRole('button', { name: 'Ask', exact: true }).click();
      await expect(page.getByText('Prices rose.').last()).toBeVisible();
    }
    await page.locator('.yyc-think summary').nth(0).click();
    await page.locator('.yyc-think summary').nth(1).click();
    await expect(page.locator('.yyc-think-model').nth(0)).toHaveText('Written by Qwen 3.8 27B');
    await expect(page.locator('.yyc-think-model').nth(1)).toContainText('Written by Gemini 3.5 Flash-Lite (the fallback model');
    await expect(page.locator('.yyc-chat-scroll')).not.toContainText(/model changed/i);
  });
});

test.describe('phone', () => {
  for (const [w, h] of [[320, 640], [375, 667], [768, 1024]]) {
    test(`MDL-19 at ${w} px the chip and Clear chat both fit, and the panel stays on the screen`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await seed(page);
      await signedInAs(page);
      await fakeModels(page);
      await page.route('**/api/ask', (route) => route.fulfill({ json: { kind: 'answer', answerable: true, text: 'ok', citations: [], evidence: [], retrieved: [] } }));
      await openAsk(page);
      await page.getByPlaceholder(/Ask anything/).fill('hello there team');
      await page.getByRole('button', { name: 'Ask', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Clear chat' })).toBeVisible();
      const r = (loc) => loc.evaluate((e) => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, h: b.height }; });
      const c = await r(chip(page)), x = await r(page.getByRole('button', { name: 'Clear chat' }));
      expect(c.l).toBeGreaterThanOrEqual(0); expect(c.r).toBeLessThanOrEqual(w); expect(x.r).toBeLessThanOrEqual(w);
      expect(c.h).toBeGreaterThanOrEqual(44);
      const overlap = !(c.r <= x.l || x.r <= c.l || c.b <= x.t || x.b <= c.t);
      expect(overlap).toBe(false);
      await chip(page).click();
      const p = await r(page.locator('.yyc-mp-panel'));
      expect(p.l).toBeGreaterThanOrEqual(0); expect(p.r).toBeLessThanOrEqual(w);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    });
  }
});

test.describe('busy buttons keep their size', () => {
  for (const [w, h] of [[320, 640], [375, 667], [1280, 800]]) {
    test(`MDL-20 at ${w} px "Yes, change it" becomes "Saving…" on one line without the button or panel changing size`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await seed(page);
      await signedInAs(page);
      await page.route('**/api/db', async (route) => {
        if (route.request().method() !== 'POST') return route.fallback();
        const b = route.request().postDataJSON() || {};
        if (b.op === 'ai_model_get') return route.fulfill({ json: { choice: { primary: 'gpt-oss-120b', fallback: null }, models: MODELS() } });
        if (b.op === 'ai_model_set') { await new Promise((r) => setTimeout(r, 2500)); return route.fulfill({ json: { choice: { primary: b.primary, fallback: null }, models: MODELS() } }); }
        return route.fallback();
      });
      await openAsk(page);
      await chip(page).click();
      await page.getByLabel('Main model', { exact: true }).selectOption('qwen3.8-27b');
      await page.getByRole('button', { name: 'Save…' }).click();
      const yes = page.getByRole('button', { name: 'Yes, change it' });
      const size = (loc) => loc.evaluate((e) => { const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; });
      const panel = page.locator('.yyc-mp-panel');
      const before = { b: await size(yes), p: await size(panel) };
      await yes.click();
      const busy = page.getByRole('button', { name: 'Saving…' });
      await expect(busy).toBeVisible();
      expect({ b: await size(busy), p: await size(panel) }).toEqual(before);
      expect(before.b.h).toBeLessThan(60); // one line
    });
  }
});

// The AI model picker of Ask the Brain (Phase 6, PICK-xx and CAT-xx, the screen part): a chip in the question box left of Ask / Stop for everyone, a list with a
// "Recommended" tag, closing on a click outside, the WebSearch pill, the phone's two-row box, and the admin's "Manage models" window.
// The server is made up (answers come from page.route), so no AI service is reached and no setting is really changed.
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { seed, signedInAs, watch } from './helpers.js';

const M = (id, label, desc, extra = {}) => ({ id, label, desc, via: id.startsWith('gemini') ? 'Google' : 'Groq', google: id.startsWith('gemini'), ready: true, ...extra });
const USER_MODELS = () => [M('gpt-oss-120b', 'GPT-OSS 120B', 'Steady, everyday answers'), M('gemini-3.5-flash-lite', 'Gemini 3.5 Flash-Lite', 'Quick, shorter answers'), M('qwen3.8-27b', 'Qwen 3.8 27B', 'Thorough, thinks deeper')];
const ADMIN_MODELS = () => USER_MODELS().map((m) => ({ ...m, provider: m.via === 'Google' ? 'gemini' : 'groq', model: m.id === 'qwen3.8-27b' ? 'qwen/qwen3.8-27b' : m.id === 'gpt-oss-120b' ? 'openai/gpt-oss-120b' : m.id, enabled: true, pin: 0.3, pout: 2.5, builtin: true }));

/* answers the picker's operations; records what was asked. */
async function fakeModels(page, { models = USER_MODELS(), recommended = 'gemini-3.5-flash-lite', mine = null, canManage = false, listStatus = 200, testResult = { ok: true, ms: 640 }, saveError = null, saveDelay = 0 } = {}) {
  const state = { calls: [], mine, saved: null, admin: { models: ADMIN_MODELS(), recommended, fallback: 'gpt-oss-120b', source: 'default' } };
  await page.route('**/api/db', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const body = route.request().postDataJSON() || {};
    if (!String(body.op).startsWith('ai_model_')) return route.fallback();
    state.calls.push(body);
    if (body.op === 'ai_model_get') return listStatus === 200 ? route.fulfill({ json: { models, recommended, mine: state.mine, canManage, source: 'default' } }) : route.fulfill({ status: listStatus, json: { error: 'down' } });
    if (body.op === 'ai_model_pref_set') { state.mine = body.model; return route.fulfill({ json: { mine: body.model } }); }
    if (body.op === 'ai_model_admin_get') return route.fulfill({ json: state.admin });
    if (body.op === 'ai_model_test') return route.fulfill({ json: typeof testResult === 'function' ? testResult(body) : testResult });
    if (body.op === 'ai_model_save') {
      if (saveDelay) await new Promise((r) => setTimeout(r, saveDelay));
      if (saveError) return route.fulfill({ status: 400, json: { error: saveError } });
      state.saved = body;
      state.admin = { models: body.models.map((m, i) => ({ ...ADMIN_MODELS()[i % 3], ...m, id: m.id || `new-${i}`, ready: true })), recommended: body.recommended, fallback: body.fallback, source: 'saved' };
      return route.fulfill({ json: state.admin });
    }
    return route.fallback();
  });
  return state;
}
const askStub = async (page) => {
  const bodies = [];
  await page.route('**/api/ask', (route) => { bodies.push(route.request().postDataJSON()); return route.fulfill({ json: { kind: 'answer', answerable: true, logId: 'l1', text: 'Prices rose.', citations: [], evidence: [], retrieved: [] } }); });
  return bodies;
};
async function openAsk(page) {
  await page.goto('/');
  await page.locator('.yyc-doc').first().waitFor({ timeout: 15_000 });
  await page.locator('.yyc-nav-item:visible, .yyc-botnav-item:visible').filter({ hasText: 'Ask the Brain' }).first().click();
  await expect(page.getByPlaceholder(/Ask anything/)).toBeVisible({ timeout: 15_000 });
}
const chip = (page) => page.locator('.yyc-mp-chip');
const ask = async (page, q = 'How were prices raised?') => { await page.getByPlaceholder(/Ask anything/).fill(q); await page.getByRole('button', { name: 'Ask', exact: true }).click(); await expect(page.getByText('Prices rose.').last()).toBeVisible(); };
const box = (loc) => loc.evaluate((e) => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height }; });

test.describe('desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('PICK-01/02/03/04 everyone gets the chip left of Ask; the list has no separate Recommended row, one tag, and an icon, name and one line each', async ({ page }) => {
    const problems = watch(page);
    await seed(page);
    await signedInAs(page, { admin: false, role: 'viewer' });
    await fakeModels(page);
    await openAsk(page);
    await expect(chip(page)).toBeVisible();
    await expect(chip(page)).toContainText('Gemini 3.5 Flash-Lite'); // Recommended until they choose
    const c = await box(chip(page)), a = await box(page.getByRole('button', { name: 'Ask', exact: true }));
    expect(c.r).toBeLessThanOrEqual(a.l + 1); expect(Math.abs((c.t + c.b) / 2 - (a.t + a.b) / 2)).toBeLessThan(6); // same row, just left of Ask
    await chip(page).click();
    const list = page.getByRole('radiogroup', { name: 'Model' });
    await expect(list.getByRole('radio')).toHaveCount(3);
    await expect(list.getByRole('radio', { name: /Recommended$/ })).toHaveCount(0); // no row of its own
    await expect(page.locator('.yyc-mp-tag')).toHaveCount(1);
    await expect(list.getByRole('radio', { name: /Gemini/ })).toContainText('Recommended');
    await expect(list.getByRole('radio', { name: /Gemini/ })).toHaveAttribute('aria-checked', 'true');
    await expect(list.getByRole('radio', { name: /GPT-OSS/ })).toContainText('Steady, everyday answers');
    await expect(page.getByRole('button', { name: /Manage models/ })).toHaveCount(0);
    expect(problems).toEqual([]);
  });

  test('PICK-05/06/07 choosing a model is saved, used from the next message, and choosing the Recommended one again goes back to following it', async ({ page }) => {
    await seed(page);
    await signedInAs(page, { admin: false, role: 'editor' });
    const state = await fakeModels(page);
    const bodies = await askStub(page);
    await openAsk(page);
    await ask(page);
    expect(bodies[0].model).toBeUndefined(); // following Recommended: no model is named
    await chip(page).click();
    await page.getByRole('radio', { name: /Qwen/ }).click();
    await expect(page.getByRole('radiogroup', { name: 'Model' })).toHaveCount(0);
    await expect(chip(page)).toContainText('Qwen 3.8 27B');
    expect(state.calls.find((x) => x.op === 'ai_model_pref_set')).toMatchObject({ model: 'qwen3.8-27b' });
    await ask(page, 'And what about costs?');
    expect(bodies[1].model).toBe('qwen3.8-27b');
    await page.reload();
    await expect(page.getByPlaceholder(/Ask anything/)).toBeVisible({ timeout: 15_000 });
    await expect(chip(page)).toContainText('Qwen 3.8 27B'); // remembered (the made-up server keeps it)
    await chip(page).click();
    await page.getByRole('radio', { name: /Gemini/ }).click();
    expect(state.calls.filter((x) => x.op === 'ai_model_pref_set').at(-1).model).toBeNull();
    await expect(chip(page)).toContainText('Gemini 3.5 Flash-Lite');
  });

  test('PICK-09 with one model on there is nothing to choose for a person, but an admin still gets the control', async ({ browser }) => {
    test.setTimeout(90_000);
    for (const admin of [false, true]) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await ctx.newPage();
      await seed(page);
      await signedInAs(page, admin ? {} : { admin: false, role: 'viewer' });
      await fakeModels(page, { models: [USER_MODELS()[0]], recommended: 'gpt-oss-120b', canManage: admin });
      await openAsk(page);
      await expect(chip(page)).toHaveCount(admin ? 1 : 0);
      await ctx.close();
    }
  });

  test('PICK-13 a click outside closes the list; so do the chip, Escape (focus goes back to the chip) and picking a model', async ({ page }) => {
    await seed(page);
    await signedInAs(page, { admin: false, role: 'viewer' });
    await fakeModels(page);
    await openAsk(page);
    const list = page.getByRole('radiogroup', { name: 'Model' });
    await chip(page).click(); await expect(list).toBeVisible();
    await page.getByRole('heading', { name: 'Ask the Brain' }).click(); await expect(list).toHaveCount(0);
    await chip(page).click(); await expect(list).toBeVisible();
    await page.getByPlaceholder(/Ask anything/).click(); await expect(list).toHaveCount(0);
    await chip(page).click(); await expect(list).toBeVisible();
    await chip(page).click(); await expect(list).toHaveCount(0);
    await chip(page).click(); await expect(list).toBeVisible();
    await page.keyboard.press('Escape'); await expect(list).toHaveCount(0); await expect(chip(page)).toBeFocused();
    await chip(page).click();
    await expect(page.getByRole('radio', { name: /Gemini/ })).toBeFocused(); // opens on the one in use; arrows move
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('radio', { name: /Qwen/ })).toBeFocused();
  });

  test('PICK-15/16 WebSearch is a pill with an icon: on or off it keeps its width and weight, and the description shows on hover', async ({ page }) => {
    await seed(page);
    await signedInAs(page, { admin: false, role: 'viewer' });
    await fakeModels(page);
    await openAsk(page);
    const ws = page.getByRole('switch', { name: 'WebSearch' });
    await expect(ws).toBeVisible();
    await expect(page.getByText('Search online')).toHaveCount(0);
    const tip = page.locator('#yyc-ws-tip');
    await ws.hover();
    await expect(tip).toBeVisible();
    await expect(tip).toContainText('search words are sent to Google');
    const look = () => ws.evaluate((e) => { const cs = getComputedStyle(e); return { w: Math.round(e.getBoundingClientRect().width * 10) / 10, weight: cs.fontWeight }; });
    const chipBefore = await box(chip(page));
    const off = await look();
    if ((await ws.getAttribute('aria-disabled')) !== 'true') { await ws.click(); await expect(ws).toHaveAttribute('aria-checked', 'true'); expect(await look()).toEqual(off); await ws.click(); }
    await chip(page).click(); // the chip keeps its width when it opens
    expect((await box(chip(page))).w).toBeCloseTo(chipBefore.w, 0);
  });

  test('PICK-12/15 the picker, the pill and the box pass the accessibility scan in both themes', async ({ browser }) => {
    test.setTimeout(90_000);
    for (const scheme of ['light', 'dark']) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: scheme });
      const page = await ctx.newPage();
      await seed(page);
      await signedInAs(page);
      await fakeModels(page, { canManage: true });
      await openAsk(page);
      await chip(page).click();
      await expect(page.getByRole('radiogroup', { name: 'Model' })).toBeVisible();
      const res = await new AxeBuilder({ page }).include('.yyc-composer').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      expect(res.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
      await ctx.close();
    }
  });

  test('PICK-11 if the list cannot be read the picker is simply absent and asking still works (fallback to the Recommended model)', async ({ page }) => {
    const problems = watch(page, { ignore: [/api\/db/, /500/, /Failed to load resource/] });
    await seed(page);
    await signedInAs(page, { admin: false, role: 'viewer' });
    await fakeModels(page, { listStatus: 500 });
    const bodies = await askStub(page);
    await openAsk(page);
    await expect(chip(page)).toHaveCount(0);
    await ask(page);
    expect(bodies[0].model).toBeUndefined();
    expect(problems.filter((p) => !/Failed to load|500|api\/db/.test(p))).toEqual([]);
  });

  test('PICK-10 an answer says which model wrote it, and the fallback is named as such', async ({ page }) => {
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

test.describe('manage models (admin)', () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  const open = async (page, opts = {}) => {
    await seed(page);
    await signedInAs(page);
    const state = await fakeModels(page, { canManage: true, ...opts });
    await openAsk(page);
    await chip(page).click();
    await page.getByRole('button', { name: /Manage models/ }).click();
    await expect(page.getByRole('dialog', { name: 'Manage AI models' })).toBeVisible();
    return state;
  };

  test('CAT-01/03/04 only an admin gets the link; switching one off, saving and confirming sends the list, closes the window and refreshes the picker', async ({ page }) => {
    const state = await open(page);
    const dlg = page.getByRole('dialog', { name: 'Manage AI models' });
    await expect(dlg.getByRole('button', { name: 'Save changes…' })).toBeDisabled();
    await expect(dlg.getByRole('radio', { name: 'Gemini 3.5 Flash-Lite is the Recommended model' })).toHaveAttribute('aria-checked', 'true');
    await dlg.getByRole('switch', { name: 'Qwen 3.8 27B switched on' }).click();
    await expect(dlg.getByText('You have unsaved changes.')).toBeVisible();
    await dlg.getByRole('button', { name: 'Save changes…' }).click();
    await expect(dlg.getByText(/Change the models for/)).toBeVisible();
    await dlg.getByRole('button', { name: 'Yes, change it' }).click();
    await expect(dlg).toHaveCount(0);
    expect(state.saved.recommended).toBe('gemini-3.5-flash-lite');
    expect(state.saved.models.find((m) => m.id === 'qwen3.8-27b').enabled).toBe(false);
    expect(state.calls.filter((c) => c.op === 'ai_model_get').length).toBeGreaterThanOrEqual(2); // the picker was read again
  });

  test('CAT-04 the Recommended and the fallback cannot be switched off, and Recommended moves the tag only to a model that is on', async ({ page }) => {
    await open(page);
    const dlg = page.getByRole('dialog', { name: 'Manage AI models' });
    await dlg.getByRole('switch', { name: 'Gemini 3.5 Flash-Lite switched on' }).click();
    await expect(dlg.getByRole('switch', { name: 'Gemini 3.5 Flash-Lite switched on' })).toHaveAttribute('aria-checked', 'true');
    await dlg.getByRole('switch', { name: 'GPT-OSS 120B switched on' }).click(); // the fallback
    await expect(dlg.getByRole('switch', { name: 'GPT-OSS 120B switched on' })).toHaveAttribute('aria-checked', 'true');
    await dlg.getByRole('radio', { name: 'Qwen 3.8 27B is the Recommended model' }).click();
    await expect(dlg.getByRole('radio', { name: 'Qwen 3.8 27B is the Recommended model' })).toHaveAttribute('aria-checked', 'true');
    await expect(dlg.getByRole('radio', { name: 'Gemini 3.5 Flash-Lite is the Recommended model' })).toHaveAttribute('aria-checked', 'false');
    await expect(dlg.getByRole('radio', { name: 'Qwen 3.8 27B is the fallback model' })).toBeDisabled(); // the same model cannot be both
  });

  test('CAT-05/06/07 a new model needs a passing Test before it can be added, is added switched off, and has no key field', async ({ page }) => {
    const state = await open(page, { testResult: (b) => (b.model === 'bad/model' ? { ok: false, ms: 0, error: 'the provider does not know this model' } : { ok: true, ms: 700 }) });
    const dlg = page.getByRole('dialog', { name: 'Manage AI models' });
    await dlg.getByRole('button', { name: 'Add a model' }).click();
    await expect(dlg.getByLabel(/key/i)).toHaveCount(0);
    const addBtn = dlg.getByRole('button', { name: 'Add (switched off)' });
    await expect(addBtn).toBeDisabled();
    await dlg.getByLabel('Model ID').fill('bad/model');
    await dlg.getByRole('button', { name: 'Test this model' }).click();
    await expect(dlg.getByText(/Failed: the provider does not know/)).toBeVisible();
    await expect(addBtn).toBeDisabled();
    await dlg.getByLabel('Model ID').fill('meta-llama/llama-4-scout');
    await dlg.getByLabel('Name users see').fill('Llama 4 Scout');
    await dlg.getByLabel('One-line description').fill('Light and fast');
    await dlg.getByRole('button', { name: 'Test this model' }).click();
    await expect(dlg.getByText(/Works \(/)).toBeVisible();
    await addBtn.click();
    const sw = dlg.getByRole('switch', { name: 'Llama 4 Scout switched on' });
    await expect(sw).toHaveAttribute('aria-checked', 'false');
    await expect(sw).toBeDisabled(); // switched on only after it is saved (and tested on the server)
    await dlg.getByRole('button', { name: 'Save changes…' }).click();
    await dlg.getByRole('button', { name: 'Yes, change it' }).click();
    await expect(dlg).toHaveCount(0);
    const added = state.saved.models.find((m) => m.model === 'meta-llama/llama-4-scout');
    expect(added).toMatchObject({ provider: 'groq', label: 'Llama 4 Scout', desc: 'Light and fast', enabled: false });
    expect(added.id).toBeUndefined();
  });

  test('CAT-06 if the server refuses the save the reason is shown, the window stays open and nothing is lost', async ({ page }) => {
    await open(page, { saveError: 'Qwen 3.8 27B did not pass the test: its reply could not be read as JSON. Nothing was changed.' });
    const dlg = page.getByRole('dialog', { name: 'Manage AI models' });
    await dlg.getByRole('radio', { name: 'Qwen 3.8 27B is the Recommended model' }).click();
    await dlg.getByRole('button', { name: 'Save changes…' }).click();
    await dlg.getByRole('button', { name: 'Yes, change it' }).click();
    await expect(dlg.getByRole('alert')).toContainText('did not pass the test');
    await expect(dlg).toBeVisible();
    await expect(dlg.getByRole('radio', { name: 'Qwen 3.8 27B is the Recommended model' })).toHaveAttribute('aria-checked', 'true'); // the admin's work is kept
  });

  test('CAT-08 description and prices can be edited', async ({ page }) => {
    const state = await open(page);
    const dlg = page.getByRole('dialog', { name: 'Manage AI models' });
    await dlg.getByRole('button', { name: 'Edit GPT-OSS 120B' }).click();
    await dlg.getByLabel('One-line description').fill('Dependable and cheap');
    await dlg.getByRole('button', { name: 'Save changes…' }).click();
    await dlg.getByRole('button', { name: 'Yes, change it' }).click();
    await expect(dlg).toHaveCount(0);
    expect(state.saved.models.find((m) => m.id === 'gpt-oss-120b').desc).toBe('Dependable and cheap');
  });

  test('CAT-01 if the list cannot be loaded the window says so with a way to try again, and the page behind keeps still while it is open', async ({ page }) => {
    await seed(page);
    await signedInAs(page);
    const state = await fakeModels(page, { canManage: true });
    let fail = true;
    await page.route('**/api/db', (route) => { const b = route.request().postDataJSON() || {}; if (b.op === 'ai_model_admin_get' && fail) return route.fulfill({ status: 500, json: { error: 'down' } }); return route.fallback(); });
    await openAsk(page);
    await chip(page).click();
    await page.getByRole('button', { name: /Manage models/ }).click();
    const dlg = page.getByRole('dialog', { name: 'Manage AI models' });
    await expect(dlg.getByRole('alert')).toContainText('could not be loaded');
    expect(await page.evaluate(() => document.documentElement.classList.contains('yyc-scroll-locked'))).toBe(true);
    fail = false;
    await dlg.getByRole('button', { name: 'Try again' }).click();
    await expect(dlg.getByRole('switch', { name: 'Qwen 3.8 27B switched on' })).toBeVisible();
    expect(state.calls.filter((c) => c.op === 'ai_model_admin_get').length).toBeGreaterThanOrEqual(1); // the second try reached the server
  });

  test('CAT-03 the confirm button keeps its size while it says Saving…', async ({ page }) => {
    test.setTimeout(60_000);
    await open(page, { saveDelay: 8000 });
    const dlg = page.getByRole('dialog', { name: 'Manage AI models' });
    await dlg.getByRole('radio', { name: 'Qwen 3.8 27B is the Recommended model' }).click();
    await dlg.getByRole('button', { name: 'Save changes…' }).click();
    const yes = dlg.getByRole('button', { name: 'Yes, change it' });
    const before = await box(yes); const dBefore = await box(dlg);
    await yes.click();
    const busy = dlg.getByRole('button', { name: 'Saving…' });
    await expect(busy).toBeVisible();
    const after = await box(busy);
    expect(Math.round(after.w)).toBe(Math.round(before.w)); expect(Math.round(after.h)).toBe(Math.round(before.h));
    expect(Math.round((await box(dlg)).h)).toBe(Math.round(dBefore.h));
  });

  test('the window passes the accessibility scan in light and dark', async ({ browser }) => {
    test.setTimeout(90_000);
    for (const scheme of ['light', 'dark']) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: scheme });
      const page = await ctx.newPage();
      await open(page);
      const res = await new AxeBuilder({ page }).include('.yyc-mm').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      expect(res.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
      await ctx.close();
    }
  });
});

test.describe('phone', () => {
  for (const [w, h] of [[320, 640], [375, 667], [390, 844]]) {
    test(`PICK-14 at ${w} px the box has two rows (question; then WebSearch, model chip and Ask), a thin line between, and nothing overflows`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await seed(page);
      await signedInAs(page, { admin: false, role: 'viewer' });
      await fakeModels(page);
      await openAsk(page);
      const input = await box(page.getByPlaceholder(/Ask anything/));
      const ws = await box(page.getByRole('switch', { name: 'WebSearch' }));
      const mc = await box(chip(page));
      const go = await box(page.getByRole('button', { name: 'Ask', exact: true }));
      const rule = await box(page.locator('.yyc-cmp-hr'));
      expect(input.b).toBeLessThanOrEqual(ws.t + 2);                   // row 1 above row 2
      expect(rule.t).toBeGreaterThanOrEqual(input.b - 2); expect(rule.b).toBeLessThanOrEqual(ws.t + 2);
      for (const x of [ws, mc, go]) expect(Math.abs((x.t + x.b) / 2 - (ws.t + ws.b) / 2)).toBeLessThan(8); // one row
      expect(ws.r).toBeLessThanOrEqual(mc.l + 1); expect(mc.r).toBeLessThanOrEqual(go.l + 1); // WebSearch left, chip then Ask right
      expect(input.w).toBeGreaterThan(w * 0.6);
      for (const x of [ws, mc, go]) { expect(x.l).toBeGreaterThanOrEqual(0); expect(x.r).toBeLessThanOrEqual(w); expect(x.h).toBeGreaterThanOrEqual(44); }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    });
  }

  for (const [w, h] of [[375, 667], [390, 844]]) { // (a 568 px tall phone scrolls the page a little: that is as before)
    test(`PICK-14 at ${w}x${h} the whole question box is on the screen above the bottom bar the moment Ask the Brain opens`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await seed(page);
      await signedInAs(page, { admin: false, role: 'viewer' });
      await fakeModels(page);
      await openAsk(page);
      const nav = await box(page.locator('.yyc-botnav, nav').last());
      const comp = await box(page.locator('.yyc-composer'));
      await page.screenshot({ path: `e2e/.results/ask-box-${w}.png` });
      expect(comp.b).toBeLessThanOrEqual(nav.t + 1);
      expect(comp.t).toBeGreaterThanOrEqual(0);
    });
  }

  for (const [w, h, two] of [[1280, 800, false], [900, 800, false], [899, 800, true], [768, 1024, true], [600, 900, true]]) {
    test(`PICK-14 at ${w} px the box is ${two ? 'two rows (the bottom bar is showing)' : 'one row (the side bar is showing)'}`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await seed(page);
      await signedInAs(page, { admin: false, role: 'viewer' });
      await fakeModels(page);
      await openAsk(page);
      const input = await box(page.getByPlaceholder(/Ask anything/));
      const ws = await box(page.getByRole('switch', { name: 'WebSearch' }));
      const mc = await box(chip(page));
      const go = await box(page.getByRole('button', { name: 'Ask', exact: true }));
      if (two) {
        expect(input.b).toBeLessThanOrEqual(ws.t + 2);
        for (const x of [ws, mc, go]) expect(Math.abs((x.t + x.b) / 2 - (ws.t + ws.b) / 2)).toBeLessThan(8);
        expect(ws.r).toBeLessThanOrEqual(mc.l + 1); expect(mc.r).toBeLessThanOrEqual(go.l + 1);
      } else {
        for (const x of [ws, mc, go]) expect(Math.abs((x.t + x.b) / 2 - (input.t + input.b) / 2)).toBeLessThan(10);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    });
  }

  test('PICK-14 on the narrowest phones WebSearch keeps only its icon, still named for screen readers, and still works', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await seed(page);
    await signedInAs(page, { admin: false, role: 'viewer' });
    await fakeModels(page);
    await openAsk(page);
    const ws = page.getByRole('switch', { name: 'WebSearch' });
    expect(await ws.evaluate((e) => e.querySelector('.yyc-ws-name').getBoundingClientRect().width)).toBeLessThanOrEqual(1);
    const b = await box(ws);
    expect(b.w).toBeGreaterThanOrEqual(44); expect(b.h).toBeGreaterThanOrEqual(44);
    await ws.click();
    await expect(ws).toHaveAttribute('aria-checked', 'true');
  });

  test('PICK-13 on a phone the list is a bottom sheet; tapping the dimmed area behind it closes it, and the page behind keeps still', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await seed(page);
    await signedInAs(page, { admin: false, role: 'viewer' });
    await fakeModels(page);
    await openAsk(page);
    await chip(page).click();
    const sheet = page.locator('.yyc-mp-sheet');
    await expect(sheet).toBeVisible();
    const s = await box(sheet);
    expect(Math.round(s.b)).toBe(667); expect(s.l).toBeGreaterThanOrEqual(0); expect(s.r).toBeLessThanOrEqual(375);
    expect(await page.evaluate(() => document.documentElement.classList.contains('yyc-scroll-locked'))).toBe(true);
    await expect(page.getByRole('radio').first()).toBeVisible();
    for (const r of await page.getByRole('radio').all()) expect((await box(r)).h).toBeGreaterThanOrEqual(44);
    await page.mouse.click(180, 60); // the dimmed area above the sheet
    await expect(sheet).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.classList.contains('yyc-scroll-locked'))).toBe(false);
    await chip(page).click();
    await page.getByRole('radio', { name: /Qwen/ }).click();
    await expect(sheet).toHaveCount(0);
    await expect(chip(page)).toContainText('Qwen');
  });
});

/* ------------------------------------------------------------------ Clear chat: one row with the title, a confirmation, and a sticky head on small screens */
const longChat = async (page, n = 14) => {
  await page.route('**/api/ask', (route) => route.fulfill({ json: { kind: 'answer', answerable: true, logId: 'l', text: 'Prices rose. '.repeat(40), citations: [], evidence: [], retrieved: [] } }));
  for (let i = 0; i < n; i++) {
    await page.getByPlaceholder(/Ask anything/).fill(`Question number ${i + 1}?`);
    await page.getByRole('button', { name: 'Ask', exact: true }).click();
    await expect(page.locator('.yyc-msg-row').filter({ hasText: 'Prices rose.' })).toHaveCount(i + 1);
  }
};

test.describe('clear chat', () => {
  for (const [w, h] of [[320, 640], [375, 667], [768, 1024]]) {
    test(`CLR-01 at ${w} px Clear chat is on the same row as the title, and the title never moves and only the button follows the reader`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width: w, height: h });
      await seed(page);
      await signedInAs(page, { admin: false, role: 'viewer' });
      await fakeModels(page);
      await openAsk(page);
      await expect(page.getByRole('button', { name: 'Clear chat' })).toHaveCount(0); // empty chat: nothing to clear, nothing sticky
      const titleBox = () => box(page.getByRole('heading', { name: 'Ask the Brain' }));
      const emptyTitle = await titleBox();
      await longChat(page, 8);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(300);
      expect(Math.abs((await titleBox()).t - emptyTitle.t)).toBeLessThanOrEqual(1); // the first message does not move the title
      const title = page.getByRole('heading', { name: 'Ask the Brain' });
      const clear = page.getByRole('button', { name: 'Clear chat' });
      const t0 = await box(title), c0 = await box(clear);
      expect(Math.abs((t0.t + t0.b) / 2 - (c0.t + c0.b) / 2)).toBeLessThan(14); // one row
      expect(c0.r).toBeLessThanOrEqual(w); expect(c0.h).toBeGreaterThanOrEqual(40);
      if (w <= 599) expect(c0.w).toBeLessThanOrEqual(48); // icon only
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(400);
      const bar = await box(page.locator('.yyc-topbar'));
      const c1 = await box(clear);
      expect(c1.t).toBeGreaterThanOrEqual(bar.b - 2); expect(c1.t).toBeLessThan(bar.b + 40); // still in view, right under the top bar
      expect(c1.r).toBeLessThanOrEqual(w); expect(c1.w).toBeLessThanOrEqual(48); // a small round button while it follows
      await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300);
      expect(Math.abs((await box(clear)).t - c0.t)).toBeLessThanOrEqual(2); // and it goes back to its place in the head
      expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeGreaterThan(h);
    });
  }

  test('CLR-02 Clear chat asks first: Cancel keeps the chat (and is the focused button), the red button clears it', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seed(page);
    await signedInAs(page, { admin: false, role: 'viewer' });
    await fakeModels(page);
    await openAsk(page);
    await longChat(page, 2);
    await page.getByRole('button', { name: 'Clear chat' }).click();
    const dlg = page.getByRole('dialog');
    await expect(dlg).toContainText('cannot be undone');
    await expect(dlg.getByRole('button', { name: 'Cancel' })).toBeFocused();
    await dlg.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.locator('.yyc-msg-row').filter({ hasText: 'Prices rose.' })).toHaveCount(2);
    await page.getByRole('button', { name: 'Clear chat' }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('.yyc-msg-row')).not.toHaveCount(0);
    await page.getByRole('button', { name: 'Clear chat' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Clear chat' }).click();
    await expect(page.locator('.yyc-msg-row')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Clear chat' })).toHaveCount(0);
  });
});

test.describe('icon-only buttons when the box is narrow', () => {
  const names = async (page) => ({
    ws: await page.locator('.yyc-ws-name').evaluate((e) => e.getBoundingClientRect().width > 1),
    mp: await page.locator('.yyc-mp-chip-text').evaluate((e) => e.getBoundingClientRect().width > 1),
    input: (await box(page.getByPlaceholder(/Ask anything/))).w,
  });
  for (const [w, ws, mp] of [[1440, true, true], [1000, false, true], [930, false, false], [768, true, true], [420, true, true], [360, false, true], [320, false, false]]) {
    test(`CMP-01 at ${w} px WebSearch ${ws ? 'shows' : 'drops'} its word and the model chip ${mp ? 'shows' : 'drops'} its name`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 800 });
      await seed(page);
      await signedInAs(page, { admin: false, role: 'viewer' });
      await fakeModels(page);
      await openAsk(page);
      const r = await names(page);
      expect({ ws: r.ws, mp: r.mp }).toEqual({ ws, mp });
      await expect(page.getByRole('switch', { name: 'WebSearch' })).toBeVisible(); // always reachable by name
      await expect(chip(page)).toHaveAttribute('aria-label', /AI model/);
      if (w >= 900 && w < 1100) expect(r.input).toBeGreaterThanOrEqual(200); // the question line keeps room
    });
  }
});

/* ------------------------------------------------------------------ the question box stays on screen (small screens) and "Jump to latest" (all screens) */
test.describe('sticky question box and jump to latest', () => {
  const scrollTop = (page, w) => (w <= 899 ? page.evaluate(() => window.scrollTo(0, 0)) : page.locator('.yyc-chat-scroll').evaluate((e) => { e.scrollTop = 0; }));
  const dist = (page, w) => (w <= 899
    ? page.evaluate(() => document.documentElement.scrollHeight - (window.scrollY + window.innerHeight))
    : page.locator('.yyc-chat-scroll').evaluate((e) => e.scrollHeight - e.scrollTop - e.clientHeight));
  for (const [w, h] of [[320, 640], [375, 667], [768, 1024], [1280, 800]]) {
    test(`STK/JMP at ${w} px: the question box is always reachable, Jump to latest appears only when away from the end and takes you there`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width: w, height: h });
      await seed(page);
      await signedInAs(page, { admin: false, role: 'viewer' });
      await fakeModels(page);
      await openAsk(page);
      await longChat(page, 8);
      const jump = page.getByRole('button', { name: /Jump to latest/ });
      await page.waitForTimeout(900);
      await expect(jump).toHaveCount(0); // at the end after sending: nothing to jump to
      await scrollTop(page, w);
      await expect(jump).toBeVisible();
      const comp = await box(page.locator('.yyc-chat-input-wrap'));
      expect(comp.b).toBeLessThanOrEqual(h + 1); expect(comp.t).toBeGreaterThanOrEqual(0);
      if (w <= 899) { // the whole box is on screen, right above the bottom bar, though the chat is scrolled to its top
        const nav = await box(page.locator('.yyc-botnav'));
        expect(comp.b).toBeLessThanOrEqual(nav.t + 2); expect(comp.b).toBeGreaterThanOrEqual(nav.t - 6);
        const q = page.getByPlaceholder(/Ask anything/);
        await expect(q).toBeInViewport({ ratio: 1 });
      }
      const jb = await box(jump);
      expect(jb.w).toBeGreaterThanOrEqual(44); expect(jb.b).toBeLessThanOrEqual(comp.t + 1);
      expect(Math.abs((jb.l + jb.r) / 2 - (comp.l + comp.r) / 2)).toBeLessThan(6); // centred above the box
      await jump.click();
      await expect.poll(() => dist(page, w), { timeout: 8000 }).toBeLessThan(8);
      await expect(jump).toHaveCount(0);
      if (w <= 899) { // at the very end the last answer is not hidden behind the box
        const last = await box(page.locator('.yyc-msg-row').last());
        const c2 = await box(page.locator('.yyc-chat-input-wrap'));
        expect(last.b).toBeLessThanOrEqual(c2.t + 2);
      }
    });
  }

  test('STK-05 on a desktop the question box stays in its normal place (not sticky)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seed(page);
    await signedInAs(page, { admin: false, role: 'viewer' });
    await fakeModels(page);
    await openAsk(page);
    expect(await page.locator('.yyc-chat-input-wrap').evaluate((e) => getComputedStyle(e).position)).toBe('relative');
  });

  test('JMP-03 while an answer is being written the button shows a dot and its name says so', async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 375, height: 667 });
    await seed(page);
    await signedInAs(page, { admin: false, role: 'viewer' });
    await fakeModels(page);
    await openAsk(page);
    await longChat(page, 6);
    let release;
    await page.unroute('**/api/ask');
    await page.route('**/api/ask', (route) => new Promise((r) => { release = () => { route.fulfill({ json: { kind: 'answer', answerable: true, logId: 'x', text: 'Done.', citations: [], evidence: [], retrieved: [] } }).then(r); }; }));
    await page.getByPlaceholder(/Ask anything/).fill('One more question please');
    await page.getByRole('button', { name: 'Ask', exact: true }).click();
    await page.evaluate(() => window.scrollTo(0, 0));
    const jump = page.getByRole('button', { name: /an answer is being written/ });
    await expect(jump).toBeVisible();
    await expect(jump.locator('.yyc-jump-dot')).toHaveCount(1);
    // it does not sit on top of the floating Stop button
    const stop = await box(page.getByRole('button', { name: 'Stop' }).first());
    const jb = await box(jump);
    expect(!(jb.r <= stop.l || stop.r <= jb.l || jb.b <= stop.t || stop.b <= jb.t)).toBe(false);
    release();
  });
});

/* ------------------------------------------------------------------ under an answer: one left edge; and no extra band above the bottom bar */
test.describe('answer layout', () => {
  for (const [w, h] of [[320, 640], [375, 700], [768, 1024], [1280, 800]]) {
    test(`ANS-LAYOUT at ${w} px the toolbar, "How this answer was made" and the disclaimer start where the bubble starts${w <= 899 ? ', and only 12px separates the card from the bottom bar' : ''}`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await seed(page);
      await signedInAs(page, { admin: false, role: 'viewer' });
      await fakeModels(page);
      await page.route('**/api/ask', (route) => route.fulfill({ json: { kind: 'answer', answerable: true, logId: 'l1', text: 'Prices rose.', citations: [{ doc_id: 'd1', doc_title: 'Acme Bakery', section: 'Pricing', claim: 'Charge for delivery' }], evidence: [{ doc_id: 'd1', doc_title: 'Acme Bakery', section: 'Pricing', relevance: 82, passage: 'The bakery added a small delivery fee.' }], retrieved: [{ id: 'd1', title: 'Acme Bakery' }], model: { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', fellBack: false }, steps: [{ id: 'write', ms: 900, info: { passages: 1, records: 0 } }] } }));
      await openAsk(page);
      await ask(page);
      await page.waitForTimeout(500);
      const left = (sel) => page.locator(sel).first().evaluate((e) => Math.round(e.getBoundingClientRect().left));
      const bubble = await left('.yyc-bubble.is-ai');
      expect(Math.abs((await left('.yyc-msg-actions')) - bubble)).toBeLessThanOrEqual(1);
      expect(Math.abs((await left('.yyc-think')) - bubble)).toBeLessThanOrEqual(1);
      expect(Math.abs((await left('.yyc-ai-note')) - bubble)).toBeLessThanOrEqual(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
      if (w <= 899) {
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        await page.waitForTimeout(500);
        const nav = await box(page.locator('.yyc-botnav'));
        const card = await box(page.locator('.yyc-chat-wrap'));
        expect(Math.round(nav.t - card.b)).toBeGreaterThanOrEqual(10);
        expect(Math.round(nav.t - card.b)).toBeLessThanOrEqual(14);
      }
    });
  }
});

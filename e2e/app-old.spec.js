/**
 * A copy of the app too old for the database (docs/plans/old-app-version-check-plan.md), in a real browser. The fake
 * server (helpers.js mockAuth) refuses each save through the client's own fetch (shared/app-level.js, appFetch), with
 * the answer PostgREST gives for fv_app_too_old (migrations/2026121720_app_too_old.sql). After the reload it stops
 * refusing, as a page of the new release would not be refused.
 *
 * - A tab in use: the save is kept, the card and the dot say so, Reload brings the page back and the save is sent once.
 * - A tab in the background reloads by itself, and its save is sent.
 * - The phone: the card is on screen, clear of the tab bar, in the page's font and a wide one.
 *
 * FV_SLOW=4 slows the CPU four times (Chromium).
 */
import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';
import { mockAuth, seedCourse, seedStudents } from './helpers.js';

const SAVE = { p_enrollment_id: 'e0000000-0000-4000-8000-000000000001', p_section_id: 's1', p_body: 'Read more' };
const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

async function oldTab(page, at = '/dashboard') {
  // FV_SLOW=4 runs it with the CPU slowed four times (Chromium), as docs/testing.md asks of timing tests.
  if (process.env.FV_SLOW && page.context().browser().browserType().name() === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_SLOW) });
  }
  await mockAuth(page);
  await seedCourse(page);
  await seedStudents(page);
  // The client the page makes hands over its fetch; until the first reload, writes go through it to a server that
  // refuses them, as one with a migration this copy is too old for would.
  await page.addInitScript(() => {
    const fake = window._supabase;
    delete window._supabase;
    const made = window.supabase;
    Object.defineProperty(window, 'supabase', {
      configurable: true,
      get: () => ({
        createClient: (url, key, opts) => {
          window.__e2eAppFetch = opts && opts.global && opts.global.fetch;
          return fake || made.createClient(url, key, opts);
        },
      }),
      set: () => true,
    });
    const rpc = fake.rpc;
    const loads = Number(sessionStorage.getItem('e2e-loads') || 0) + 1;
    sessionStorage.setItem('e2e-loads', String(loads));
    window.__e2eSent = [];
    fake.rpc = (name, params) => {
      if (/^(get|list|bootstrap)_/.test(name)) return rpc(name, params);
      if (loads > 1) return (window.__e2eSent.push(name), rpc(name, params));
      return window
        .__e2eAppFetch('https://e2e-test.supabase.co/rest/v1/rpc/' + name, {
          method: 'POST',
          body: JSON.stringify(params),
        })
        .then(async r => ({ data: null, error: await r.json(), status: r.status }));
    };
  });
  await page.route('https://e2e-test.supabase.co/rest/v1/rpc/**', route =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({
        code: 'PT503',
        message: 'FullVision was updated. Reload the page to keep saving. (network: this copy of the app is too old)',
        details: '2',
        hint: 'fv_app_old',
      }),
    }),
  );
  await page.goto(at);
}

const save = page =>
  page.evaluate(async s => {
    await window.v2Queue.ready();
    window.v2Queue.push('upsert_goal', s);
  }, SAVE);
// Read while the page may be reloading: a read the reload cuts off counts as not yet (the poll asks again).
const loads = page => page.evaluate(() => Number(sessionStorage.getItem('e2e-loads'))).catch(() => 0);
const waiting = page =>
  page.evaluate(async () => (await window.v2Queue.ready(), window.v2Queue.stats().queued)).catch(() => -1);

test.describe('desktop', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('a tab in use keeps the save, says so, and sends it once after Reload', async ({ page }) => {
    await oldTab(page);
    await page.waitForSelector('#dock-mount nav', { timeout: 15_000 });
    await appBooted(page);
    await page.mouse.click(700, 450); // the teacher is using the tab
    await save(page);
    const card = page.locator('#app-old-card');
    await expect(card.locator('h2')).toHaveText('FullVision Was Updated');
    await expect(card.locator('p')).toHaveText(
      'Reload to finish saving. Changes waiting to save are kept on this device.',
    );
    await expect(page.locator('#sync-indicator-dot')).toHaveAttribute(
      'title',
      'FullVision was updated — reload to save your changes',
    );
    expect(await waiting(page)).toBe(1);
    await page.waitForTimeout(4000); // never reloaded under the teacher
    expect(await loads(page)).toBe(1);

    await Promise.all([page.waitForEvent('load'), card.getByRole('button', { name: 'Reload' }).click()]);
    await expect.poll(() => loads(page)).toBe(2);
    await appBooted(page);
    await expect.poll(() => waiting(page), { timeout: 15_000 }).toBe(0);
    expect(await page.evaluate(() => window.__e2eSent)).toEqual(['upsert_goal']);
    await expect(page.locator('#app-old-card')).toHaveCount(0);
  });

  test('a tab in the background reloads by itself and sends the save', async ({ page }) => {
    await oldTab(page);
    await page.waitForSelector('#dock-mount nav', { timeout: 15_000 });
    await appBooted(page);
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await save(page);
    await expect.poll(() => loads(page), { timeout: 15_000 }).toBe(2);
    await appBooted(page);
    await expect.poll(() => waiting(page), { timeout: 15_000 }).toBe(0);
    expect(await page.evaluate(() => window.__e2eSent)).toEqual(['upsert_goal']);
  });
});

test.describe('phone', () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

  for (const [name, css] of [
    ['its own font', ''],
    ['a wide font', WIDE],
  ]) {
    test(`the card is on screen, clear of the tab bar, in ${name}`, async ({ page }) => {
      if (css)
        await page.addInitScript(
          c =>
            addEventListener('DOMContentLoaded', () => {
              const s = document.createElement('style');
              s.textContent = c;
              document.head.appendChild(s);
            }),
          css,
        );
      await oldTab(page, '/teacher-mobile/');
      await expect(page.locator('#m-tab-bar')).toBeVisible({ timeout: 15_000 });
      await page.locator('#m-tab-bar').tap();
      await save(page);
      const card = page.locator('#app-old-card');
      await expect(card).toBeVisible();
      const c = await card.boundingBox();
      const bar = await page.locator('#m-tab-bar').boundingBox();
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.x + c.width).toBeLessThanOrEqual(375);
      expect(c.y + c.height).toBeLessThanOrEqual(bar.y);
      // Every word and both buttons inside the card.
      for (const part of ['h2', 'p', 'button >> nth=0', 'button >> nth=1']) {
        const b = await card.locator(part).boundingBox();
        expect(b.x).toBeGreaterThanOrEqual(c.x);
        expect(b.x + b.width).toBeLessThanOrEqual(c.x + c.width + 0.5);
      }
      const reload = await card.getByRole('button', { name: 'Reload' }).boundingBox();
      expect(reload.height).toBeGreaterThanOrEqual(44);
    });
  }
});

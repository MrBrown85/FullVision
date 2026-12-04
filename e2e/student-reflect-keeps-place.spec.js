import { test, expect } from '@playwright/test';
import { PHONE, CHROMEBOOK } from './student-card-fake.js';

/* A reflection keeps its place (Colin, Dec 4 2026: pressing a rating or
   typing in Reflect kept moving him up the page). Each answer redraws the
   form or lets a box's height go to measure it; for that moment the page is
   shorter, and Safari, which has no scroll anchoring, left the page higher up.
   Chromium's anchoring hid it, so here it is turned off, as Safari has it;
   the spec also runs in WebKit (e2e/webkit/student). Demo Mode, nothing sent. */

const LONG = 'I asked more questions in class and checked my notes every night before the test. '.repeat(4);

async function openReflection(page) {
  await page.goto('/s/#demo-card');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('1234567');
  await page.getByRole('button', { name: 'Yes, That’s Me' }).click();
  await page.locator('.sp-tab[data-tab="questionnaires"]').locator('visible=true').first().click();
  await page
    .locator('.sp-form-card:visible', { hasText: 'November Reflection' })
    .getByRole('button', { name: 'Start' })
    .click();
  await expect(page.locator('.sp-main textarea').first()).toBeVisible();
  await page.addStyleTag({ content: '* { overflow-anchor: none !important; }' });
  // Long answers in every box, so letting a box's height go shortens the page a lot.
  const boxes = page.locator('.sp-main textarea:visible');
  for (let i = 0; i < (await boxes.count()); i++) await boxes.nth(i).fill(LONG);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  return boxes;
}

const y = page => page.evaluate(() => Math.round(window.scrollY));

for (const [where, device] of [
  ['on a phone', PHONE],
  ['on a Chromebook', CHROMEBOOK],
]) {
  test.describe(where, () => {
    test.use(device);

    test('pressing a rating and typing near the bottom keep the page where it is', async ({ page }) => {
      const boxes = await openReflection(page);
      const at = await y(page);
      expect(at).toBeGreaterThan(0);

      // The last unchosen choice on screen: pressed, it is chosen and the page has not moved.
      const sel = await page.evaluate(() => {
        const all = [...document.querySelectorAll('.sp-main [role="radio"][data-act][data-q]')].filter(el => {
          const r = el.getBoundingClientRect();
          return r.height > 0 && r.top > 0 && r.bottom < innerHeight && el.getAttribute('aria-checked') !== 'true';
        });
        const el = all[all.length - 1];
        if (!el) return null;
        return ['data-act', 'data-q', 'data-core', 'data-value', 'data-s']
          .filter(k => el.hasAttribute(k))
          .map(k => `[${k}="${el.getAttribute(k)}"]`)
          .join('');
      });
      expect(sel).not.toBeNull();
      const pick = page.locator('.sp-main [role="radio"]' + sel);
      await pick.click();
      await expect(pick).toHaveAttribute('aria-checked', 'true');
      expect(Math.abs((await y(page)) - at)).toBeLessThanOrEqual(1);

      // Typing in the last box: the page stays put (it may grow, never jump up).
      const last = boxes.last();
      await last.focus({ preventScroll: true });
      await last.evaluate(el => el.setSelectionRange(el.value.length, el.value.length));
      const before = await y(page);
      await page.keyboard.type(' And I will keep doing it.', { delay: 20 });
      await expect(last).toHaveValue(/keep doing it\.$/);
      expect(await y(page)).toBeGreaterThanOrEqual(before - 1);
    });
  });
}

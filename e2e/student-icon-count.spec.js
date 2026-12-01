/**
 * The App Icon Count on the student page (docs/plans/badge-push-plan.md,
 * PR 1), against the built site with the live site's CSP and the
 * student-submit function answered in the test (e2e/student-card-fake.js).
 *
 * In the installed home-screen app (e2e/installed-app.js) Settings has an
 * App Icon Count switch: a tap asks the notifications question and puts
 * everything new on the icon, from the numbers the page shows. Nothing is
 * pushed to a student (Colin, Nov 30), so the page registers no worker,
 * installed or not. In a browser tab there is no switch. Also run in WebKit (FV_WEBKIT=1, the webkit-student
 * project), from 320 to 430 px wide and in a wide font.
 */
import { test, expect } from '@playwright/test';
import { serve, school, signIn, fits, named } from './student-card-fake.js';
import { installedApp, lastOnIcon, WIDE_FONT } from './installed-app.js';

const settings = page => page.locator('.sp-head [data-act="settings-open"]').click();
const theSwitch = page => page.locator('.sp-set [data-act="icon-count"]');

// What the page shows: each class's "to do", returned work not opened, bulletins not seen.
const shown = page =>
  page.evaluate(() => {
    const S = StudentPage._test.state();
    const toDo = S.page.classes.reduce((n, c) => n + (c.toDo > 0 ? c.toDo : 0), 0);
    const unseen = S.page.assessments.filter(a => a.unseen).length;
    const news = (StudentPage.bulletinNews && StudentPage.bulletinNews(S)) || {};
    return toDo + unseen + Object.values(news).reduce((n, c) => n + c, 0);
  });

// The worker controlling the student page's address, if any.
const registeredScope = page =>
  page.evaluate(async () => {
    if (!navigator.serviceWorker) return null;
    const r = await navigator.serviceWorker.getRegistration('/s/');
    return r ? new URL(r.scope).pathname : null;
  });

test.describe('in a browser tab', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('Settings has no App Icon Count, and the page registers no worker', async ({ page }) => {
    await page.addInitScript(installedApp, { standalone: false });
    await serve(page, school());
    await signIn(page);
    await settings(page);
    await expect(page.locator('.sp-set')).toBeVisible();
    await expect(theSwitch(page)).toHaveCount(0);
    await expect(page.locator('.sp-set')).not.toContainText('App Icon Count');
    expect(await registeredScope(page)).toBe(null);
  });
});

for (const width of [320, 390, 430]) {
  for (const wide of [false, true]) {
    test.describe(`the installed app, ${width} wide${wide ? ', wide font' : ''}`, () => {
      test.use({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true });

      test('the switch asks, turns on, and puts what is new on the icon', async ({ page }) => {
        const errors = [];
        page.on('pageerror', e => errors.push(String(e)));
        await page.addInitScript(installedApp, { answer: 'granted' });
        await serve(page, school());
        await signIn(page);
        if (wide) await page.addStyleTag({ content: WIDE_FONT });
        await settings(page);
        const sw = theSwitch(page);
        await expect(sw).toBeVisible();
        await expect(sw).toHaveAttribute('role', 'switch');
        await expect(sw).toHaveAttribute('aria-checked', 'false');
        await expect(sw).toHaveText('App Icon Count');
        await expect(page.locator('#sp-set-badge-hint')).toHaveText(
          'Shows how much is new for you on your home-screen icon each time you open FullVision.',
        );
        // Its words and its switch side by side, inside the sheet.
        const box = await page.evaluate(() => {
          const b = document.querySelector('.sp-set [data-act="icon-count"]');
          const words = b.querySelector('span').getBoundingClientRect();
          const track = b.querySelector('.sp-set-track').getBoundingClientRect();
          const sheet = document.querySelector('.sp-set').getBoundingClientRect();
          return {
            apart: words.right <= track.left,
            inside: track.right <= sheet.right && b.scrollWidth <= b.clientWidth,
          };
        });
        expect(box).toEqual({ apart: true, inside: true });
        await fits(page);
        await named(page);
        expect(await page.evaluate(() => window.__asked)).toBe(0);
        await sw.click();
        await expect(sw).toHaveAttribute('aria-checked', 'true');
        expect(await page.evaluate(() => window.__asked)).toBe(1);
        await expect(page.locator('.sp-set')).toBeVisible();
        const n = await shown(page);
        expect(n).toBeGreaterThan(0);
        await expect.poll(() => lastOnIcon(page)).toBe(n);
        // No worker: a student's number is set by the open page, never pushed.
        expect(await registeredScope(page)).toBe(null);
        expect(errors).toEqual([]);
      });
    });
  }
}

test.describe('the installed app, the permission already given', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('a new sign-in: the switch is On and the number is on the icon, nothing asked', async ({ page }) => {
    await page.addInitScript(installedApp, { permission: 'granted' });
    await serve(page, school());
    await signIn(page);
    const n = await shown(page);
    expect(n).toBeGreaterThan(0);
    await expect.poll(() => lastOnIcon(page)).toBe(n);
    await settings(page);
    await expect(theSwitch(page)).toHaveAttribute('aria-checked', 'true');
    expect(await page.evaluate(() => window.__asked)).toBe(0);
    // Off is kept for this session: a reload keeps it off, and the icon has no number.
    await theSwitch(page).click();
    await expect(theSwitch(page)).toHaveAttribute('aria-checked', 'false');
    await expect.poll(() => lastOnIcon(page)).toBe('clear');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Assignments' })).toBeAttached();
    await settings(page);
    await expect(theSwitch(page)).toHaveAttribute('aria-checked', 'false');
  });
});

test.describe('the installed app, refused', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('stays off and says where notifications are turned on', async ({ page }) => {
    await page.addInitScript(installedApp, { answer: 'denied' });
    await serve(page, school());
    await signIn(page);
    await settings(page);
    await theSwitch(page).click();
    await expect(theSwitch(page)).toHaveAttribute('aria-checked', 'false');
    await expect(page.locator('.sp-set-badge-line')).toHaveText(
      "Notifications are off for FullVision in your phone's Settings.",
    );
    expect(await page.evaluate(() => window.__icon.filter(n => n !== 'clear'))).toEqual([]);
  });
});

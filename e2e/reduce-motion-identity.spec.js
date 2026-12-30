/**
 * With Reduce Motion off, the phone app and the student page move exactly as they did before Reduce Motion learned to fade
 * (Colin, Dec 5 2026: reduced motion fades; everything else is untouched;
 * docs/decisions/2026-12-05-reduce-motion-fades.md). The fingerprint in e2e/fixtures/reduce-motion-off.json was taken
 * from the code before that change: every element's computed transition and animation, and, for a tab opened, each
 * animation's timing and its look at five points along it. Any difference fails. Retaken once on purpose, Dec 6 2026, for
 * one line: the student page's redesigned tab bar (#2408) gives the lit tab a 0.22 s transform transition in place of the
 * 100 ms scale.
 *
 * To take it again: FV_WRITE_FP=1 npx playwright test reduce-motion-identity.spec, then prettier --write the fixture.
 * FV_SLOW=4 runs it with the CPU slowed four times (Chromium), as GitHub's runners are.
 */
import { test } from '@playwright/test';
import { dumpStyles, fresh, opened, sameAsKept } from './motion-fingerprint.js';

test.use({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', reducedMotion: 'no-preference' });

const got = {};
const record = (k, v) => {
  got[k] = v;
};

async function phone(browser) {
  const page = await fresh(browser, { width: 393, height: 852 });
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await page.waitForTimeout(1500);
  record('phone styles', await page.evaluate(dumpStyles));
  const tabs = page.locator('.m-tab-bar [data-tab], .m-tabbar [data-tab], nav [data-tab]');
  if ((await tabs.count()) > 1) record('phone tab', await opened(page, () => tabs.nth(1).click()));
  await page.context().close();
}

async function student(browser) {
  const page = await fresh(browser, { width: 1440, height: 900 });
  await page.goto('/s/#demo-card-send');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('1234567');
  await page.getByRole('button', { name: 'Yes' }).click();
  const tab = id =>
    page
      .locator('.sp-tab[data-tab="' + id + '"]')
      .locator('visible=true')
      .first();
  await tab('assignments').click();
  await page.locator('.sp-deck .sp-piece').first().waitFor();
  await page.waitForTimeout(1200);
  record('student styles', await page.evaluate(dumpStyles));
  record('student tab', await opened(page, () => tab('learning').click()));
  await page.context().close();
}

test('Reduce Motion off: the same as the fingerprint taken before the change', async ({ browser }) => {
  test.setTimeout(180_000);
  await phone(browser);
  await student(browser);
  sameAsKept(got, 'reduce-motion-off.json');
});

import { test, expect } from '@playwright/test';
import { findLowContrastText } from './contrast-check.js';
import { fakeStudentSubmit, id, sampleCard, samplePage } from '../tests/helpers/fake-student-submit.js';
import { TODAY, serve, signIn } from './student-card-fake.js';
import { appBooted } from './app-booted.js';

/* Small text is readable on the phone app and the student page: every visible text element under 18 px has at least
   4.5:1 contrast against its background, in light and dark mode (design fixes PR A, 2026-10-19). Blue text uses --link;
   --active is for fills, focus rings, selected states and icons. Section and competency colours drawn as text go through
   tintText().

   Left out on purpose: level colours (--score-*), as text or as a fill under white text (Colin, 2026-10-19). White text on
   a solid --active fill is not left out: filled buttons and chosen pills use --active-fill (5.57:1 light, 6.51:1 dark). A
   level fill is exempt only on the elements that draw one (fillSelectors), never by its colour value. */

async function enterDemo(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await appBooted(page);
}

async function expectReadable(page) {
  // Let fades and other finite transitions settle first.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter(a => a.effect?.getComputedTiming().iterations !== Infinity)
        .map(a => a.finished.catch(() => {})),
    ),
  );
  const failures = await findLowContrastText(page);
  expect(failures, JSON.stringify(failures, null, 1)).toEqual([]);
}

for (const colorScheme of ['light', 'dark']) {
  test.describe(`Text contrast, ${colorScheme} mode`, () => {
    test.use({ colorScheme });

    test('phone Observe', async ({ page }) => {
      await enterDemo(page);
      await page.locator('.m-tab-item[data-tab="observe"]').click();
      await expect(page.locator('.m-obs-card').first()).toBeVisible();
      await expectReadable(page);
    });

    // The phone's Bulletins tab (B1f): the feed with its blue Post a Photo, Write a Bulletin, and a delete's red confirm.
    test('phone Bulletins: the feed, Write a Bulletin and the confirm', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await enterDemo(page);
      await page.locator('.m-tab-item[data-tab="bulletins"]').click();
      await expect(page.locator('.m-bubble-item').first()).toBeVisible();
      await expectReadable(page);
      await page.locator('[data-m-bulletin="write"]').click();
      await expect(page.locator('#m-bulletin-write')).toBeVisible();
      await page.waitForTimeout(400);
      await expectReadable(page);
      await page.locator('#m-bulletin-write [data-m-bulletin="close"]').click();
      await expect(page.locator('#m-sheet-container .m-sheet')).toHaveCount(0);
      await page.locator('.m-bulletin-seen').first().click();
      await page.locator('#m-bulletin-seen-sheet [data-m-bulletin="delete"]').click();
      await expect(page.locator('.m-bulletin-confirm-ok')).toBeVisible();
      await page.waitForTimeout(400);
      await expectReadable(page);
    });
  });
}

/* The student page's Settings sheet (the gear): its buttons, the Text Size
   choices and the class rows, with a second class added so Switch Class shows.
   The student page has no dark mode, so it is checked once. */
test.describe('Text contrast, the student Settings sheet', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('Settings open, and Switch Class with two classes', async ({ page }) => {
    const HUM = id(3);
    const base = samplePage(TODAY);
    const humanities = sampleCard(TODAY, {
      code: 'K7M4QX2P',
      enrollment: HUM,
      course: { name: 'Humanities 8', block: 'A' },
      page: Object.assign(base, {
        student: { enrollment_id: HUM, first_name: 'Cece' },
        course: Object.assign({}, base.course, { name: 'Humanities 8', block: 'A' }),
        assessments: [Object.assign({}, base.assessments[0], { id: id(90), title: 'Medieval Europe Map' })],
      }),
    });
    await serve(page, fakeStudentSubmit({ cards: [sampleCard(TODAY), humanities] }));
    await signIn(page);
    const gear = page.getByRole('button', { name: 'Settings' });
    await gear.click();
    const sheet = page.getByRole('dialog', { name: 'Settings' });
    await expect(sheet).toBeVisible();
    await page.waitForTimeout(400);
    await expectReadable(page);
    await sheet.getByRole('button', { name: 'Add Card' }).click();
    await page.getByLabel('Card Code').fill('K7M4-QX2P');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByLabel('Student Number').fill('0123456');
    await page.getByRole('button', { name: 'Yes' }).click();
    await expect(page.locator('.sp-head-class')).toHaveText('Humanities 8Block A');
    await gear.click();
    await expect(sheet.getByRole('heading', { name: 'Switch Class' })).toBeVisible();
    await page.waitForTimeout(400);
    await expectReadable(page);
  });
});

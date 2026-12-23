/**
 * The student's page in a browser, against the live server (e2e-real/student/): the real /s/ page, served by
 * dev-local with the real Supabase address, asking the real student-submit function. Each student gets a browser
 * context of their own, a phone, so nothing of the teacher's sign-in is shared with them. The selectors are the
 * fake-server specs' (e2e/student-card-fake.js, e2e/student-hand-in-cards.spec.js), so a page that looks right
 * there and does not work here fails here.
 */
import { test as base, expect } from '@playwright/test';
import { resolve } from 'node:path';
import { signIn, waitForDashboard } from './auth.js';
import { cleanupTestCourses, openClass } from './course.js';

export { expect };

const ENV_OK = !!(
  process.env.TEST_USER_EMAIL &&
  process.env.TEST_USER_PASSWORD &&
  process.env.SUPABASE_URL &&
  process.env.SUPABASE_KEY
);

/**
 * The test for a student-page spec. `page` is the teacher, signed in, with no test classes left before or after the
 * test. `openStudent(card, first)` opens the student's page in a browser of its own (openStudentPage), closed when
 * the test ends.
 */
export const test = base.extend({
  teacher: [
    async ({ page }, use, testInfo) => {
      testInfo.skip(
        !ENV_OK,
        'Live student-page tests need SUPABASE_URL, SUPABASE_KEY and TEST_USER_* (e2e-real/README.md)',
      );
      await signIn(page);
      await cleanupTestCourses(page);
      await use(page);
      await cleanupTestCourses(page);
    },
    { auto: true },
  ],
  openStudent: async ({ browser, baseURL }, use) => {
    const opened = [];
    await use(async (card, first) => {
      const s = await openStudentPage(browser, baseURL, card, first);
      opened.push(s);
      return s;
    });
    for (const s of opened) await s.context.close();
  },
});

/**
 * The teacher's page read afresh, as a teacher opening the app again sees the class: the class, then its student
 * work and feedback, as a screen that shows them reads them (refreshStudentWork, which also reads the feedback).
 */
export async function teacherReload(page, courseId) {
  await page.reload();
  await waitForDashboard(page);
  await openClass(page, courseId);
  await page.evaluate(async cid => {
    await window.refreshStudentWork(cid, { force: true, anyway: true });
    await window.refreshCourseFeedback(cid, { force: true });
  }, courseId);
}

export const PHONE = { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true };
// A small real JPEG (8 KB): the page shrinks it, uploads it and its thumbnail, and the function checks both.
export const PHOTO = resolve('assets/sample-work/cell-lab-cece-1-thumb.jpg');

/**
 * A student opens their page with a printed card: the code typed into the start screen, Open, then the card's
 * password on Is This You?. Resolves { page, context, errors }, on Assignments. `errors` collects the page's
 * uncaught errors and console errors (the Content Security Policy's refusals among them).
 */
export async function openStudentPage(browser, baseURL, card, first) {
  const context = await browser.newContext({ ...PHONE, baseURL });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/s/');
  await page.getByLabel('Type the code on your card').fill(card.code);
  await page.getByRole('button', { name: 'Open' }).click();
  await expect(page.getByRole('heading', { name: `Is this you, ${first}?` })).toBeVisible();
  await page.getByLabel('Password').fill(card.password);
  await page.getByRole('button', { name: 'Yes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Assignments' })).toBeAttached();
  return { page, context, errors };
}

/** The piece's card on Assignments, in To Do or Coming Up, whichever holds it (the other one is tried in turn). */
export async function pieceCard(page, title) {
  const card = page.locator('.sp-deck > .sp-piece', { hasText: title }).locator('visible=true');
  await expect(page.locator('.sp-segment').first()).toBeVisible();
  await expect(async () => {
    if (!(await card.count())) await page.locator('.sp-segment[aria-pressed="false"]').first().click();
    await expect(card).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
  return card;
}

/** A tab of the phone's tab bar: assignments, learning (My Learning) or questionnaires (Reflect). */
export async function openTab(page, tab) {
  await page.locator(`.sp-tabs-bottom [data-tab="${tab}"]`).click();
  await expect(page.locator(`.sp-tabs-bottom [data-tab="${tab}"][aria-current="page"]`)).toBeVisible();
}

/**
 * Check and Hand In with one photo, from the piece's card (`button` is Hand In Work or Hand In Revision),
 * through to Handed In and back to Assignments.
 */
export async function handInPhoto(page, title, button = 'Hand In Work') {
  const card = await pieceCard(page, title);
  await card.getByRole('button', { name: button }).click();
  await expect(page.getByRole('heading', { name: 'Check and Hand In' })).toBeVisible();
  await page.locator('input.sp-send-input:not([capture])').setInputFiles(PHOTO);
  await page.getByRole('button', { name: 'Hand In', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Handed In' })).toBeVisible();
  await page.getByRole('button', { name: /^Back to/ }).click();
}

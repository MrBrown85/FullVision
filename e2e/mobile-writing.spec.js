/**
 * A student's writing and the teacher's comments on the phone's grading card (Write Your Work, W8;
 * teacher-mobile/grade-writing.js), in Demo Mode with the build flag studentWriting on: Fatima's KMT & States of
 * Matter Lab report (shared/seed-data.js), with two comments saved as the desktop grader saves them. The card
 * shows the writing before any photos, each commented passage tinted and numbered and each comment under its
 * paragraph; its line says Writing. Read-only. At 375 × 812, and in a wide font.
 */
import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

const KMT = 'sci8a4';
const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

async function openCard(page, { flag = true, wide = false } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  if (flag) await page.addInitScript(() => localStorage.setItem('fv-build-studentWriting', '1'));
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await page.waitForFunction(() => getAssessments('sci8').some(a => a.id === 'sci8a4'));
  await page.evaluate(async flag => {
    const cid = getActiveCourse();
    setStudentPageSwitch(cid, true, 'on_return');
    const work = getCourseSubmissions(cid);
    work.course.send_work = true;
    saveDemoStudentWork(cid, work);
    if (!flag) return;
    // Two comments on Fatima's report, saved as the desktop grader saves them.
    const sub = getStudentSubmission(cid, 'st8', 'sci8a4');
    const plain = WritingModel.plainText(sub.writing.body);
    const at = s => WritingModel.toCodePoints(plain, plain.indexOf(s));
    const q = 'What happens to the temperature of water while it melts and boils?';
    const c = 'The temperature stayed at';
    const list = [
      {
        id: 'a',
        start: at(q),
        end: at(q) + q.length,
        text: 'Your question was testable and you kept the other variables the same.',
      },
      {
        id: 'b',
        start: at(c),
        end: at(c) + c.length,
        text: 'You stated your result clearly and used the science words correctly.',
      },
    ];
    await saveWritingComments(cid, sub, list, 0, 'k-phone-1', WritingModel.charCount(sub.writing.body));
  }, flag);
  await page.reload();
  await expect(page.locator('.m-card-stack-item').first()).toBeVisible();
  if (wide) await page.addStyleTag({ content: WIDE });
  await page.locator('.m-tab-item[data-tab="grade"]').click();
  await page.locator('.m-seg-btn[data-val="all"]').click();
  await page.locator('#m-grade-list .m-tg-row[data-aid="' + KMT + '"]').click();
  await expect(page.locator('#m-screen-grade-swiper')).toBeVisible();
  // Fatima's card, brought on screen.
  await page.evaluate(() => {
    const swiper = document.querySelector('.m-swiper');
    const cards = [...swiper.children];
    const i = cards.findIndex(c => c.querySelector('.m-work[data-sid="st8"]'));
    swiper.scrollLeft = i * swiper.clientWidth;
  });
  const card = page.locator('.m-swiper-card', { has: page.locator('.m-work[data-sid="st8"]') });
  return { card, errors };
}

test('the card shows the writing, its comments under their paragraphs, and says Writing', async ({ page }) => {
  const { card, errors } = await openCard(page);
  const sheet = card.getByRole('article', { name: 'Writing' });
  await expect(sheet.locator('h1')).toHaveText('Heating and Cooling Curves of Water');
  await expect(sheet.locator('.wc-num')).toHaveText(['1', '2']);
  const notes = sheet.locator('.m-wr-c');
  await expect(notes.locator('.m-wr-c-text')).toHaveText([
    'Your question was testable and you kept the other variables the same.',
    'You stated your result clearly and used the science words correctly.',
  ]);
  await expect(notes.first()).toHaveAccessibleName('Comment 1');
  // Under its paragraph.
  expect(await notes.evaluateAll(ns => ns.map(n => n.previousElementSibling.tagName))).toEqual(['P', 'P']);
  // Read-only: nothing to type into, and no Mark Up on writing alone.
  await expect(sheet.locator('[contenteditable="true"], textarea')).toHaveCount(0);
  await expect(card.locator('[data-action="m-markup-open"]')).toHaveCount(0);
  if (process.env.FV_SHOTS) {
    await card.evaluate(c => (c.scrollTop = 0));
    await page.screenshot({ path: process.env.FV_SHOTS + '/w8-phone-card.png' });
  }
  // Nothing runs past the screen.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('in a wide font, the writing, its table and its comments fit the card', async ({ page }) => {
  const { card } = await openCard(page, { wide: true });
  await expect(card.locator('.m-wr-c').first()).toBeVisible();
  const over = await card.evaluate(c =>
    [...c.querySelectorAll('.m-wr-sheet, .m-wr-c, .m-wr-sheet td')].some(el => el.scrollWidth > el.clientWidth + 1),
  );
  expect(over).toBe(false);
});

test('with the build flag off, the card has no writing', async ({ page }) => {
  await openCard(page, { flag: false });
  await expect(page.locator('.m-wr')).toHaveCount(0);
});

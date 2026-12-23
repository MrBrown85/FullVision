/**
 * A student's writing and the teacher's comments on the phone's grading card (Write Your Work, W8;
 * teacher-mobile/grade-writing.ts), in Demo Mode with the build flag studentWriting on: Fatima's KMT & States of
 * Matter Lab report (shared/seed-data.js), with two comments saved as the desktop grader saves them. The card
 * shows the writing before any photos, each commented passage tinted and numbered and each comment under its
 * paragraph; its line says Writing. Read-only. At 375 × 812, and in a wide font.
 */
import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

const KMT = 'sci8a4';
const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

// Fatima (st8), st11 (a second report) and st12 (an older Word file) in one group with st10, who sent nothing and is
// graded separately.
function sendAsGroup() {
  const cid = getActiveCourse();
  const work = getCourseSubmissions(cid);
  const fatima = work.submissions.find(s => s.id === 'demo-sub-st8-sci8a4');
  const kept = { ...fatima, id: 'kept-st12', enrollment_id: 'st12', writing: null, kept: { kind: 'doc', bytes: 9 } };
  work.submissions = work.submissions.filter(
    s => s.assessment_id !== 'sci8a4' || !['st10', 'st11', 'st12'].includes(s.enrollment_id),
  );
  work.submissions.push(kept, { ...fatima, id: 'second-st11', enrollment_id: 'st11' });
  work.assessments.find(a => a.id === 'sci8a4').group_work = 'group';
  saveDemoStudentWork(cid, work);
  const list = getAssessments(cid);
  Object.assign(
    list.find(a => a.id === 'sci8a4'),
    { collaboration: 'group', groups: [['st8', 'st10', 'st11', 'st12']] },
  );
  saveAssessments(cid, list);
  Grader.gradeSeparately(cid, 'sci8a4', 'st10');
}

async function openCard(page, { flag = true, wide = false, group = false } = {}) {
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
  if (group) await page.evaluate(sendAsGroup);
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

// The words of the writing `text` begins, tapped where its first letter is.
async function tapWords(page, card, text) {
  const at = await card.locator('.m-wr-sheet').evaluate((sheet, text) => {
    const walk = document.createTreeWalker(sheet, 4);
    for (let t = walk.nextNode(); t; t = walk.nextNode()) {
      const i = t.data.indexOf(text);
      if (i >= 0) {
        t.parentElement.scrollIntoView({ block: 'center' });
        const r = document.createRange();
        r.setStart(t, i + 1);
        r.setEnd(t, i + 2);
        const b = r.getBoundingClientRect();
        return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
      }
    }
    throw new Error('not found: ' + text);
  }, text);
  await page.mouse.click(at.x, at.y);
}

const kept = page =>
  page.evaluate(() => JSON.parse(localStorage.getItem('gb-student-writing-sci8') || '{}')['demo-sub-st8-sci8a4']);

test('a tap on a sentence, Comment, words, Comment: pinned and saved; a tap on it edits or deletes it', async ({
  page,
}) => {
  const { card, errors } = await openCard(page);
  await expect(card.locator('.m-wr-sheet .wc-num')).toHaveCount(2);
  await tapWords(page, card, 'The energy was going');
  const btn = card.locator('.m-wr-comment-btn');
  await expect(btn).toBeVisible();
  await expect(card.locator('.m-wr-hover').first()).toBeVisible();
  if (process.env.FV_SHOTS) await page.screenshot({ path: process.env.FV_SHOTS + '/w10-offer.png' });
  await btn.click();
  const sheet = page.locator('#m-sheet-container .m-wc-sheet');
  if (process.env.FV_SHOTS) {
    await page.waitForTimeout(400);
    await page.screenshot({ path: process.env.FV_SHOTS + '/w10-sheet.png' });
  }
  await expect(sheet.getByRole('heading', { name: 'Comment 3' })).toBeVisible();
  await expect(sheet.locator('.m-wc-quote')).toHaveText(
    'The energy was going into breaking the attractions between the particles, not into making them move faster.',
  );
  await sheet.locator('#m-wc-text').fill('Good link to the particles.');
  await sheet.getByRole('button', { name: 'Comment', exact: true }).click();
  await expect(card.locator('.m-wr-c')).toHaveCount(3);
  await expect(card.locator('.m-wr-c').nth(2).locator('.m-wr-c-text')).toHaveText('Good link to the particles.');
  expect((await kept(page)).rev).toBe(2);

  // A tap on the comment: its sheet, Save and Delete.
  await card.locator('.m-wr-c').nth(2).click();
  await expect(sheet.getByRole('heading', { name: 'Comment 3' })).toBeVisible();
  await expect(sheet.locator('#m-wc-text')).toHaveValue('Good link to the particles.');
  await sheet.locator('#m-wc-text').fill('Good link to the particles, Fatima.');
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(card.locator('.m-wr-c').nth(2).locator('.m-wr-c-text')).toHaveText(
    'Good link to the particles, Fatima.',
  );
  await card.locator('.m-wr-c').nth(2).click();
  await sheet.getByRole('button', { name: 'Delete Comment' }).click();
  await expect(card.locator('.m-wr-c')).toHaveCount(2);
  expect((await kept(page)).comments).toHaveLength(2);
  expect(errors).toEqual([]);
});

test('From the Bank fills the field to edit; Cancel keeps nothing', async ({ page }) => {
  const { card } = await openCard(page);
  await tapWords(page, card, 'Heating and Cooling');
  await card.locator('.m-wr-comment-btn').click();
  const sheet = page.locator('#m-sheet-container .m-wc-sheet');
  await sheet.getByRole('button', { name: 'From the Bank' }).click();
  const item = sheet.locator('.m-wc-bank-item', { hasText: 'Your table is clear.' });
  await item.click();
  await expect(sheet.locator('#m-wc-text')).toHaveValue(
    'Your table is clear. Describe the main pattern in a sentence.',
  );
  await sheet.getByRole('button', { name: 'Cancel' }).click();
  await expect(card.locator('.m-wr-c')).toHaveCount(2);
  expect((await kept(page)).rev).toBe(1);
});

test('in a wide font, the comment sheet fits', async ({ page }) => {
  const { card } = await openCard(page, { wide: true });
  await card.locator('.m-wr-c').first().click();
  const sheet = page.locator('#m-sheet-container .m-wc-sheet');
  await expect(sheet).toBeVisible();
  const over = await sheet.evaluate(s =>
    [s, ...s.querySelectorAll('button, textarea, .m-wc-quote')].some(el => el.scrollWidth > el.clientWidth + 1),
  );
  expect(over).toBe(false);
});

test('a group’s writing and kept file show on every card of the group; a comment is saved on the writer’s own', async ({
  page,
}) => {
  const { errors } = await openCard(page, { group: true });
  const cards = page.locator('.m-swiper-card', { has: page.locator('.m-wr[data-sid="st8"]') });
  await expect(cards).toHaveCount(2); // the group's, and st10's, who is graded separately
  for (const card of await cards.all()) {
    await expect(card.locator('.m-wr h1')).toHaveCount(2);
    await expect(card.locator('.m-wr-by')).toHaveText([/^Fatima .*’s Writing$/, /’s Writing$/]);
    await expect(card.locator('[data-kept-sub="kept-st12"]')).toHaveText('Download the Word File');
    await expect(card.locator('.m-wr[data-sid="st8"] .m-wr-c')).toHaveCount(2);
    await expect(card.locator('.m-wr[data-sid="st11"] .m-wr-c')).toHaveCount(0);
  }
  // From st10's card, Fatima's first comment changed: it is hers, and the group's card shows it too.
  await cards.last().evaluate(c => c.scrollIntoView());
  await cards.last().locator('.m-wr[data-sid="st8"] .m-wr-c').first().click();
  const sheet = page.locator('#m-sheet-container .m-wc-sheet');
  await sheet.locator('#m-wc-text').fill('A fair test.');
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  for (const card of await cards.all())
    await expect(card.locator('.m-wr[data-sid="st8"] .m-wr-c-text').first()).toHaveText('A fair test.');
  expect((await kept(page)).comments.map(c => c.text)).toContain('A fair test.');
  expect(errors).toEqual([]);
});

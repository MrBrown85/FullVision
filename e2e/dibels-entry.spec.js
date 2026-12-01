import { test, expect } from '@playwright/test';
import { mockAuth, seedCourse, seedStudents, gotoApp, TEST_COURSE } from './helpers.js';
import { cardMenuItem } from './card-menu.js';

// A DIBELS 8 benchmark records each window's raw reading scores. The whole
// class goes in a table; one student goes in the grade editor's card. The
// levels follow the Grade 8 cut points, and no grade is shown.
const ASSESSMENT = {
  id: 'assess-dibels',
  title: 'DIBELS 8 Benchmark',
  date: '2026-10-03',
  type: 'formative',
  tagIds: [],
  scoreMode: 'dibels',
  maxPoints: 0,
  weight: 1,
  collaboration: 'individual',
  created: new Date('2026-10-03').toISOString(),
};

// The table and the card open on the window of today's date (Aug–Nov
// Beginning, Dec–Mar Middle, Apr–Jul End: `dibelsPeriodFor`), and the cut
// points differ by window. These tests enter Beginning of Year scores, so
// the page's clock starts in October; they failed on the real clock from
// Dec 1, when the page rightly opened on Middle of Year.
async function seed(page) {
  await page.clock.install({ time: new Date('2026-10-15T09:00:00-07:00') });
  await mockAuth(page);
  await seedCourse(page);
  await seedStudents(page);
  await page.addInitScript(
    ({ assessment, cid }) => {
      localStorage.setItem('gb-assessments-' + cid, JSON.stringify([assessment]));
    },
    { assessment: ASSESSMENT, cid: TEST_COURSE.id },
  );
}

const saved = (page, sid, period) =>
  page.evaluate(({ cid, sid, period }) => getDibelsScore(cid, sid, 'assess-dibels', period), {
    cid: TEST_COURSE.id,
    sid,
    period,
  });

test('the whole class enters scores in a table that works out the levels', async ({ page }) => {
  await seed(page);
  await gotoApp(page, '/assignments');
  const card = page.locator('#ac-assess-dibels');
  if (!(await card.evaluate(el => el.classList.contains('open')))) await card.locator('.assess-title').click();

  const row = card.locator('.dbl-row[data-status-student="stu-001"]');
  await row.locator('.dbl-input[data-field="orfWrc"]').fill('147');
  await page.keyboard.press('Tab');
  await expect(row.locator('.dbl-input[data-field="orfErrors"]')).toBeFocused();
  await page.keyboard.type('2');
  await page.keyboard.press('Tab');
  await page.keyboard.type('21');
  await page.keyboard.press('Tab');
  await page.keyboard.type('3');
  await page.keyboard.press('Tab');

  await expect(row.locator('[data-out="accuracy"]')).toHaveText('98.7%');
  await expect(row.locator('[data-out="orfLevel"]')).toHaveText('Above');
  await expect(row.locator('[data-out="adjusted"]')).toHaveText('19.5');
  await expect(row.locator('[data-out="mazeLevel"]')).toHaveText('Strategic');
  await expect(card.locator('.dbl-summary')).toContainText('1 of');
  expect(await saved(page, 'stu-001', 'boy')).toEqual({
    orfWrc: 147,
    orfErrors: 2,
    mazeCorrect: 21,
    mazeIncorrect: 3,
  });

  // Each window keeps its own scores.
  await card.locator('[data-action="setDibelsPeriod"][data-period="moy"]').click();
  await expect(row.locator('.dbl-input[data-field="orfWrc"]')).toHaveValue('');
});

test('the grade editor shows one student’s card and levels, not a grade', async ({ page }) => {
  await seed(page);
  await gotoApp(page, '/gradebook');
  await page.locator('[data-action="setView"][data-mode="scores"]').click();
  await page.locator('.gb-scores-cell[data-sid="stu-001"][data-aid="assess-dibels"]').click();

  const dialog = page.locator('#grader-overlay');
  await expect(dialog.locator('.dbl-card-wrap')).toHaveCount(1);
  await expect(dialog.locator('.grader-grade')).toBeHidden();
  await dialog.locator('.dbl-input[data-field="orfWrc"]').fill('130');
  await page.keyboard.press('Tab');
  await expect(dialog.locator('.dbl-input[data-field="orfErrors"]')).toBeFocused();
  await expect(dialog.locator('[data-out="orfLevel"]')).toHaveText('Core');
  await expect(dialog.locator('.grader-dibels-levels')).toContainText('Core');
  expect((await saved(page, 'stu-001', 'boy')).orfWrc).toBe(130);

  await dialog.locator('[data-grader="close"], .grader-done').first().click();
  await expect(page.locator('.gb-scores-cell[data-sid="stu-001"][data-aid="assess-dibels"]')).toContainText('Core');
});

// DIBELS is offered by the class's linked courses: Social Studies 8 and any
// English Language Arts course (docs/DECISIONS.md, 2026-11-02).
async function linkCourses(page, tags) {
  await page.addInitScript(
    ({ cid, tags }) => {
      const courses = JSON.parse(localStorage.getItem('gb-courses'));
      courses[cid].curriculumTags = tags;
      localStorage.setItem('gb-courses', JSON.stringify(courses));
    },
    { cid: TEST_COURSE.id, tags },
  );
}
const dibelsCard = page => page.locator('#new-assess-form [data-action="setScoreMode"][data-mode="dibels"]');

test.describe('who is offered DIBELS', () => {
  test.beforeEach(async ({ page }) => {
    await mockAuth(page);
    await seedCourse(page);
    await seedStudents(page);
  });

  // Which classes qualify (SS8, ES12, every ELA course...) is pinned in
  // tests/dibels-offered.test.js; one class here proves the form follows it.
  test('a Humanities 8 class has the DIBELS card', async ({ page }) => {
    await linkCourses(page, ['ELA8', 'SS8']);
    await gotoApp(page, '/assignments');
    await page.locator('[data-action="showNewForm"]').first().click();
    await expect(dibelsCard(page)).toHaveCount(1);
  });

  test('a Science 8 class has no DIBELS card', async ({ page }) => {
    await gotoApp(page, '/assignments');
    await page.locator('[data-action="showNewForm"]').first().click();
    await expect(page.locator('#new-assess-form [data-action="setScoreMode"][data-mode="points"]')).toHaveCount(1);
    await expect(dibelsCard(page)).toHaveCount(0);
  });

  test('DIBELS work a class already has keeps its card when edited', async ({ page }) => {
    await page.addInitScript(
      ({ assessment, cid }) => {
        localStorage.setItem('gb-assessments-' + cid, JSON.stringify([assessment]));
      },
      { assessment: ASSESSMENT, cid: TEST_COURSE.id },
    );
    await gotoApp(page, '/assignments');
    // A closed card shows its buttons on hover.
    await page.locator('#ac-assess-dibels .assess-header').first().hover();
    await (await cardMenuItem(page.locator('#ac-assess-dibels'), 'editAssess')).click();
    await expect(dibelsCard(page)).toHaveAttribute('aria-checked', 'true');
  });
});

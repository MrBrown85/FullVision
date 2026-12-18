import { test, expect } from '@playwright/test';
import { mockAuth, seedCourse, seedStudents, gotoApp, TEST_COURSE } from './helpers.js';

// A points box in the grader (the gradebook's dialog and the Assignments
// page for one student) and in the class list: a typo never deletes the
// saved score, only a blank box clears; Escape puts the saved score back
// and leaves the box, and a second Escape closes the dialog; the box is
// focused with its text selected when it opens, and Enter moves to the next
// student's box.
const CID = TEST_COURSE.id;
const POINTS = {
  id: 'assess-pk',
  title: 'Points Quiz',
  date: '2026-03-21',
  type: 'summative',
  tagIds: ['QAP'],
  evidenceType: '',
  notes: '',
  coreCompetencyIds: [],
  rubricId: '',
  scoreMode: 'points',
  maxPoints: 10,
  weight: 1,
  dueDate: '',
  collaboration: 'individual',
  moduleId: '',
  pairs: [],
  groups: [],
  excludedStudents: [],
  created: new Date('2026-03-21').toISOString(),
};

async function setup(page, route) {
  await mockAuth(page);
  await seedCourse(page);
  await seedStudents(page);
  await page.addInitScript(({ list, cid }) => localStorage.setItem('gb-assessments-' + cid, JSON.stringify(list)), {
    list: [POINTS],
    cid: CID,
  });
  await gotoApp(page, route);
  await page.evaluate(cid => {
    setPointsScore(cid, 'stu-001', 'assess-pk', 6);
    setPointsScore(cid, 'stu-002', 'assess-pk', 8);
  }, CID);
}
const saved = (page, sid) => page.evaluate(({ cid, sid }) => getPointsScore(cid, sid, 'assess-pk'), { cid: CID, sid });

async function openDialog(page, sid) {
  await page.evaluate(() => window.Router.navigate('/gradebook'));
  await page.locator('[data-action="setView"][data-mode="scores"]').click();
  await page.locator('.gb-scores-cell[data-sid="' + sid + '"][data-aid="assess-pk"]').click();
  return page.locator('#grader-overlay .grader-dialog');
}

test('dialog: a typo puts the saved points back; a blank box clears', async ({ page }) => {
  await setup(page, '/dashboard');
  const dialog = await openDialog(page, 'stu-001');
  const input = dialog.locator('.grdp-input');
  await input.fill('abc');
  await dialog.locator('.grader-done').click();
  await expect(page.locator('#grader-overlay')).toHaveCount(0);
  expect(await saved(page, 'stu-001')).toBe(6);

  await page.locator('.gb-scores-cell[data-sid="stu-001"][data-aid="assess-pk"]').click();
  await page.locator('#grader-overlay .grdp-input').fill('');
  await page.locator('#grader-overlay .grader-done').click();
  expect(await saved(page, 'stu-001')).toBeNull();
});

test('dialog: Escape puts back the saved points, a second Escape closes', async ({ page }) => {
  await setup(page, '/dashboard');
  const dialog = await openDialog(page, 'stu-001');
  const input = dialog.locator('.grdp-input');
  // Opens focused with the score selected, ready to type over.
  await expect(input).toBeFocused();
  expect(await input.evaluate(el => [el.selectionStart, el.selectionEnd])).toEqual([0, 1]);
  await page.keyboard.type('1');
  await page.keyboard.press('Escape');
  await expect(input).toHaveValue('6');
  await expect(input).not.toBeFocused();
  await expect(page.locator('#grader-overlay')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('#grader-overlay')).toHaveCount(0);
  expect(await saved(page, 'stu-001')).toBe(6);
});

test('dialog: Enter saves and moves to the next student with the box selected', async ({ page }) => {
  await setup(page, '/dashboard');
  const dialog = await openDialog(page, 'stu-001');
  const input = dialog.locator('.grdp-input');
  await input.fill('7');
  await input.press('Enter');
  await expect(dialog.locator('.grader-student')).toContainText('Bob');
  expect(await saved(page, 'stu-001')).toBe(7);
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('8');
  expect(await input.evaluate(el => [el.selectionStart, el.selectionEnd])).toEqual([0, 1]);
  // Typing replaces the selected score.
  await page.keyboard.type('9');
  await page.keyboard.press('Enter');
  expect(await saved(page, 'stu-002')).toBe(9);
  await expect(dialog.locator('.grader-student')).toContainText('Charlie');
  await expect(input).toBeFocused();
});

test('Assignments focus card: Escape and typos keep the saved points', async ({ page }) => {
  await setup(page, '/dashboard');
  await page.evaluate(() => window.Router.navigate('/assignments'));
  // Assignments loads its rubric scripts the first time it opens, and the student list stays on screen meanwhile:
  // a click on it then is not the page's yet (issue #2115; a 1.5 s wait on rubric-bank.js fails it every time).
  await expect(page.locator('#ac-assess-pk')).toBeVisible();
  await page.locator('#gb-roster-list .student-row[data-sid="stu-001"]').click();
  const input = page.locator('#ac-assess-pk .grader-inline .grdp-input');
  await expect(input).toBeFocused();
  await page.keyboard.type('2');
  await page.keyboard.press('Escape');
  await expect(input).toHaveValue('6');
  await expect(input).not.toBeFocused();
  expect(await saved(page, 'stu-001')).toBe(6);

  await input.fill('x');
  await input.press('Tab');
  await expect(input).toHaveValue('6');
  expect(await saved(page, 'stu-001')).toBe(6);

  await input.fill('5');
  await input.press('Enter');
  expect(await saved(page, 'stu-001')).toBe(5);
  await expect(page.locator('.focus-banner')).toContainText('Bob');
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('8');
});

test('class list: a typo puts the saved points back; a blank box clears', async ({ page }) => {
  await setup(page, '/dashboard');
  await page.evaluate(() => window.Router.navigate('/assignments'));
  const card = page.locator('#ac-assess-pk');
  if (!(await card.evaluate(el => el.classList.contains('open')))) await card.locator('.assess-title').click();
  const input = card.locator('.ldg-row[data-status-student="stu-001"] .ldg-pts-input');
  await input.fill('abc');
  await input.press('Tab');
  await expect(input).toHaveValue('6');
  expect(await saved(page, 'stu-001')).toBe(6);
  await input.fill('');
  await input.press('Tab');
  expect(await saved(page, 'stu-001')).toBeNull();
});

// Grading one student by keyboard: after a level key and → the same
// criterion card has focus for the next student, so 1–4 keeps scoring.
const KF_RUBRIC = {
  id: 'rubric-kf',
  name: 'Lab Rubric',
  criteria: [
    { id: 'crit-a', name: 'Hypothesis', tagIds: ['QAP'], levels: { 4: 'Bold', 3: 'Clear', 2: 'Partly', 1: 'Not yet' } },
    { id: 'crit-b', name: 'Analysis', tagIds: ['PI'], levels: { 4: 'Deep', 3: 'Sound', 2: 'Thin', 1: 'Missing' } },
  ],
};
const KF_ASSESSMENT = {
  id: 'assess-kf',
  title: 'Rubric Lab',
  date: '2026-03-21',
  type: 'summative',
  tagIds: ['QAP', 'PI'],
  evidenceType: '',
  notes: '',
  coreCompetencyIds: [],
  rubricId: 'rubric-kf',
  scoreMode: '',
  maxPoints: 0,
  weight: 1,
  dueDate: '',
  collaboration: 'individual',
  moduleId: '',
  pairs: [],
  groups: [],
  excludedStudents: [],
  created: new Date('2026-03-21').toISOString(),
};

test('the focused criterion card keeps focus on the next student', async ({ page }) => {
  await mockAuth(page);
  await seedCourse(page);
  await seedStudents(page);
  await page.addInitScript(
    ({ rubric, assessment, cid }) => {
      localStorage.setItem('gb-rubrics-' + cid, JSON.stringify([rubric]));
      localStorage.setItem('gb-assessments-' + cid, JSON.stringify([assessment]));
    },
    { rubric: KF_RUBRIC, assessment: KF_ASSESSMENT, cid: TEST_COURSE.id },
  );
  await gotoApp(page, '/assignments');
  await page.locator('#gb-roster-list .student-row[data-sid="stu-001"]').click();
  const crit = page.locator('#ac-assess-kf .grdt-crit[data-critid="crit-b"]');
  await crit.focus();
  await page.keyboard.press('2');
  await expect(crit).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.focus-banner')).toContainText('Bob');
  await expect(crit).toBeFocused();
  await page.keyboard.press('3');
  const levels = await page.evaluate(
    cid =>
      ['stu-001', 'stu-002'].map(sid => {
        var e = (getScores(cid)[sid] || []).find(x => x.assessmentId === 'assess-kf' && x.tagId === 'crit-b');
        return e ? e.score : null;
      }),
    TEST_COURSE.id,
  );
  expect(levels).toEqual([2, 3]);
});

// 155 typed for 15.5 was saved as twice the total, so the student showed 200%; in the gradebook nothing said so
// (Dec 18 2026). Every box now keeps the saved score and says why.
const REFUSED = /^Alice: 45 was not saved\. This is out of 10, and extra credit stops at 20\.$/;

test('gradebook cell: a number over the limit is not saved, and a message says why', async ({ page }) => {
  await setup(page, '/gradebook');
  const cell = page.locator('.gb-scores-cell[data-sid="stu-001"][data-aid="assess-pk"]');
  await page.locator('[data-action="setView"][data-mode="scores"]').click();
  await cell.click({ button: 'right' });
  await page.locator('[data-ctx="editCell"]').click();
  await expect(cell.locator('.gb-scores-input')).toBeFocused();
  await page.keyboard.type('45');
  await page.keyboard.press('Enter');
  await expect(page.locator('#sync-toast')).toHaveText(REFUSED);
  // White words on a dark pill: a plain message had no background of its own.
  await expect(page.locator('#sync-toast')).toHaveCSS('background-color', 'rgb(29, 29, 31)');
  expect(await saved(page, 'stu-001')).toBe(6);
  await expect(cell).toContainText('6');

  // Extra credit within the limit still saves.
  await page.keyboard.press('Escape');
  await cell.click({ button: 'right' });
  await page.locator('[data-ctx="editCell"]').click();
  await page.keyboard.type('12');
  await page.keyboard.press('Enter');
  expect(await saved(page, 'stu-001')).toBe(12);
});

test('dialog and class list: a number over the limit is not saved, and a message says why', async ({ page }) => {
  await setup(page, '/dashboard');
  const dialog = await openDialog(page, 'stu-001');
  const input = dialog.locator('.grdp-input');
  await input.fill('45');
  await input.press('Enter');
  await expect(page.locator('#sync-toast')).toHaveText(REFUSED);
  expect(await saved(page, 'stu-001')).toBe(6);
  await dialog.locator('.grader-done').click();

  await page.evaluate(() => window.Router.navigate('/assignments'));
  const card = page.locator('#ac-assess-pk');
  if (!(await card.evaluate(el => el.classList.contains('open')))) await card.locator('.assess-title').click();
  const row = card.locator('.ldg-row[data-status-student="stu-001"]');
  await row.locator('.ldg-pts-input').fill('45');
  await row.locator('.ldg-pts-input').press('Tab');
  await expect(row.locator('.ldg-pts-input')).toHaveValue('6');
  await expect(row.locator('.gb-pts-live-pct')).toHaveText('60%');
  await expect(page.locator('#sync-toast')).toHaveText(REFUSED);
  expect(await saved(page, 'stu-001')).toBe(6);
});

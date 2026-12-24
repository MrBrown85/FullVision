// Another try at a piece of work, in the new Grader: asked for, taken back, graded and returned. Demo Mode's class.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';
import { card, foot, grader, level, NOOR, openGradebook, openGrader } from './new-grader.js';

const LAB = 'Cell Microscope Lab';

/** Turns the students' page and Send Work on, with grades held until they are returned. */
function withWork() {
  const read = key => JSON.parse(localStorage.getItem(key));
  const keep = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  const config = { student_page_enabled: true, grades_visible: 'on_return' };
  keep('gb-courseconfig-sci8', { ...read('gb-courseconfig-sci8'), ...config });
  const work = read('gb-student-work-sci8');
  keep('gb-student-work-sci8', { ...work, course: { ...work.course, send_work: true } });
}

/** The student sends one page of it again, as their own page would. */
const sendAgain = page =>
  page.evaluate(() => {
    const cid = 'sci8';
    const aid = window.getAssessments(cid).find(each => each.title === 'Cell Microscope Lab').id;
    const { id: sid } = window.getStudents(cid).find(each => each.lastName === 'Al-Rashid');
    const [file] = window.getStudentSubmission(cid, sid, aid).files;
    return window.sendStudentRevision(cid, sid, aid, [file], 'Fixed it.', sid).ok;
  });
const more = async (page, name) => {
  await foot(page).locator('button[aria-haspopup]').last().click();
  await page.getByRole('menuitem', { name }).click();
};

test('asks for another try, takes it back, and grades what comes: the student keeps the first grade until it is returned (R3 R4 R7 R8 R10 R12 R13 R15)', async ({
  page,
}) => {
  await openDemo(page);
  await openGradebook(page, withWork);
  await openGrader(page, NOOR, LAB);
  await page.setViewportSize({ width: 1440, height: 900 });
  const box = page.getByRole('dialog', { name: 'Return for Revision' });
  const ask = async () => {
    await foot(page).getByRole('button', { name: 'Return for Revision' }).click();
    await box.getByLabel('What to Fix').fill('Label the parts.');
    await box.getByRole('button', { name: 'Return for Revision' }).click();
    await expect(box).toHaveCount(0);
    await expect(foot(page)).toContainText('Returned for Revision');
  };
  await ask();
  await more(page, 'Take Back');
  await expect(foot(page)).not.toContainText('Returned for Revision');
  await ask();
  expect(await sendAgain(page)).toBe(true);

  await expect(grader(page).getByRole('region', { name: /^Revision, Sent/ })).toContainText('Label the parts.');
  await expect(foot(page)).toContainText('The revision isn’t graded yet.');
  const first = 'Scientific Inquiry';
  await expect(card(page, first)).toContainText('Was Extending on the');
  await grader(page)
    .getByRole('button', { name: /^First/ })
    .click();
  await expect(grader(page).getByRole('figure')).toHaveCount(2);
  await grader(page).getByRole('button', { name: /^New/ }).click();
  await expect(grader(page).getByRole('figure')).toHaveCount(1);

  await level(page, first, 'Developing').click();
  await expect(foot(page)).toContainText('Noor still sees the grade you returned');
  await foot(page).getByRole('button', { name: 'Return & Next' }).click();
  await grader(page).getByRole('button', { name: 'Previous Student' }).click();
  await expect(foot(page)).toContainText(/Returned \w+ \d+/);
  await expect(grader(page).getByRole('region', { name: /^Revision, Sent/ })).toContainText('Before and After');
});

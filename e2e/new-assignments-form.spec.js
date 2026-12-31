// What the rebuilt form keeps of student work, Drafts, wording and a reading benchmark, in Demo Mode. Each test names the
// lines of assignments-parity.md (git tag before-lean) it holds, and reads what was stored.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const title = page => page.getByLabel('Assignment Title');
const yesNo = (page, question) => page.getByRole('group', { name: question });
const held = (page, part) => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? 'null'), `gb-${part}-sci8`);
const named = async (page, name) => (await held(page, 'assessments')).find(work => work.title === name);
const sent = async (page, name) => {
  const { id } = await named(page, name);
  return (await held(page, 'student-work')).assessments.find(each => each.id === id);
};
const plus = (day, by) => new Date(Date.parse(day) + by * 864e5).toISOString().slice(0, 10);

test.use({ viewport: { width: 1440, height: 1000 } });
test.beforeEach(async ({ page }) => {
  await openDemo(page);
  await page.goto(`${NEW_APP}/assignments/new?course=sci8`);
  await expect(title(page)).toBeVisible();
});

test('student work starts open to late work and to feedback, and is stored as it was answered (L22 L25 L27)', async ({
  page,
}) => {
  const LATE = 'Can Students Send It Late?';
  const close = page.getByLabel('Assignment Close Date (Optional)');
  const make = async name => {
    await title(page).fill(name);
    await page.getByRole('group', { name: 'Scoring' }).getByRole('button', { name: 'Points' }).click();
    await page.getByLabel('Category', { exact: true }).selectOption('Labs & Investigations');
    await yesNo(page, 'Do Students Send You Their Work?').getByRole('button', { name: 'Yes' }).click();
  };
  const create = async () => {
    await button(page, 'Create Assessment').click();
    await expect(page).toHaveURL(/\/gradebook/);
  };
  await make('Pond Survey');
  await expect(yesNo(page, LATE).getByRole('button', { name: 'Yes' })).toHaveAttribute('aria-pressed', 'true');
  await expect(close).toHaveValue('');
  await create();
  expect(await sent(page, 'Pond Survey')).toMatchObject({ after_due: 'keep', students_see_markup: true });
  expect((await sent(page, 'Pond Survey')).self_groups ?? 'no').toBe('no');

  await page.goto(`${NEW_APP}/assignments/new?course=sci8`);
  await make('Soil Survey');
  const due = await page.getByLabel('Due Date (Optional)', { exact: true }).inputValue();
  await close.fill(plus(due, 4));
  await yesNo(page, 'Can Students Read Your Feedback?').getByRole('button', { name: 'No' }).click();
  await yesNo(page, 'How students work').getByRole('button', { name: 'Group' }).click();
  await page.getByRole('switch', { name: 'Students Make Their Own Groups' }).click();
  await expect(page.getByRole('switch', { name: 'With My Permission' })).toBeChecked();
  const most = page
    .locator('div')
    .filter({ has: page.getByLabel('How Many in a Group?') })
    .last();
  await button(most, 'One More').click();
  await expect(page.getByLabel('How Many in a Group?')).toHaveValue('Up To 3');
  await create();
  expect(await sent(page, 'Soil Survey')).toMatchObject({
    after_due: 'until',
    accept_until: plus(due, 4),
    students_see_markup: false,
    self_groups: 'ok',
    self_group_max: 3,
  });

  await page.goto(`${NEW_APP}/assignments/new?course=sci8`);
  await make('Air Survey');
  await yesNo(page, LATE).getByRole('button', { name: 'No' }).click();
  await expect(close).toHaveCount(0);
  await create();
  expect(await sent(page, 'Air Survey')).toMatchObject({ after_due: 'stop' });
});

test('Save as Draft needs a title and a category too, and keeps the work out of the Gradebook (M4)', async ({
  page,
}) => {
  await button(page, 'Save as Draft').click();
  await expect(title(page)).toBeFocused();
  await title(page).fill('Pond Survey');
  await button(page, 'Save as Draft').click();
  await expect(title(page)).toBeVisible();
  expect(await named(page, 'Pond Survey')).toBeUndefined();
  await page.getByLabel('Category', { exact: true }).selectOption('Labs & Investigations');
  await button(page, 'Save as Draft').click();
  await expect.poll(async () => (await named(page, 'Pond Survey'))?.isDraft).toBe(true);
  await page.goto(NEW_APP + '/gradebook');
  await expect(page.getByRole('grid', { name: 'Scores' })).toBeVisible();
  await expect(page.getByRole('columnheader').filter({ hasText: 'Pond Survey' })).toHaveCount(0);
});

test('my wording is there for the next work, and Use This Rubric makes it a rubric of this work’s own (K43 T27 T28 T9)', async ({
  page,
}) => {
  const rubrics = async () => (await held(page, 'rubrics')).map(({ name }) => name);
  const before = await rubrics();
  const choose = async name => {
    await title(page).fill(name);
    await page.getByRole('group', { name: 'Scoring' }).getByRole('button', { name: 'Competencies' }).click();
    await button(page, '+ Choose Competencies').click();
    const picker = page.getByRole('dialog', { name: 'Choose Competencies' });
    await picker.getByRole('checkbox', { name: /^QP1/ }).click();
    await button(picker, 'Done').click();
  };
  await choose('Pond Survey');
  await button(page, 'Edit My Wording').click();
  const box = page.getByRole('dialog', { name: 'Edit My Wording' });
  await box.getByLabel('Proficient').fill('Asks a question a test can answer.');
  await button(box, 'Save My Wording').click();
  const card = name => page.getByRole('region', { name });
  await expect(card('Competency Rubric')).toContainText('Asks a question a test can answer.');
  // Left, and nothing of it is kept but the wording.
  await button(page, 'Cancel').last().click();
  await button(page, 'Discard').click();
  expect(await rubrics()).toEqual(before);
  await page.goto(`${NEW_APP}/assignments/new?course=sci8`);
  await choose('Soil Survey');
  await expect(card('Competency Rubric')).toContainText('Asks a question a test can answer.');
  await card('Competency Rubric').getByRole('button', { name: 'Use This Rubric' }).click();
  await expect(card('Rubric')).toContainText('new, saved when the assessment is created');
  expect(await rubrics()).toEqual(before);
  await page.getByLabel('Category', { exact: true }).selectOption('Labs & Investigations');
  await button(page, 'Create Assessment').click();
  await expect(page).toHaveURL(/\/gradebook/);
  expect(await rubrics()).toEqual([...before, 'Soil Survey Rubric']);
  const { rubricId } = await named(page, 'Soil Survey');
  const made = (await held(page, 'rubrics')).find(({ id }) => id === rubricId);
  expect(made.criteria[0].levels[3]).toBe('Asks a question a test can answer.');
});

test('a reading benchmark has no Factor and needs no category (W2)', async ({ page }) => {
  // Offered in a class on a reading course.
  await page.evaluate(tag => {
    window.COURSES.sci8.curriculumTags = [tag];
    window.saveCourses(window.COURSES);
  }, 'SS8');
  await page.goto(`${NEW_APP}/assignments/new?course=sci8`);
  await title(page).fill('Fall Reading');
  await expect(button(page, 'Raise the factor')).toBeVisible();
  await page.getByRole('group', { name: 'Scoring' }).getByRole('button', { name: 'DIBELS 8 Benchmark' }).click();
  await expect(button(page, 'Raise the factor')).toHaveCount(0);
  await button(page, 'Create Assessment').click();
  await expect.poll(async () => (await named(page, 'Fall Reading'))?.scoreMode).toBe('dibels');
});

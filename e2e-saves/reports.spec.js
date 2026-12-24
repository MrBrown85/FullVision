// A report comment, a printed report's copy, and an assessment deleted and brought back, each read from the database.
import { expect, test } from './saves.js';

const button = (page, name) => page.getByRole('button', { name, exact: true });

test('an approved report comment', async ({ page, database }) => {
  const holds = { enrollment_id: await database.student('Ada'), term: '1' };
  const read = async () => (await database.rows('term_rating', holds))[0];
  const text = `Ada plans with care, ${Date.now().toString(36)}.`;
  const empty = { narrative_html: '', approved: false }; // an earlier run's, on a branch
  await database.call('save_term_rating', { p_enrollment_id: holds.enrollment_id, p_term: 1, p_payload: empty });
  await page.goto(`/reports?course=${database.course}&tab=questionnaire&student=${await database.student('Ada')}`);
  await page.getByLabel('Report', { exact: true }).and(page.locator('select')).selectOption('1');
  await page.getByRole('button', { name: /^No comment yet/ }).click();
  await page.keyboard.type(text);
  await button(page, 'Approve and Next ›').click();
  await expect.poll(async () => (await read())?.approved_at ?? null).not.toBeNull();
  expect((await read()).narrative_html).toContain(text);
});

test('a printed report’s copy', async ({ page, database }) => {
  const copies = () => database.rows('report_issue', { course_id: database.course });
  const before = (await copies()).map(({ id }) => id);
  await page.getByRole('link', { name: 'Reporting', exact: true }).click();
  await page.getByRole('tab', { name: 'Print Reports' }).click();
  await page.getByRole('complementary', { name: 'Student roster' }).getByRole('link', { name: 'Dev Elm' }).click();
  await expect(page.getByText('for the class, double-sided')).toBeVisible({ timeout: 30_000 });
  // The browser's print box can't be driven.
  await page.evaluate(() => {
    window.print = () => dispatchEvent(new Event('afterprint'));
  });
  await page.locator('[data-print-button]').click();
  const box = page.getByRole('dialog', { name: 'Print Reports' });
  await expect(box.getByLabel('Which Students')).toHaveValue('one');
  await box.getByRole('button', { name: /^Print \d+ Pages$/ }).click();
  await expect.poll(async () => (await copies()).length).toBe(before.length + 1);
  const [copy] = (await copies()).filter(({ id }) => !before.includes(id));
  // The setup in the shape the app sends, which the database refused for six weeks.
  expect(copy.form).toMatchObject({ one: { parts: expect.arrayContaining(['header']) } });
  const { students } = await database.call('get_report_issue', { p_issue_id: copy.id });
  expect(students[0].html).toContain('Dev');
});

test('an assessment deleted, then restored with its scores', async ({ page, database }) => {
  const work = await database.work('Delete Me Quiz');
  const scores = async () => {
    const rows = await database.rows('score', { assessment_id: work });
    return rows.map(({ enrollment_id, value, comment }) => `${enrollment_id} ${value} ${comment}`).sort();
  };
  const deleted = async () =>
    (await database.call('list_deleted_assessments', { p_course_id: database.course })).map(({ id }) => id);
  const before = await scores();
  expect(before).toHaveLength(4);

  await page.getByRole('link', { name: 'Assignments', exact: true }).click();
  const card = page.getByRole('article', { name: 'Delete Me Quiz', exact: true });
  await card.hover();
  await card.getByRole('button', { name: 'More for Delete Me Quiz' }).click();
  await page.getByRole('menuitem', { name: 'Delete…' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect.poll(deleted).toEqual([work]);

  await button(page, 'More').click();
  await page.getByRole('menuitem', { name: 'Recently Deleted' }).click();
  await page.getByRole('dialog', { name: 'Recently Deleted' }).getByRole('button', { name: 'Restore' }).click();
  await expect.poll(deleted).toEqual([]);
  expect(await scores()).toEqual(before);
});

// Who an assessment is not for reaches the database, for a student working alone too. What the student's page then gives
// them is tests/db/left-out-routes.mjs.
import { readFileSync } from 'node:fs';
import { expect, test } from './saves.js';

const isKept =
  readFileSync('migrations/baseline/function-md5.txt', 'utf8').includes('student_submit._left_out(') ||
  /left_out_students/.test(process.env.FV_DB_TEST_APPLY ?? '');
test.skip(!isKept, 'The database keeps it once migrations/2026122402_left_out_students.sql is applied.');

for (const way of ['Individual', 'Group'])
  test(`a student left out of new work: ${way}`, async ({ page, database }) => {
    const title = `For some, ${way} ${Date.now().toString(36)}`;
    await page.getByRole('link', { name: '+ New Assessment' }).click();
    await page.getByLabel('Assignment Title').fill(title);
    await page.getByLabel('Category', { exact: true }).selectOption('Class Work');
    await page.getByRole('group', { name: 'Scoring' }).getByRole('button', { name: 'Points' }).click();
    await page.getByRole('button', { name: way, exact: true }).click();
    await page.getByRole('button', { name: 'All 4 Students' }).click();
    const chips = page.getByRole('region', { name: 'Choose Students' });
    await chips.getByRole('button', { name: /Ada Birch/ }).click();
    await chips.getByRole('button', { name: 'Done' }).click();
    await page.getByRole('button', { name: 'Create Assessment', exact: true }).click();
    const leftOut = async () => (await database.rows('assessment', { title }))[0]?.collab_config?.excludedStudents;
    const ada = await database.student('Ada');
    await expect.poll(leftOut).toEqual([ada]);
  });

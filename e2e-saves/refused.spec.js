// A mark the database itself turns down: the sync dot says so, no other mark is held up by it, and the grade the student had
// is still there. A save with no answer, which is tried again, is in marks.spec.js. The new layer only.
import { cell, chooseCell } from '../e2e/new-grader.js';
import { ask, quoted } from './local-database.js';
import { expect, test as base } from './saves.js';
import { IS_NEW } from './where.js';

const RULE = 'refused_by_the_test';
const drop = () => ask(`alter table fv.mark_part drop constraint if exists ${RULE}`);
const test = base.extend({
  /** The database turns down this score for this student, until the test ends. */
  refuse: async ({}, use) => {
    await use((student, points) =>
      ask(`alter table fv.mark_part add constraint ${RULE}
             check (student_id <> ${quoted(student)} or points is distinct from ${points}) not valid`),
    );
    await drop();
  },
});

test.skip(!IS_NEW, 'The new layer only');

const QUIZ = 'Points Quiz';

test('a mark the database refuses is said on the dot, and holds up no other', async ({ page, database, refuse }) => {
  const work = await database.work(QUIZ);
  const stored = async first => {
    const holds = { enrollment_id: await database.student(first), assessment_id: work };
    return (await database.rows('score', holds))[0]?.value ?? null;
  };
  const [had, other] = [await stored('Ben'), await stored('Cleo')];
  const [refused, fresh] = [had === 11 ? 12 : 11, other === 9 ? 10 : 9];
  await refuse(await database.student('Ben'), refused);
  const type = async (name, score) => {
    await chooseCell(await cell(page, name, QUIZ));
    await page.keyboard.type(String(score));
    await page.keyboard.press('Enter');
  };
  await type('Ben Cedar', refused);
  await type('Cleo Dale', fresh);
  await expect.poll(() => stored('Cleo'), { timeout: 45_000 }).toBe(fresh);
  await expect(page.getByRole('button', { name: "Some changes couldn't be saved", exact: true })).toBeVisible();
  expect(await stored('Ben')).toBe(had);
  // What is on the page is what the student has.
  await expect(await cell(page, 'Ben Cedar', QUIZ)).not.toHaveText(new RegExp(`^${refused}`));
});

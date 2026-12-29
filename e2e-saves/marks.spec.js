// A teacher's marks reach the database: each test works the app's own screen, then reads the row that was stored. Every
// value is new to the run, so what an earlier run left can't pass a test.
import { cell, chooseCell, comment, foot, level, openGrader } from '../e2e/new-grader.js';
import { expect, test } from './saves.js';

const ADA = 'Ada Birch';
const BEN = 'Ben Cedar';
const POINTS = 'Points Quiz';
const LAB = 'Rubric Lab';

const anyOf = values => values[Math.floor(Math.random() * values.length)];
const words = () => `Clear steps, ${Date.now().toString(36)}`;

/** Types a score into the student's cell. */
async function type(page, who, score) {
  await chooseCell(await cell(page, who, POINTS));
  await page.keyboard.type(String(score));
  await page.keyboard.press('Enter');
}

/** The student's row for a piece of work, and a whole score out of 20 that isn't the one in it. */
async function scoreOf(database, first) {
  const holds = { enrollment_id: await database.student(first), assessment_id: await database.work(POINTS) };
  const read = async () => (await database.rows('score', holds))[0]?.value ?? null;
  const before = await read();
  const fresh = anyOf([11, 12, 13, 14, 15, 16, 17, 18].filter(each => each !== before));
  return { read, before, fresh, holds };
}

test('a typed score', async ({ page, database }) => {
  const { read, fresh } = await scoreOf(database, 'Ada');
  await type(page, ADA, fresh);
  await expect.poll(read).toBe(fresh);
});

test('a rubric score', async ({ page, database }) => {
  const [enrollment_id, assessment_id] = [await database.student('Ada'), await database.work(LAB)];
  const { rubric_id } = await database.only('assessment', { id: assessment_id });
  const { id: criterion_id } = await database.only('criterion', { rubric_id, name: 'Method' });
  const read = async () => (await database.rows('rubric_score', { enrollment_id, assessment_id, criterion_id }))[0];
  const before = (await read())?.value;
  const [name, value] = anyOf(
    Object.entries({ Emerging: 1, Developing: 2, Proficient: 3 }).filter(l => l[1] !== before),
  );
  await openGrader(page, ADA, LAB);
  await level(page, 'Method', name).click();
  await expect.poll(async () => (await read())?.value).toBe(value);
});

test('a comment', async ({ page, database }) => {
  const holds = { enrollment_id: await database.student('Ada'), assessment_id: await database.work(LAB) };
  const text = words();
  await openGrader(page, ADA, LAB);
  await comment(page).fill(text);
  await expect.poll(async () => (await database.rows('score', holds))[0]?.comment).toBe(text);
});

test('Return gives the grade with the comment typed just before it, and Take Back takes it away', async ({
  page,
  database,
  saves,
}) => {
  const holds = { enrollment_id: await database.student('Ben'), assessment_id: await database.work(LAB) };
  const text = words();
  const read = async () => (await database.rows('grade_return', holds))[0];
  const menu = async (opener, name) => {
    await foot(page).getByRole('button', { name: opener }).click();
    await page.getByRole('menuitem', { name, exact: true }).click();
  };
  // The comment is slow: a second, or until the Return is in, if that goes ahead of it.
  let returned;
  const inFirst = new Promise(resolve => (returned = resolve));
  saves.onSave = async ({ name, land }) => {
    if (name === 'save_score_comment') await Promise.race([inFirst, new Promise(resolve => setTimeout(resolve, 1000))]);
    const tell = await land();
    if (name.startsWith('return_')) returned();
    await tell();
  };
  await openGrader(page, BEN, LAB);
  await comment(page).fill(text);
  await expect(foot(page)).toContainText('Not returned yet.');
  await menu('More Ways to Return', 'Return');
  await expect.poll(async () => (await read())?.returned_at ?? null).not.toBeNull();
  await expect.poll(async () => JSON.stringify((await read()).working_copy)).toContain(text);
  // Given as it stands: no older copy, without the comment, is what the student sees in its place.
  expect(await read()).toMatchObject({ is_draft: false, returned_copy: null });
  saves.onSave = null;

  await menu(/^Returned/, 'Take Back');
  await expect.poll(async () => (await read()).returned_at).toBeNull();
  expect((await read()).taken_back_at).not.toBeNull();
});

test('a save the server refuses is kept, and lands after a reload', async ({ page, database, saves }) => {
  const { read, before, fresh } = await scoreOf(database, 'Cleo');
  let refused = 0;
  saves.onSave = async ({ name, route, land }) => {
    if (name !== 'upsert_score') return (await land())();
    refused++;
    const headers = { 'access-control-allow-origin': '*' };
    await route.fulfill({ status: 400, headers, json: { code: 'P0001', message: 'Refused by the test' } });
  };
  await type(page, 'Cleo Dale', fresh);
  await expect.poll(() => refused).toBeGreaterThan(0);
  expect(await read()).toBe(before);
  await expect(page.getByRole('button', { name: 'All changes saved' })).toHaveCount(0);
  saves.onSave = null;
  await page.reload();
  await expect.poll(read).toBe(fresh);
});

test('a slow save still lands when the teacher leaves before it is answered', async ({ page, database, saves }) => {
  const { read, before, fresh } = await scoreOf(database, 'Ben');
  const held = [];
  saves.onSave = async ({ name, land }) => {
    if (name === 'upsert_score') return void held.push(name); // on its way, and never there
    await (
      await land()
    )();
  };
  await type(page, BEN, fresh);
  await expect.poll(() => held.length).toBe(1);
  await page.getByRole('link', { name: 'Assignments', exact: true }).click();
  await expect(page).toHaveURL(/\/assignments/);
  expect(await read()).toBe(before);
  // The app is left too, and the request with it: what the device kept is all that can send it now.
  saves.onSave = null;
  await page.reload();
  await expect.poll(read).toBe(fresh);
});

test('a save whose answer is lost goes again, and counts once', async ({ page, database, saves }) => {
  const { read, fresh, holds } = await scoreOf(database, 'Ada');
  const changes = async () => (await database.rows('score_audit', holds)).length;
  const before = await changes();
  let lost = 0;
  saves.onSave = async ({ name, route, land }) => {
    const tell = await land();
    if (name !== 'upsert_score' || lost++) return tell();
    await route.abort('connectionreset'); // the database has it; the page never hears
  };
  await type(page, ADA, fresh);
  await expect.poll(() => lost).toBeGreaterThan(1);
  const sent = saves.sent.filter(({ name }) => name === 'upsert_score').map(({ body }) => body);
  expect(sent[1]).toMatchObject({ p_enrollment_id: holds.enrollment_id, p_value: fresh });
  await expect(page.getByRole('button', { name: 'All changes saved' })).toBeAttached();
  expect(await read()).toBe(fresh);
  expect(await changes()).toBe(before + 1);
});

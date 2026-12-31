// The rubric editor and the marks on a rubric: what a change to its criteria and checkboxes leaves on a student, read from
// the database. The rules are assignments-parity.md (git tag before-lean)'s, named by their lines. Each test makes
// its own rubric and
// work, puts marks on it, and takes the work away after.
import { expect, test as base } from './saves.js';

const PROFICIENT = 3;

/** In the order written: rows with no place of their own come in any order. */
const inOrder = (row, display_order) => ({
  ...row,
  display_order,
  ...(row.checks && { checks: row.checks.map((box, at) => ({ ...box, display_order: at })) }),
});

/** Work of its own on a rubric of its own. The criteria are the server's shape: { name, checks }. */
const test = base.extend({
  made: async ({ database }, use) => {
    const works = [];
    await use(async criteria => {
      const name = `Rubric ${Date.now().toString(36)}`;
      const key = () => ({ p_idempotency_key: crypto.randomUUID() });
      const rubric = await database.call('upsert_rubric', {
        ...{
          p_id: null,
          p_course_id: database.course,
          p_name: name,
          p_criteria: criteria.map(inOrder),
          p_style: 'advanced',
        },
        ...key(),
      });
      const { category_id } = await database.only('assessment', { id: await database.work('Rubric Lab') });
      const work = await database.call('create_assessment', {
        ...{ p_course_id: database.course, p_title: name, p_category_id: category_id, p_rubric_id: rubric },
        ...key(),
      });
      works.push(work);
      const place = { p_enrollment_id: await database.student('Ada'), p_assessment_id: work };
      const holds = { enrollment_id: place.p_enrollment_id, assessment_id: work };
      const rows = () => database.rows('criterion', { rubric_id: rubric });
      const boxes = async () => {
        const all = await Promise.all(
          (await rows()).map(({ id }) => database.rows('criterion_check', { criterion_id: id })),
        );
        return all.flat();
      };
      return {
        name,
        /** The criteria the rubric has, by name. */
        criteria: async () => (await rows()).map(row => row.name).sort(),
        /** Ada's level on each criterion that has one, by the name the criterion has now. */
        scores: async () => {
          const names = Object.fromEntries((await rows()).map(row => [row.id, row.name]));
          const scores = await database.rows('rubric_score', holds);
          return Object.fromEntries(scores.map(({ criterion_id, value }) => [names[criterion_id], value]));
        },
        /** A student's ticked checkboxes, by what each says now. */
        ticks: async first => {
          const labels = Object.fromEntries((await boxes()).map(({ id, label }) => [id, label]));
          const ticked = { enrollment_id: await database.student(first), assessment_id: work };
          return (await database.rows('rubric_check_score', ticked)).map(({ check_id }) => labels[check_id]).sort();
        },
        score: async (row, p_value) => {
          const { id } = (await rows()).find(each => each.name === row);
          await database.call('upsert_rubric_score', { ...place, p_criterion_id: id, p_value });
        },
        tick: async (first, label) => {
          const { id } = (await boxes()).find(each => each.label === label);
          const whose = { ...place, p_enrollment_id: await database.student(first) };
          await database.call('set_rubric_check', { ...whose, p_check_id: id, p_on: true });
        },
      };
    });
    for (const work of works) await database.call('delete_assessment', { p_id: work });
    for (const { id, deleted_at } of await database.call('list_deleted_assessments', { p_course_id: database.course }))
      if (works.includes(id)) await database.call('delete_assessment_forever', { p_id: id, p_deleted_at: deleted_at });
  },
});

const card = (page, name) => page.getByRole('article', { name, exact: true });
const editor = page => page.getByRole('dialog', { name: 'Edit Rubric' });

async function openAssignments(page, database, name) {
  await page.goto(`/assignments?course=${database.course}`);
  await expect(card(page, name)).toBeVisible();
}

async function openEditor(page, name) {
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Rubrics' }).click();
  const bank = page.getByRole('dialog', { name: 'Rubric Bank' });
  await bank.getByRole('searchbox').or(bank.getByRole('textbox')).first().fill(name);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(editor(page)).toBeVisible();
}

/** The value once every save has gone, answering the question a save asks if it asks one. A save that did the wrong thing,
    or nothing, is then compared like any other. */
const settled = (page, read) => async () => {
  const yes = page.getByRole('alertdialog').getByRole('button', { name: 'Save Changes' });
  if (await yes.isVisible()) await yes.click();
  return read();
};
const save = async page => {
  await editor(page).getByRole('button', { name: 'Save Rubric' }).click();
  const yes = page.getByRole('alertdialog').getByRole('button', { name: 'Save Changes' });
  await expect(async () => {
    if (await yes.isVisible()) await yes.click();
    expect(await editor(page).count()).toBe(0);
  }).toPass();
};
/** Ada's own rows in the work's open card. */
const row = (page, name, criterion) =>
  card(page, name)
    .getByRole('region', { name: 'Ada Birch' })
    .getByRole('group', { name: criterion, exact: true })
    .first();

test('removing a scored criterion takes it off the rubric with its scores (Q20 U1)', async ({
  page,
  database,
  made,
}) => {
  const lab = await made([{ name: 'Method' }, { name: 'Question' }]);
  await lab.score('Method', 2);
  await lab.score('Question', 4);
  await openAssignments(page, database, lab.name);
  await openEditor(page, lab.name);
  await editor(page).getByRole('button', { name: 'Weight and Points' }).first().click();
  await page.getByRole('button', { name: 'Remove Criterion' }).click();
  await page.getByRole('button', { name: 'Remove and drop scores' }).click();
  await editor(page).getByRole('button', { name: 'Save Rubric' }).click();
  // Method and its 2 are gone; Question and its 4 stay.
  const stored = async () => [await lab.criteria(), await lab.scores()];
  await expect.poll(settled(page, stored)).toEqual([['Question'], { Question: 4 }]);
});

test('a score given offline on a criterion just added lands on it, with a later change of the rubric waiting too (U5)', async ({
  page,
  database,
  made,
}) => {
  const lab = await made([{ name: 'Method' }, { name: 'Question' }]);
  await lab.score('Method', 2);
  await openAssignments(page, database, lab.name);
  await card(page, lab.name).getByRole('button', { name: lab.name, exact: true }).click();
  await openEditor(page, lab.name);
  await page.context().setOffline(true);
  await editor(page).getByRole('button', { name: '+ Add Criterion' }).click();
  await editor(page).getByRole('textbox', { name: 'Criterion Name' }).last().fill('Added');
  await save(page);
  await row(page, lab.name, 'Added').getByRole('button', { name: 'Proficient', exact: true }).click();
  // Renamed, and first now.
  await openEditor(page, lab.name);
  await editor(page).getByRole('textbox', { name: 'Criterion Name' }).last().fill('Added Later');
  for (const at of [2, 1]) {
    await editor(page).getByRole('button', { name: 'Weight and Points' }).nth(at).click();
    await page.getByRole('button', { name: 'Move Up' }).click();
    await page.keyboard.press('Escape');
  }
  await save(page);
  await page.context().setOffline(false);
  const stored = async () => [await lab.criteria(), await lab.scores()];
  await expect
    .poll(stored, { timeout: 30_000 })
    .toEqual([['Added Later', 'Method', 'Question'], { Method: 2, 'Added Later': PROFICIENT }]);
});

test('a tick given offline on a checkbox just added lands on it, with a later change of the boxes waiting too (U6)', async ({
  page,
  database,
  made,
}) => {
  const box = label => ({ level: PROFICIENT, label });
  const lab = await made([{ name: 'Method', checks: [box('Goes'), box('Stays')] }]);
  await lab.tick('Ada', 'Stays');
  await lab.tick('Ben', 'Goes');
  await openAssignments(page, database, lab.name);
  await card(page, lab.name).getByRole('button', { name: lab.name, exact: true }).click();
  await openEditor(page, lab.name);
  await page.context().setOffline(true);
  const boxes = editor(page).getByRole('textbox', { name: 'Checkbox', exact: true });
  await editor(page).getByRole('button', { name: '+ Checkbox' }).nth(1).click();
  await boxes.last().fill('Added');
  await save(page);
  await row(page, lab.name, 'Method').getByRole('checkbox', { name: 'Added' }).check();
  // One box emptied, which takes it off, and one reworded.
  await openEditor(page, lab.name);
  await boxes.nth(0).fill('');
  await boxes.nth(1).fill('Stays Reworded');
  await save(page);
  await page.context().setOffline(false);
  // Ben's went with the box it was on, and is on no other.
  const stored = async () => [await lab.ticks('Ada'), await lab.ticks('Ben')];
  await expect.poll(stored, { timeout: 30_000 }).toEqual([['Added', 'Stays Reworded'], []]);
});

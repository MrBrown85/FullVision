// Another teacher who may only look at a class (fv.class_adult, role view). They read its marks and change none of it on
// any page, and see none of its owner's other classes.
import { randomUUID } from 'node:crypto';
import { cell, chooseCell } from '../e2e/new-grader.js';
import { ask, quoted } from './local-database.js';
import { askAs } from './new/database.js';
import { giveQuiz, leavesNothing, ownClass } from './own-class.js';
import { expect, signInAs, signOut, test as base } from './saves.js';
import { IS_NEW } from './where.js';

base.skip(!IS_NEW, 'The new layer only');
leavesNothing(base);

const [NAME, QUIZ] = ['Looked At', 'Map Quiz'];
const button = (page, name) => page.getByRole('button', { name, exact: true });

const test = base.extend({
  /** The class: its id, its student's, and what it holds, counted by its changes. */
  made: async ({}, use) => {
    const own = await ownClass(`${NAME} ${Date.now().toString(36)}`, [{ firstName: 'Percival', lastName: 'Kemp' }]);
    const { id, students } = own;
    await giveQuiz(own, QUIZ, 12);
    const changes = () => ask(`select number from fv.class_log where class_id = ${quoted(id)}`);
    await use({ id, student: students[0], changes });
  },
  /** The other teacher, signed in on a computer of their own. */
  viewer: async ({ browser, contextOptions, baseURL, saves, made }, use, info) => {
    const [id, email] = [randomUUID(), `viewer.${randomUUID()}@example.com`];
    await ask(`insert into auth.users (id, email) values (${quoted(id)}, ${quoted(email)})`);
    await askAs(id, `select public.me('Ms. Viewer')`);
    await ask(
      `insert into fv.class_adult (class_id, teacher_id, role) values (${quoted(made.id)}, ${quoted(id)}, 'view')`,
    );
    const context = await browser.newContext({ ...contextOptions, baseURL, serviceWorkers: 'block' });
    const page = await context.newPage();
    await signInAs(page, email, saves);
    await use(page);
    await signOut(page, info);
    await context.close();
  },
});

test('a teacher who may only look at a class reads its marks, and changes none of it on any page', async ({
  viewer,
  made,
}) => {
  const before = await made.changes();
  await viewer.goto(`/class-settings?course=${made.id}&manage=students`);
  for (const name of ['First name', 'Last name', 'Date of birth'])
    await expect(viewer.getByLabel(`${name}, Percival Kemp`)).toBeDisabled();
  await expect(button(viewer, 'Add Student')).toHaveCount(0);

  await viewer.goto(`/gradebook?course=${made.id}`);
  const score = await cell(viewer, 'Percival Kemp', QUIZ);
  await expect(score).toContainText('12');
  await chooseCell(score);
  await viewer.keyboard.type('17');
  await viewer.keyboard.press('Enter');
  await expect(viewer.getByRole('grid').getByText('You can look at this class, but not change it.')).toBeVisible();
  await viewer.keyboard.press('Escape');
  await expect(score).toContainText('12');

  const goal = viewer.getByLabel('Goal for Measure With Care');
  await viewer.goto(`/student?id=${made.student}&course=${made.id}&tab=profile`);
  await button(viewer, 'Add Goal').click();
  await button(viewer, '+ Goal: Measure With Care').click();
  await goal.fill('Not theirs to set');
  await goal.press('Enter');
  await expect(goal).toHaveCount(0);
  // Everything it had to send has gone.
  await viewer.goto(`/student?id=${made.student}&course=${made.id}&tab=profile`);
  await expect(button(viewer, 'All changes saved')).toBeAttached();
  await expect(viewer.getByRole('tabpanel').getByRole('heading').first()).toBeVisible();
  await expect(viewer.getByText('Not theirs to set')).toHaveCount(0);
  expect(await made.changes()).toBe(before);
});

test('a teacher who may only look at one class sees none of its owner’s others', async ({ viewer, made, database }) => {
  const classes = viewer.getByRole('combobox', { name: 'Select course' }).getByRole('option');
  for (const address of ['/dashboard', `/gradebook?course=${made.id}`]) {
    await viewer.goto(address);
    await expect(classes).toHaveText([new RegExp(NAME)]);
    await expect(viewer.locator('body')).not.toContainText('Science 8 Saves');
  }
  // Nor by the address of one.
  await viewer.goto(`/class-settings?course=${database.course}&manage=students`);
  await expect(viewer.getByRole('main')).toBeVisible();
  await expect(button(viewer, 'All changes saved')).toBeAttached();
  await expect(viewer.locator('body')).not.toContainText(/Birch|Cedar|Dale|Science 8 Saves/);
});

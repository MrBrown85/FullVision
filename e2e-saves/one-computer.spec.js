// One computer, two teachers. A mark that has yet to be sent is not lost to a Sign Out without a question, the next teacher
// sees and sends nothing of the first's, and what the first left waiting goes when they are back. The phone page's own is
// phone-second-teacher.spec.js. The new layer only: today's app keeps what it has elsewhere.
import { cell, chooseCell } from '../e2e/new-grader.js';
import { expect, test } from './saves.js';
import { endSignIn, FIRST, SECOND_CLASS, secondTeacher } from './second-teacher.js';
import { IS_NEW, SERVER, TEACHER } from './where.js';

test.skip(!IS_NEW, 'The new layer only');

const QUIZ = 'Points Quiz';
const PAGES = [
  'dashboard',
  'assignments',
  'bulletins',
  'observations',
  'gradebook',
  'reports',
  'class-settings',
  'settings',
];
const button = (page, name) => page.getByRole('button', { name, exact: true });
const box = page => page.getByRole('alertdialog', { name: 'Unsaved Changes' });

/** A score with no internet, one the student doesn't have. `stored` reads the database's own. */
async function leaveScore(page, database, first, name) {
  const holds = { enrollment_id: await database.student(first), assessment_id: await database.work(QUIZ) };
  const stored = async () => (await database.rows('score', holds))[0]?.value ?? null;
  const before = await stored();
  const fresh = before === 14 ? 15 : 14;
  await page.context().setOffline(true);
  await chooseCell(await cell(page, name, QUIZ));
  await page.keyboard.type(String(fresh));
  await page.keyboard.press('Enter');
  await expect(button(page, 'Offline — changes are saved on this device')).toBeVisible();
  return { student: holds.enrollment_id, before, fresh, stored };
}

async function pressSignOut(page) {
  await button(page, 'Account menu').click();
  await page.getByRole('menuitem', { name: 'Sign Out' }).click();
}

async function signIn(page, email) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(SERVER.password);
  await button(page, 'Sign In').click();
  await expect(page).toHaveURL(/dashboard/);
}

/** Every page of the second teacher's, and a link to the first one's class. */
async function seesNothing(page, course) {
  for (const address of [...PAGES, `gradebook?course=${course}`]) {
    await page.evaluate(to => location.assign(to), `/${address}`);
    await expect(page).toHaveURL(new RegExp(address.replace('?', '\\?')));
    await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
    await expect(page.locator('body')).toContainText(address === 'settings' ? 'Ms. Other' : SECOND_CLASS);
    expect(await page.locator('body').innerText(), address).not.toMatch(FIRST);
  }
}

/** All this browser holds of FullVision's, as one text. */
const heldHere = page =>
  page.evaluate(async () => {
    const done = asked => new Promise(resolve => (asked.onsuccess = () => resolve(asked.result)));
    const held = [{ ...localStorage }, { ...sessionStorage }];
    for (const { name } of await indexedDB.databases()) {
      const database = await done(indexedDB.open(name));
      for (const store of database.objectStoreNames)
        held.push(name, await done(database.transaction(store).objectStore(store).getAll()));
      database.close();
    }
    return JSON.stringify(held);
  });

test('Sign Out asks first while a mark has yet to be sent, and Cancel keeps it', async ({ page, database }) => {
  const { before, fresh, stored } = await leaveScore(page, database, 'Cleo', 'Cleo Dale');
  await pressSignOut(page);
  await expect(box(page)).toContainText(
    '1 change hasn’t reached the server yet. If you sign out now, it will be lost.',
  );
  await button(box(page), 'Cancel').click();
  await expect(box(page)).toBeHidden();
  await expect(await cell(page, 'Cleo Dale', QUIZ)).toHaveText(new RegExp(`^${fresh}`));
  expect(await stored()).toBe(before);
  await page.context().setOffline(false);
  await expect.poll(stored, { timeout: 45_000 }).toBe(fresh);
});

test('after Sign Out Anyway nothing of the first teacher is on the computer, for the next to see or send', async ({
  page,
  database,
  saves,
}) => {
  const { student, before, stored } = await leaveScore(page, database, 'Cleo', 'Cleo Dale');
  const email = await secondTeacher();
  // The sign-in page can come, and the save still can't go.
  saves.onSave = ({ route }) => route.abort('connectionfailed');
  await page.context().setOffline(false);
  await pressSignOut(page);
  await button(box(page), 'Sign Out Anyway').click();
  await expect(page).toHaveURL(/login/);
  expect(await heldHere(page)).not.toMatch(FIRST);
  expect(await heldHere(page)).not.toContain(student);

  saves.onSave = null;
  const { length } = saves.sent;
  await signIn(page, email);
  await seesNothing(page, database.course);
  expect(JSON.stringify(saves.sent.slice(length))).not.toContain(student);
  expect(await stored()).toBe(before);
});

test('a mark left waiting as the sign-in ended is not the next teacher’s to see or send, and goes when its own is back', async ({
  page,
  database,
  saves,
}) => {
  const { student, before, fresh, stored } = await leaveScore(page, database, 'Cleo', 'Cleo Dale');
  const email = await secondTeacher();
  const letSignIn = await endSignIn(page);
  await page.context().setOffline(false);
  await page.reload();
  await expect(page).toHaveURL(/login/);
  await letSignIn();

  const { length } = saves.sent;
  const sentSince = () => JSON.stringify(saves.sent.slice(length));
  await signIn(page, email);
  await page.waitForTimeout(3000); // for what should not be sent
  expect(sentSince()).not.toContain(student);
  await seesNothing(page, database.course);
  await pressSignOut(page);
  await expect(page).toHaveURL(/login/);
  expect(sentSince()).not.toContain(student);
  expect(await stored()).toBe(before);

  await signIn(page, TEACHER);
  await expect.poll(stored, { timeout: 45_000 }).toBe(fresh);
});

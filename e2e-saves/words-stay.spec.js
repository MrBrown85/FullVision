// What a teacher has half written when their sign-in ends by itself: a bulletin, a reflection and a new class. It is there
// when they sign in again, and the next teacher on the computer sees none of it. Pressing Sign Out takes it, as it always
// has. The new layer only.
import { randomUUID } from 'node:crypto';
import { printCard } from './printed-card.js';
import { expect, test } from './saves.js';
import { endSignIn, leftSignedOut, secondTeacher, signIn } from './second-teacher.js';
import { IS_NEW, TEACHER } from './where.js';

test.skip(!IS_NEW, 'The new layer only');

const button = (page, name) => page.getByRole('button', { name, exact: true });
const words = page => page.getByRole('form').getByRole('textbox', { name: 'Words', exact: true });
const title = page => page.getByRole('textbox', { name: 'Title', exact: true });
const className = page => page.getByLabel('Class Name');

async function writeHalf(page, course, said) {
  await page.goto(`/bulletins?course=${course}`);
  await page.getByRole('button', { name: /^Write to/ }).click();
  await words(page).fill(said);
  await page.goto(`/class-settings?course=${course}&manage=questionnaires`);
  await button(page, 'New Reflection').click();
  await title(page).fill(said);
  await page.goto('/class-settings?manage=new');
  await button(page, 'Not in the BC Curriculum? Make Your Own Class').click();
  await className(page).fill(said);
}

/** Its own teacher's: each is open where it was left. */
async function isThere(page, course, said) {
  await page.goto(`/bulletins?course=${course}`);
  await expect(words(page)).toHaveValue(said);
  await page.goto(`/class-settings?course=${course}&manage=questionnaires`);
  await expect(title(page)).toHaveValue(said);
  await page.goto('/class-settings?manage=new&step=2');
  await expect(className(page)).toHaveValue(said);
}

/** Someone else's: each page as it is with nothing begun. The second time is a page load after the device became theirs. */
async function isNowhere(page) {
  for (let times = 0; times < 2; times += 1) {
    await page.goto('/bulletins');
    await expect(page.getByRole('button', { name: /^Write to/ })).toBeVisible();
    await page.goto('/class-settings?manage=questionnaires');
    await expect(button(page, 'New Reflection')).toBeVisible();
    await page.goto('/class-settings?manage=new');
    await button(page, 'Not in the BC Curriculum? Make Your Own Class').click();
    await expect(className(page)).toHaveValue('');
  }
}

async function signOut(page) {
  await button(page, 'Account menu').click();
  await page.getByRole('menuitem', { name: 'Sign Out' }).click();
  await expect(page).toHaveURL(/login/);
}

/** The server turns the open page away. */
async function turnedAway(page) {
  const letSignIn = await endSignIn(page);
  await page.reload();
  await expect(page).toHaveURL(/login/);
  await expect(page.getByLabel('Email')).toBeVisible();
  await letSignIn();
}

for (const [how, leave] of [
  ['FullVision was opened again', turnedAway],
  ['the sign-in page was opened', leftSignedOut],
])
  test(`half-written words stay their teacher’s when the sign-in has ended and ${how}`, async ({ page, database }) => {
    const said = `Words ${randomUUID()}`;
    await writeHalf(page, database.course, said);
    await leave(page);
    await signIn(page, TEACHER);
    await isThere(page, database.course, said);

    await leave(page);
    await signIn(page, await secondTeacher());
    await isNowhere(page);
    await signOut(page);
    await signIn(page, TEACHER);
    await isThere(page, database.course, said);

    await signOut(page);
    const left = await page.evaluate(said => Object.values(localStorage).filter(each => each.includes(said)), said);
    expect(left).toEqual([]);
  });

test('a card printed with no internet still is after the sign-in has ended and someone else has signed out here', async ({
  page,
  database,
}) => {
  const isPrinted = await printCard(page, database);
  await leftSignedOut(page);
  await signIn(page, await secondTeacher());
  await signOut(page);
  expect(await isPrinted()).toBe('f');
  await signIn(page, TEACHER);
  await page.goto('/class-settings?manage=student-page');
  await expect.poll(isPrinted).toBe('t');
});

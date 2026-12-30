// The live check's student: a card, a photo handed in with it, the same photo on the teacher's other device, and then
// nothing of theirs left.
import { expect } from '@playwright/test';
import { askForPhoto, choosePhoto, madeUpPage, pressHandIn, saysHandedIn, seesPhoto } from '../e2e/student-photo.js';

const WORK = 'Live Photo';
const button = (on, name) => on.getByRole('button', { name, exact: true });
const isSaved = page => expect(button(page, 'All changes saved')).toBeVisible({ timeout: 20_000 });

/** Turns on the class's Student Page and Send Work, and prints the one student's card. Answers with what is on it. */
export async function makeCard(page) {
  // The printer: what is on the paper. The code and the password are its last words.
  await page.addInitScript(() => {
    globalThis.print = () => {
      globalThis.printed = [...document.querySelectorAll('strong')].map(({ textContent }) => textContent);
      dispatchEvent(new Event('afterprint'));
    };
  });
  await page.goto('/class-settings?manage=student-page');
  await page.getByRole('switch', { name: 'Student Page' }).click();
  await page.getByRole('switch', { name: 'Send Work' }).click();
  await isSaved(page);
  await button(page, 'Make and Print 1 Card').click();
  const printed = () => page.evaluate(() => globalThis.printed ?? []);
  await expect.poll(async () => (await printed()).length, { timeout: 20_000 }).toBeGreaterThan(0);
  const [code, password] = (await printed()).slice(-2);
  return { code, password };
}

/** A piece of work that asks for a photo. Answers with the class's id. */
export async function askForIt(page) {
  const course = await askForPhoto(page, WORK);
  await isSaved(page);
  return course;
}

/** The student's own phone opens their page with the card, and hands in a made-up photo. */
export async function handInPhoto(phone, { code, password }) {
  await phone.goto(`/s/#${code}`);
  await phone.getByLabel('Password').fill(password);
  await button(phone, 'Yes').click();
  const photo = await madeUpPage(phone);
  await choosePhoto(phone, WORK, photo);
  await pressHandIn(phone);
  await saysHandedIn(phone);
  return photo;
}

/** On another of the teacher's devices the photo is in, and opens. */
export async function photoIsSeen(page, course, photo) {
  await page.goto(`/gradebook?course=${course}`);
  await seesPhoto(page, WORK, photo);
}

/** Every student of the class open in Class Settings, for good, with their card and what they handed in: the class alone
    would keep them 30 days. */
export async function deleteStudents(page) {
  await page.getByRole('tab', { name: 'Students' }).click();
  await expect(button(page, 'Add Student')).toBeVisible();
  const [more, forGood] = [page.getByRole('button', { name: /^More for / }), button(page, 'Delete Permanently…')];
  for (let many = await more.count(); many > 0; many -= 1) {
    await more.first().click();
    await page.getByRole('menuitem', { name: 'Withdraw' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Withdraw' }).click();
    await expect(more).toHaveCount(many - 1);
  }
  for (let many = await forGood.count(); many > 0; many -= 1) {
    await forGood.first().click();
    await button(page.getByRole('dialog'), 'Delete Permanently').click();
    await expect(forGood).toHaveCount(many - 1);
  }
  await isSaved(page);
}

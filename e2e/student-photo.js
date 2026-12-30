// A student hands in a photo, and their teacher sees it: the screens both pass through, for the check of the live site
// (e2e-live/) and the save tests (e2e-saves/).
import { expect } from '@playwright/test';

/** A made-up page of writing, sharp and light enough that the student's page doesn't question it. No two are the same
    width. */
export async function madeUpPage(page) {
  const width = 800 + (Date.now() % 400);
  const address = await page.evaluate(wide => {
    const sheet = Object.assign(document.createElement('canvas'), { width: wide, height: 1200 });
    const pen = sheet.getContext('2d');
    pen.fillStyle = '#ffffff';
    pen.fillRect(0, 0, wide, 1200);
    pen.fillStyle = '#111111';
    pen.font = '28px sans-serif';
    for (let line = 1; line < 28; line += 1)
      pen.fillText('A made-up page of a lab report, for a check. '.repeat(3), 40, line * 42);
    return sheet.toDataURL('image/jpeg', 0.9);
  }, width);
  const file = { name: 'page.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(address.split(',')[1], 'base64') };
  return { file, shape: width / 1200 };
}

const press = (on, name) => on.getByRole('button', { name, exact: true }).filter({ visible: true });

/** A new piece of work, out of points, that asks students for a photo. Its class has Send Work on. `category`: in a class
    that has them. Answers with the class's id. */
export async function askForPhoto(page, title, category = null) {
  await page.goto('/gradebook');
  const start = page.getByRole('link', { name: '+ New Assessment' }).first();
  const course = new URL(await start.getAttribute('href'), page.url()).searchParams.get('course');
  await start.click();
  await page.getByRole('textbox', { name: 'Assignment Title' }).fill(title);
  if (category) await page.getByRole('combobox', { name: 'Category' }).selectOption(category);
  await press(page, 'Points').click();
  await page
    .getByRole('group', { name: 'Do Students Send You Their Work?' })
    .getByRole('button', { name: 'Yes' })
    .click();
  await press(page, 'Create Assessment').click();
  await expect(titleOf(page, title)).toBeVisible();
  return course;
}
const titleOf = (page, title) => page.getByRole('button', { name: new RegExp(`^${title}`) });

/** Chooses the photo for a piece of work, up to the last button. */
export async function choosePhoto(phone, title, { file }) {
  // New work is due in a week, so it is under Coming Up.
  await phone
    .getByRole('button', { name: /^Coming Up/ })
    .filter({ visible: true })
    .first()
    .click();
  await press(phone.getByRole('article', { name: title }), 'Hand In Work').click();
  await phone.locator('input.sp-send-input:not([capture])').first().setInputFiles(file);
  const [handIn, anyway] = [press(phone, 'Hand In'), press(phone, 'Use It Anyway')];
  await expect(handIn.and(phone.locator(':enabled')).or(anyway).first()).toBeVisible();
  if (await anyway.isVisible()) await anyway.click();
  await expect(handIn).toBeEnabled();
}

export const pressHandIn = phone => press(phone, 'Hand In').click();
/** The student is told it is in, and not "Not Handed In Yet". */
export const saysHandedIn = phone =>
  expect(phone.getByRole('heading', { name: 'Handed In', exact: true }).filter({ visible: true }).first()).toBeVisible({
    timeout: 30_000,
  });

/** On the Gradebook, opens the Grader on the first student: their work is in, and the picture itself is there. */
export async function seesPhoto(page, title, { shape }) {
  const column = await titleOf(page, title).getAttribute('data-title');
  await page.locator(`[data-row][data-column="${column}"]`).first().click();
  await expect(page.getByRole('button', { name: /^Handed In .* 1 photo$/ })).toBeVisible({ timeout: 20_000 });
  const sheet = page.getByRole('region', { name: 'Student Work' }).getByRole('figure', { name: 'Page 1 of 1' });
  const shown = () =>
    sheet
      .getByRole('img')
      .evaluate(img => (img.complete && img.naturalWidth ? img.naturalWidth / img.naturalHeight : 0));
  await expect.poll(shown, { timeout: 20_000 }).toBeCloseTo(shape, 1);
}

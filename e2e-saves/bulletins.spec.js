// Bulletins on the computer page: in the class that is open and no other, the photo there to be opened on another device, and
// one deleted on another device gone. The rest, on the phone page, is phone-bulletins.spec.js. The new layer only.
import { randomUUID } from 'node:crypto';
import { ask, quoted } from './local-database.js';
import { deviceOn } from './new/device.js';
import { expect, signInAs, signOut, test as base } from './saves.js';
import { usualAfter } from './usual-class.js';
import { IS_NEW, TEACHER } from './where.js';

const test = base.extend({ database: usualAfter });
test.skip(!IS_NEW, 'The new layer only');

const cards = page => page.getByRole('article');
const card = (page, words) => cards(page).filter({ hasText: words });
const bar = page => page.getByRole('button', { name: /^Write to/ });
const form = page => page.getByRole('form');
const words = page => form(page).getByRole('textbox', { name: 'Words', exact: true });
const button = (page, name) => page.getByRole('button', { name, exact: true });

/** What a class's bulletins say, the oldest first. */
const said = async course =>
  JSON.parse(
    await ask(`select coalesce(json_agg(words order by posted_at), '[]') from fv.bulletin
                where class_id = ${quoted(course)} and gone_at is null`),
  );

/** A class with one student, open at its Bulletins. */
async function classOf(page, database, p_name) {
  const id = await database.call('create_course', { p_name, p_grade_level: '8' });
  await database.call('create_student_and_enroll', { p_course_id: id, p_first_name: 'Una', p_last_name: 'Vale' });
  await page.goto('/bulletins');
  await page.getByLabel('Select course').selectOption(id);
  await expect(bar(page)).toContainText(p_name);
  return id;
}

test('a bulletin goes to the class that is open, and what was half written for another stays there', async ({
  page,
  database,
}) => {
  const [half, whole] = [`For the first class ${randomUUID()}`, `For the second ${randomUUID()}`];
  const one = await classOf(page, database, 'Bulletins One');
  await bar(page).click();
  await words(page).fill(half);
  const two = await classOf(page, database, 'Bulletins Two');
  await bar(page).click();
  await expect(words(page)).toHaveValue('');
  await words(page).fill(whole);
  await button(form(page), 'Post').click();
  await expect.poll(() => said(two)).toEqual([whole]);
  expect(await said(one)).toEqual([]);

  await page.getByLabel('Select course').selectOption(one);
  await expect(words(page)).toHaveValue(half); // its box is open again
  await expect(card(page, whole)).toHaveCount(0);
});

/** A picture 320 wide. */
async function picture(page) {
  const text = await page.evaluate(() => {
    const board = Object.assign(document.createElement('canvas'), { width: 320, height: 200 });
    board.getContext('2d').fillRect(20, 20, 90, 60);
    return board.toDataURL('image/jpeg').split(',')[1];
  });
  return { name: 'Trip Form.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(text, 'base64') };
}

test('a photo on a bulletin opens on another device, whole', async ({
  page,
  database,
  browser,
  contextOptions,
  baseURL,
}, info) => {
  const text = `The form to sign ${randomUUID()}`;
  const id = await classOf(page, database, 'Bulletins Photo');
  await bar(page).click();
  await words(page).fill(text);
  const chooser = page.waitForEvent('filechooser');
  await button(page, 'Add a File').click();
  await (await chooser).setFiles([await picture(page)]);
  await expect(form(page).getByRole('listitem')).toHaveCount(1);
  await button(form(page), 'Post').click();
  await expect.poll(() => said(id)).toEqual([text]);
  await expect(button(page, 'All changes saved')).toBeAttached({ timeout: 45_000 });

  const context = await browser.newContext({ ...contextOptions, baseURL, serviceWorkers: 'block' });
  const other = await context.newPage();
  await signInAs(other, TEACHER, { sent: [], onSave: null });
  await other.goto('/bulletins');
  await other.getByLabel('Select course').selectOption(id);
  const link = card(other, text)
    .getByRole('link', { name: /Trip Form/ })
    .first();
  await expect(link).toHaveAttribute('href', /./);
  const opens = other.waitForEvent('popup');
  await link.click();
  await expect((await opens).locator('img')).toHaveJSProperty('naturalWidth', 320);
  await signOut(other, info);
  await context.close();
});

test('a bulletin deleted on another device goes from the page, and an edit here doesn’t bring it back', async ({
  page,
  database,
}) => {
  const text = `Posted, then gone ${randomUUID()}`;
  const id = await classOf(page, database, 'Bulletins Gone');
  await bar(page).click();
  await words(page).fill(text);
  await button(form(page), 'Post').click();
  await expect.poll(() => said(id)).toEqual([text]);
  await card(page, text).getByRole('button', { name: 'More' }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await words(page).fill(`${text}, changed`);

  const teacher = await ask(`select id from auth.users where email = ${quoted(TEACHER)}`);
  const elsewhere = await deviceOn(teacher, id);
  await elsewhere.send();
  const [bulletin] = elsewhere.things.list(id, 'bulletin');
  elsewhere.things.remove(id, 'bulletin', bulletin.id);
  await elsewhere.send();
  expect(await said(id)).toEqual([]);

  await button(form(page), 'Save').click();
  await expect(card(page, text)).toHaveCount(0, { timeout: 45_000 });
  expect(await said(id)).toEqual([]);
});

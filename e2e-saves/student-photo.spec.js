// A photo a student hands in from their own page, in the app's own screens: with internet, and with none until they press
// Try Again. The file is read back from the storage, once, and the teacher opens it.
import { askForPhoto, choosePhoto, madeUpPage, pressHandIn, saysHandedIn, seesPhoto } from '../e2e/student-photo.js';
import { stored } from './files.js';
import { ask, quoted } from './local-database.js';
import { expect, test } from './saves.js';
import { openStudent } from './student.js';
import { SERVER } from './where.js';

/** Where each photo of a piece of work is kept, of those handed in. */
const photosOn = async title =>
  JSON.parse(
    await ask(`select coalesce(json_agg(f.path), '[]') from submission s join submission_file f on f.submission_id = s.id
      join assessment a on a.id = s.assessment_id where a.title = ${quoted(title)} and s.state = 'sent'`),
  );

/** Ada's phone, on the photo just chosen for a new piece of work. */
async function withPhoto({ page, database, browser }, title) {
  await database.call('set_course_send_work', { p_course_id: database.course, p_patch: { send_work: true } });
  await page.reload();
  await askForPhoto(page, title, 'Class Work');
  await expect(page.getByRole('button', { name: 'All changes saved' })).toBeVisible();
  const phone = await openStudent(browser, database, { first: 'Ada', number: '9000001' });
  const photo = await madeUpPage(phone);
  await choosePhoto(phone, title, photo);
  return { phone, photo };
}

/** One photo is in, and its file is whole. */
async function isInOnce(title) {
  await expect.poll(() => photosOn(title)).toHaveLength(1);
  const [path] = await photosOn(title);
  expect(stored(`student-photos/${path}`)?.length).toBeGreaterThan(10_000);
}

test('a student hands in a photo, and the teacher opens it', async ({ page, database, browser }) => {
  const title = 'Photo Lab';
  const { phone, photo } = await withPhoto({ page, database, browser }, title);
  await pressHandIn(phone);
  await saysHandedIn(phone);
  await isInOnce(title);
  await page.goto(`/gradebook?course=${database.course}`);
  await seesPhoto(page, title, photo);
  await phone.context().close();
});

test('a photo handed in with no internet stays on the phone, and Try Again hands it in once', async ({
  page,
  database,
  browser,
}) => {
  const title = 'Offline Photo';
  const { phone, photo } = await withPhoto({ page, database, browser }, title);
  const cut = SERVER.url + '/**';
  const refuse = route => route.abort('internetdisconnected');
  await phone.context().route(cut, refuse);
  await pressHandIn(phone);
  const again = phone.getByRole('button', { name: 'Try Again' }).filter({ visible: true });
  await expect(again).toBeVisible({ timeout: 30_000 });
  expect(await photosOn(title)).toEqual([]);
  await phone.context().unroute(cut, refuse);
  await again.click();
  await saysHandedIn(phone);
  await isInOnce(title);
  await page.goto(`/gradebook?course=${database.course}`);
  await seesPhoto(page, title, photo);
  await phone.context().close();
});

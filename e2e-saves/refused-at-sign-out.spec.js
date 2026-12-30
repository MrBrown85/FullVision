// Photos a teacher added that the server turned down after they had gone on stay on the device. Sign Out would delete them,
// so it asks first, as it does about what has yet to be sent. The new layer only.
import { ask, quoted } from './local-database.js';
import { answerPage, expect, signOut, test } from './saves.js';
import { openUsualNext } from './usual-class.js';
import { IS_NEW, SERVER, STUDENT_PAGE, TEACHER } from './where.js';

test.skip(!IS_NEW, 'The new layer only');

const LOSES = '1 change hasn’t reached the server yet. If you sign out now, it will be lost.';
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' };
const SLOW = { timeout: 60_000 };
const button = (page, name) => page.getByRole('button', { name, exact: true });

/** A class with one student, whose photos are taken for one piece. */
async function classOf(database, name) {
  const course = await database.call('create_course', { p_name: name, p_grade_level: '8' });
  const work = { p_course_id: course, p_title: 'Leaf Lab', p_score_mode: 'points', p_max_points: 10 };
  const lab = await database.call('create_assessment', work);
  const student = { p_course_id: course, p_first_name: 'Nora', p_last_name: 'Pike' };
  const { enrollment_id: nora } = await database.call('create_student_and_enroll', student);
  await ask(`update fv.class set student_page = true, send_work = true where id = ${quoted(course)};
    update fv.assessment set takes = array['photos'] where id = ${quoted(lab)}`);
  await openUsualNext(database);
  return { course, lab, nora };
}

/** The student hands in one photo first. Only their own page can, so it is written straight in. */
async function handIn({ course, lab, nora }) {
  const id = await ask(`select public._work_begin(${quoted(course)}, ${quoted(lab)}, ${quoted(nora)}, 'student', 'new',
    null, '[{"width": 90, "height": 60}]', null, null, false, null, gen_random_uuid())`);
  await ask(`update submission set state = 'sent', sent_at = now() where id = ${quoted(id)}`);
}

async function photo(page) {
  const address = await page.evaluate(() =>
    Object.assign(document.createElement('canvas'), { width: 610, height: 200 }).toDataURL('image/jpeg'),
  );
  return { name: 'IMG_0042.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(address.split(',')[1], 'base64') };
}

/** Work can't be sent until this is called, and then all of it goes. */
function cutOff(saves) {
  let isCut = true;
  saves.onSave = async ({ name, route, land }) =>
    name === 'handin here' && isCut ? route.abort('connectionreset').catch(() => {}) : (await land())();
  return () => (isCut = false);
}

/** How many pieces of turned-down work this browser keeps. */
const keptHere = page =>
  page.evaluate(async () => {
    const done = asked => new Promise(resolve => (asked.onsuccess = () => resolve(asked.result)));
    let count = 0;
    for (const { name } of await indexedDB.databases()) {
      if (!/^fullvision [^ ]+$/.test(name)) continue;
      const database = await done(indexedDB.open(name));
      if (database.objectStoreNames.contains('refused'))
        count += await done(database.transaction('refused').objectStore('refused').count());
      database.close();
    }
    return count;
  });

test('on the computer, Sign Out asks before it deletes photos that were turned down, and Cancel keeps them', async ({
  page,
  database,
  saves,
}) => {
  const name = 'Turned Down, Leaving';
  const place = await classOf(database, name);
  // This device hasn't heard of the class yet.
  await page.goto('/gradebook');
  await page.getByRole('combobox', { name: 'Select course' }).selectOption({ label: name });
  await expect(page.getByText('Leaf Lab').first()).toBeVisible();
  await page.goto(`/add-work?course=${place.course}&assessment=${place.lab}`);
  const own = page
    .locator('[data-student]')
    .filter({ has: page.getByRole('rowheader', { name: 'Nora Pike', exact: true }) });
  await expect(own).toContainText('Nothing in');
  const chooser = page.waitForEvent('filechooser');
  await own.getByRole('button', { name: /^Choose files for / }).click();
  await (await chooser).setFiles([await photo(page)]);
  await expect(own.locator('[data-placed]')).toHaveCount(1);
  const connect = cutOff(saves);
  await page.getByRole('button', { name: /^Add Work for \d+ Students?$/ }).click();
  await expect(own).toContainText('Adding…');
  await page.goto('about:blank');
  await handIn(place);
  connect();
  await page.goto(`/gradebook?course=${place.course}`);
  await expect(button(page, "Some changes couldn't be saved").first()).toBeAttached(SLOW);
  // On another page, and after a reload, with another class open.
  await page.goto('/dashboard');
  await page.reload();

  const box = page.getByRole('alertdialog', { name: 'Unsaved Changes' });
  const pressSignOut = async () => {
    await button(page, 'Account menu').click();
    await page.getByRole('menuitem', { name: 'Sign Out' }).click();
  };
  await pressSignOut();
  await expect(box).toContainText(LOSES);
  await button(box, 'Cancel').click();
  await expect(box).toBeHidden();
  expect(await keptHere(page)).toBe(1);
  await pressSignOut();
  await button(box, 'Sign Out Anyway').click();
  await expect(page).toHaveURL(/login/);
  expect(await keptHere(page)).toBe(0);
});

test('on the phone, Sign Out asks before it deletes photos that were turned down, and Cancel keeps them', async ({
  browser,
  contextOptions,
  database,
  saves,
}, info) => {
  const name = 'Turned Down, Phone';
  const place = await classOf(database, name);
  const context = await browser.newContext({ ...contextOptions, ...PHONE });
  const page = await context.newPage();
  await answerPage(page, saves);
  const app = `${STUDENT_PAGE}/teacher-mobile/index.html`;
  await page.goto(app);
  await page.locator('#m-si-email').fill(TEACHER);
  await page.locator('#m-si-password').fill(SERVER.password);
  await page.locator('#m-si-submit').click();
  await page.locator('[data-action="m-class-switch"]').first().click();
  await page.locator('.m-class-row', { hasText: name }).click();
  await expect(page.locator('#m-app .m-tabbar-name').first()).toHaveText(name);
  await page.locator('.m-tab-item[data-tab="grade"]').click();
  await page.locator('.m-seg-btn[data-val="all"]').click();
  await page.locator(`#m-grade-list .m-tg-row[data-aid="${place.lab}"]`).click();
  await page.locator('.m-swiper-card [data-action="m-add-work"]').first().click();
  const camera = page.locator('#m-addwork');
  await camera.locator('.m-addwork-input').setInputFiles([await photo(page)]);
  await expect(camera.locator('.m-addwork-taken')).toHaveCount(1);
  const connect = cutOff(saves);
  await camera.locator('[data-aw="save"]').click();
  await expect(camera).toHaveCount(0, SLOW);
  await handIn(place);
  connect();
  await expect(page.locator('.tb-sync-dot').first()).toHaveClass(/error/, SLOW);

  const asked = [];
  let answer = 'dismiss';
  page.on('dialog', box => {
    asked.push(box.message());
    return box[answer]();
  });
  await page.goto(app);
  await page.locator('.m-tab-item[data-tab="students"]').click();
  const pressSignOut = async () => {
    await page.locator('[data-action="m-settings"]:visible').first().click();
    await page.locator('[data-action="m-sign-out"]').click();
  };
  await pressSignOut();
  await expect.poll(() => asked, SLOW).toEqual([`${LOSES} Sign out anyway?`]);
  expect(await keptHere(page)).toBe(1);
  answer = 'accept';
  await expect(page.locator('[data-action="m-sign-out"]')).toHaveCount(0);
  await pressSignOut();
  await expect(page).toHaveURL(/login/);
  expect(await keptHere(page)).toBe(0);
  await signOut(page, info);
  await context.close();
});

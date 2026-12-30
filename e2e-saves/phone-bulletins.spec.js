// Bulletins on the phone app: each is in the class once, with its words, its choices and its photo, and so is each change
// to it. Read back from the database.
import { randomUUID } from 'node:crypto';
import { expect, test as base } from './saves.js';
import { ask, quoted } from './local-database.js';
import { answerPage, signOut } from './saves.js';
import { IS_NEW, SERVER, STUDENT_PAGE, TEACHER } from './where.js';

const APP = `${STUDENT_PAGE}/teacher-mobile/index.html`;
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' };

const test = base.extend({
  phone: async ({ browser, contextOptions, database, saves }, use, info) => {
    const context = await browser.newContext({ ...contextOptions, ...PHONE });
    const page = await context.newPage();
    await answerPage(page, saves);
    await page.goto(APP);
    await page.locator('#m-si-email').fill(TEACHER);
    await page.locator('#m-si-password').fill(SERVER.password);
    await page.locator('#m-si-submit').click();
    await openBulletins(page);
    await use(page);
    await signOut(page, info);
    await context.close();
    await ask(`delete from public.bulletin where course_id = ${quoted(database.course)}`);
  },
  /** The database itself turns down a bulletin that says these words, for a while. */
  refusal: async ({}, use) => {
    const [table, says] = IS_NEW ? ['fv.bulletin', 'words'] : ['public.bulletin', 'body'];
    const stop = () => ask(`alter table ${table} drop constraint if exists refused_by_the_test`);
    const start = words =>
      ask(`alter table ${table} add constraint refused_by_the_test check (${says} <> ${quoted(words)}) not valid`);
    await use({ start, stop });
    await stop();
  },
});

async function openBulletins(page) {
  await page.locator('.m-tab-item[data-tab="bulletins"]').click();
  await expect(page.locator('[data-m-bulletin="write"]')).toBeVisible();
}

/** Every bulletin the class has, the oldest first. */
const stored = async course =>
  JSON.parse(
    await ask(`select coalesce(json_agg(b order by b.posted_at), '[]') from (
      select id, kind, body, link_url, link_title, pinned, pinned_until, assessment_id, reactions_on, posted_at
        from public.bulletin where course_id = ${quoted(course)}) b`),
  );
/** How many bulletins there are, and what each says. */
const said = async course => (await stored(course)).map(({ body }) => body);

/** A day in the class's own time, so many from today. */
const dayAfter = days =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Vancouver' }).format(Date.now() + days * 86_400_000);

const bubble = (page, words) => page.locator('.m-bubble-item', { hasText: words });
const sheet = page => page.locator('#m-bulletin-write');
const post = page => sheet(page).locator('[data-m-bulletin="post"]').click();

async function write(page, words) {
  await page.locator('[data-m-bulletin="write"]').click();
  await sheet(page).locator('#m-bulletin-words').fill(words);
}

/** Posts a reminder with everything a teacher can set. Answers with it as the class has it. */
async function postReminder(page, database) {
  const words = `Bring your lab form ${randomUUID()}`;
  await write(page, words);
  await sheet(page).locator('[data-kind="reminder"]').click();
  await sheet(page).locator('#m-bulletin-until').fill(dayAfter(3));
  await sheet(page).locator('#m-bulletin-linked').selectOption({ label: 'Points Quiz' });
  await sheet(page).locator('[data-m-bulletin="add-link"]').click();
  await sheet(page).locator('#m-bulletin-link-url').fill('https://example.com');
  await sheet(page).locator('#m-bulletin-link-name').fill('The Form');
  await sheet(page).locator('#m-bulletin-react').check();
  await post(page);
  await expect.poll(() => said(database.course)).toEqual([words]);
  await expect(bubble(page, words).locator('[data-m-bulletin="more"]')).toBeVisible();
  const [reminder] = await stored(database.course);
  return reminder;
}

async function choose(page, words, what) {
  await bubble(page, words).locator('[data-m-bulletin="more"]').click();
  await page.locator(`.m-bulletin-menu [data-m-bulletin="${what}"]`).click();
}

test('a bulletin posted on the phone is there once, with its words, its class and every choice', async ({
  phone,
  database,
}) => {
  const reminder = await postReminder(phone, database);
  expect(reminder).toMatchObject({
    kind: 'reminder',
    link_url: 'https://example.com',
    link_title: 'The Form',
    pinned: true,
    pinned_until: dayAfter(3),
    assessment_id: await database.work('Points Quiz'),
    reactions_on: true,
  });
  await phone.reload();
  await expect(bubble(phone, reminder.body)).toHaveCount(1);
});

test('an edit changes what was typed, and nothing else of the one bulletin', async ({ phone, database, saves }) => {
  const reminder = await postReminder(phone, database);
  const words = `Bring it signed ${randomUUID()}`;
  await choose(phone, reminder.body, 'edit');
  await sheet(phone).locator('#m-bulletin-words').fill(words);
  await sheet(phone).locator('[data-m-bulletin="save"]').click();
  await expect.poll(() => said(database.course)).toEqual([words]);
  expect(await stored(database.course)).toEqual([{ ...reminder, body: words }]);
  // Another device's change to anything else would stand: only the words were sent.
  const [edit, ...more] = saves.sent.filter(({ name }) => name === 'edit_bulletin');
  expect([edit.body.p_patch, more]).toEqual([{ body: words }, []]);
});

test('a reminder is unpinned, and pinned again with no last day', async ({ phone, database }) => {
  const reminder = await postReminder(phone, database);
  const now = async () =>
    (await stored(database.course)).map(({ id, ...more }) => [id, more.pinned, more.pinned_until]);
  await choose(phone, reminder.body, 'pin');
  await expect.poll(now).toEqual([[reminder.id, false, null]]);
  await expect(phone.locator('.sp-bulletin-pinbar')).toHaveCount(0);
  await choose(phone, reminder.body, 'pin');
  await expect.poll(now).toEqual([[reminder.id, true, null]]);
});

test('a deleted bulletin is gone, and the other one stays', async ({ phone, database }) => {
  const reminder = await postReminder(phone, database);
  const other = `Library today ${randomUUID()}`;
  await write(phone, other);
  await post(phone);
  await expect.poll(() => said(database.course)).toEqual([reminder.body, other]);
  await choose(phone, reminder.body, 'delete');
  await phone.locator('.m-bulletin-confirm-ok').click();
  await expect.poll(() => said(database.course)).toEqual([other]);
});

test('one the server refuses comes back into the box, and is there once when it is posted again', async ({
  phone,
  database,
  saves,
  refusal,
}) => {
  // The database gives back the refused row's words. A 401 there, in an id by chance, was once read as signed out.
  const words = `Refused once 8401 ${randomUUID()}`;
  await refusal.start(words);
  let isAnswered = () => {};
  const answered = new Promise(resolve => (isAnswered = resolve));
  saves.onSave = async ({ name, land }) => {
    const tell = await land();
    if (name === 'post_bulletin') isAnswered();
    return tell();
  };
  await write(phone, words);
  await post(phone);
  await answered;
  await expect(bubble(phone, words)).toHaveCount(0);
  expect(await said(database.course)).toEqual([]);
  await phone.locator('[data-m-bulletin="write"]').click();
  await expect(sheet(phone).locator('#m-bulletin-words')).toHaveValue(words);
  await refusal.stop();
  await post(phone);
  await expect.poll(() => said(database.course)).toEqual([words]);
});

test('one still on its way when the teacher leaves is there once', async ({ phone, database, saves }) => {
  const words = `On its way ${randomUUID()}`;
  let isAsked = () => {};
  const asked = new Promise(resolve => (isAsked = resolve));
  saves.onSave = async ({ name, land }) => (name === 'post_bulletin' ? isAsked() : (await land())());
  await write(phone, words);
  await post(phone);
  await asked;
  await phone.goto('about:blank');
  expect(await said(database.course)).toEqual([]);
  saves.onSave = null;
  await phone.goto(APP);
  await expect.poll(() => said(database.course)).toEqual([words]);
  await expect(bubble(phone, words).locator('[data-m-bulletin="more"]')).toBeVisible();
  expect(await said(database.course)).toEqual([words]);
});

test('one sent twice, its first answer lost, is there once', async ({ phone, database, saves }) => {
  const words = `Sent twice ${randomUUID()}`;
  let sent = 0;
  saves.onSave = async ({ name, route, land }) => {
    const tell = await land();
    if (name !== 'post_bulletin') return tell();
    sent += 1;
    return sent === 1 ? route.abort('connectionfailed') : tell();
  };
  await write(phone, words);
  await post(phone);
  await expect.poll(() => sent, { timeout: 40_000 }).toBeGreaterThan(1);
  expect(await said(database.course)).toEqual([words]);
  await expect(bubble(phone, words).locator('[data-m-bulletin="more"]')).toBeVisible();
});

/** A picture of a board, drawn in the page. */
async function boardPhoto(page) {
  const picture = await page.evaluate(() => {
    const board = Object.assign(document.createElement('canvas'), { width: 800, height: 500 });
    board.getContext('2d').fillRect(100, 100, 300, 200);
    return board.toDataURL('image/jpeg').split(',')[1];
  });
  return { name: 'IMG_0042.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(picture, 'base64') };
}

test('a photo posted with no internet goes up when the app is next open, and is there once', async ({
  phone,
  database,
}) => {
  const words = `On the board ${randomUUID()}`;
  const photo = await boardPhoto(phone);
  await phone.context().setOffline(true);
  await phone.locator('[data-m-bulletin="photo"]').click();
  await phone.locator('#m-bulletin-camera input[type=file]').setInputFiles(photo);
  await phone.locator('#m-bulletin-caption').fill(words);
  await phone.locator('[data-m-bulletin-cam="post"]').click();
  await expect(bubble(phone, words)).toContainText('Not Sent Yet');
  await phone.locator('.m-tab-item[data-tab="students"]').click(); // it opens there next time, and sends all the same
  await phone.close();
  expect(await said(database.course)).toEqual([]);

  const again = await phone.context().newPage();
  await phone.context().setOffline(false);
  await again.goto(APP);
  const photos = async () =>
    JSON.parse(
      await ask(`select coalesce(json_agg(json_build_array(b.body, f.title, f.status)), '[]')
        from public.bulletin b join public.bulletin_file f on f.bulletin_id = b.id
       where b.course_id = ${quoted(database.course)}`),
    );
  await expect.poll(photos, { timeout: 40_000 }).toEqual([[words, 'Photo', 'ready']]);
  expect(await said(database.course)).toEqual([words]);
});

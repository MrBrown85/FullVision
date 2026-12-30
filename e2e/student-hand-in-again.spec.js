import { test, expect } from '@playwright/test';
import { resolve } from 'node:path';
import { PHONE, TODAY, serve, fits, routes } from './student-card-fake.js';
import { WORK, fakeStudentSubmit, sampleCard } from '../tests/helpers/fake-student-submit.js';

/* The last call of a hand-in fails while the phone is online (the server's read of the photo stalled, HTTP 500): the
   page asks it again by itself. The function is its own handler over a stand-in database and bucket, as in
   e2e/student-send-wired.spec.js. */

const PHOTO = resolve('assets/sample-work/cell-lab-cece-1.jpg');
const STORAGE = 'https://e2e-test.supabase.co/storage/v1';
const STORAGE_CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type',
  'access-control-allow-methods': 'GET, PUT, OPTIONS',
};

test.use(PHONE);

/* Signs in and hands in one photo. `fails(n)`: whether the n-th send-finish gets a 500, a second late. */
async function handIn(page, fails, note) {
  const fn = fakeStudentSubmit({
    cards: [sampleCard(TODAY)],
    sendWork: { [WORK.fair]: { students_send: 'photos_files', open: true } },
    storeBase: STORAGE,
  });
  let finishes = 0;
  const posts = await serve(page, fn, {
    answer: async body => {
      if (body.route !== 'send-finish' || !fails(++finishes)) return null;
      await new Promise(r => setTimeout(r, 1000));
      return { status: 500, json: { ok: false, error: 'server' } };
    },
  });
  const uploads = [];
  const sent = [];
  await page.route(STORAGE + '/**', async route => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: STORAGE_CORS });
    if (req.method() === 'PUT') {
      uploads.push(new URL(req.url()).pathname);
      sent.push(req.postDataBuffer());
      const type = req.headers()['content-type'];
      const status = fn.world.phoneUpload(req.url(), new Uint8Array(req.postDataBuffer()), type);
      return route.fulfill({ status, headers: { ...STORAGE_CORS, 'content-type': 'application/json' }, body: '{}' });
    }
    const got = fn.world.phoneDownload(req.url());
    return route.fulfill({
      status: got.status,
      headers: { ...STORAGE_CORS, 'content-type': 'image/jpeg' },
      body: Buffer.from(got.bytes || []),
    });
  });
  // Playwright can't read a Blob that WebKit sends: it goes up as its bytes.
  await page.addInitScript(() => {
    const { fetch } = window;
    window.fetch = async (url, init) =>
      fetch(url, init?.body instanceof Blob ? { ...init, body: await init.body.arrayBuffer() } : init);
  });
  await page.goto('/s/#P3R8-WDK4');
  await page.getByLabel('Student Number').fill('0123456');
  await page.getByRole('button', { name: 'Yes' }).click();
  await page.getByRole('button', { name: 'Coming Up 1' }).click();
  await page
    .locator('.sp-piece', { hasText: 'Science Fair Proposal' })
    .getByRole('button', { name: 'Hand In Work' })
    .click();
  await page.locator('input.sp-send-input:not([capture])').setInputFiles(PHOTO);
  if (note) await page.getByLabel('Note for Your Teacher').fill(note);
  await page.getByRole('button', { name: 'Hand In' }).click();
  const asked = route => routes(posts).filter(r => r === route).length;
  // What the teacher's side has: one hand-in with its photo and thumbnail in the bucket, each uploaded once.
  const oneHandIn = () => {
    const subs = [...fn.world.subs.values()];
    expect(subs.map(s => [s.state, s.files.length])).toEqual([['sent', 1]]);
    expect(fn.world.objects.size).toBe(2);
    expect(uploads).toHaveLength(2);
    expect(new Set(uploads).size).toBe(2);
  };
  // The photo handed in, by its bytes as the storage holds it: thumbnails left out.
  const photoIn = () => {
    const [sub, ...more] = [...fn.world.subs.values()].filter(x => x.state === 'sent');
    expect(more).toEqual([]);
    const [path] = [...fn.world.objects.keys()].filter(k => k.includes(sub.id) && !/-thumb\.jpg$/.test(k));
    return Buffer.from(fn.world.objects.get(path).bytes);
  };
  return {
    asked,
    oneHandIn,
    photoIn,
    noteIn: () => [...fn.world.subs.values()].find(x => x.state === 'sent').note,
    sent,
    handIns: () => [...fn.world.subs.values()].filter(s => s.state === 'sent').length,
  };
}

test('the last step of a hand-in fails once: the student sees Handed In without touching anything', async ({
  page,
}) => {
  const { asked, oneHandIn } = await handIn(page, n => n === 1);
  await expect(page.getByRole('button', { name: 'Handing In…' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Handed In', exact: true })).toBeVisible({ timeout: 10_000 });
  expect([asked('send-start'), asked('send-finish')]).toEqual([1, 2]);
  oneHandIn();
});

test('the last step fails every time: the words are true, and Try Again hands the work in once', async ({ page }) => {
  test.setTimeout(60_000);
  let down = true;
  const { asked, oneHandIn, handIns } = await handIn(page, () => down);
  // Four tries, a second each, with 2, 5 and 10 seconds between them.
  await expect(page.getByRole('heading', { name: 'Not Handed In Yet' })).toBeVisible({ timeout: 35_000 });
  await expect(page.locator('.sp-send-line')).toHaveText(
    'Your photo is saved on this phone. The work was not handed in. Try again later, or ask your teacher.',
  );
  await fits(page);
  if (process.env.S0W1S_SHOTS) await page.screenshot({ path: process.env.S0W1S_SHOTS + '/not-handed-in-online.png' });
  expect(asked('send-finish')).toBe(4);
  expect(handIns()).toBe(0);
  down = false;
  await page.getByRole('button', { name: 'Try Again' }).click();
  await expect(page.getByRole('heading', { name: 'Handed In', exact: true })).toBeVisible();
  oneHandIn();
});

test('another photo chosen while the hand-in waits: the photo shown is the photo handed in, and Replace changes it after', async ({
  page,
}) => {
  const OTHER = resolve('assets/sample-work/cell-lab-jas-1.jpg');
  const { asked, oneHandIn, photoIn, noteIn, sent } = await handIn(page, n => n === 1, 'My plan.');
  await expect.poll(() => asked('send-finish')).toBe(1);
  await expect(page.getByRole('button', { name: 'Handing In…' })).toBeVisible();
  const chooser = page.locator('input.sp-send-input:not([capture])');
  await expect(chooser).toBeDisabled();
  await expect(page.getByLabel('Note for Your Teacher')).toBeDisabled();
  await fits(page);
  if (process.env.S0W1S_SHOTS) await page.screenshot({ path: process.env.S0W1S_SHOTS + '/handing-in.png' });
  // A chooser the student had open already still answers.
  await page.locator('.sp-send fieldset').evaluate(el => (el.disabled = false));
  await page.getByLabel('Note for Your Teacher').fill('A new plan.');
  await chooser.setInputFiles(OTHER);
  await expect(page.getByRole('heading', { name: 'Handed In', exact: true })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole('img', { name: /^Page \d/ })).toHaveCount(1);
  oneHandIn();
  expect(noteIn()).toBe('My plan.');
  const first = photoIn();
  // Of the two uploads, the photo is the larger.
  const photoOf = list => list.reduce((a, b) => (b.length > a.length ? b : a));
  expect(first.equals(photoOf(sent))).toBe(true);

  await page.getByRole('button', { name: 'Back to Assignments' }).click();
  await page.getByRole('button', { name: /^My Learning/ }).click();
  await page.locator('.sp-ml-work .sp-ml-row').first().click();
  await page.getByRole('button', { name: 'Replace Photos' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Replace Photos' }).click();
  await chooser.setInputFiles(OTHER);
  await page.getByRole('button', { name: 'Hand In' }).click();
  await expect(page.getByRole('heading', { name: 'Handed In', exact: true })).toBeVisible();
  expect(photoIn().equals(photoOf(sent.slice(2)))).toBe(true);
  expect(photoIn().equals(first)).toBe(false);
});

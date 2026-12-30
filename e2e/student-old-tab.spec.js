import { expect, test } from '@playwright/test';
import {
  CECE,
  OMAR,
  WORK,
  fakeStudentSubmit,
  id,
  sampleCard,
  samplePage,
} from '../tests/helpers/fake-student-submit.js';
import { PHOTO } from './send-screens.js';
import { KEY, PHONE, SIGNED_OUT, TODAY, logOut, serve, signIn } from './student-card-fake.js';

/* Who can see what, and a save. Cece leaves a tab open and signs out in another; Omar signs in there. The old tab
   never signs Omar out, and never takes work of his waiting on the device (live-faults.md, G34). A browser puts a
   tab nobody looks at to sleep: it hears of the sign-out only once it is looked at again (sleepy). */

test.use({ ...PHONE, serviceWorkers: 'block' });

const omar = () =>
  sampleCard(TODAY, {
    code: 'ABCDEFGH',
    enrollment: OMAR,
    first: 'Omar',
    birthday: null,
    number: '7654321',
    page: { ...samplePage(TODAY), student: { enrollment_id: OMAR, first_name: 'Omar' } },
  });
// Cece's card for a second class.
const humanities = () => {
  const base = samplePage(TODAY);
  const course = { ...base.course, name: 'Humanities 8', block: 'A' };
  const student = { enrollment_id: id(3), first_name: 'Cece' };
  return sampleCard(TODAY, { code: 'K7M4QX2P', enrollment: id(3), course, page: { ...base, student, course } });
};
const TICKS = { photos: true, files: true, writing: true, recording: false, link: false };
const school = () =>
  fakeStudentSubmit({
    cards: [sampleCard(TODAY), omar(), humanities()],
    sendWork: { [WORK.fair]: { open: true, students_send: 'photos_files', takes: TICKS } },
  });

/* A tab that can sleep: while it does, it hears nothing. */
async function sleepy(page) {
  await page.addInitScript(() => {
    window.asleep = false;
    ['storage', 'focus', 'pageshow', 'visibilitychange'].forEach(name =>
      window.addEventListener(name, e => window.asleep && e.stopImmediatePropagation(), true),
    );
  });
}
const sleep = page => page.evaluate(() => void (window.asleep = true));
const wake = page =>
  page.evaluate(() => {
    window.asleep = false;
    window.dispatchEvent(new Event('focus'));
  });

async function openWork(page) {
  await page.getByRole('button', { name: 'Coming Up 1' }).click();
  await page
    .locator('.sp-piece', { hasText: 'Science Fair Proposal' })
    .getByRole('button', { name: 'Hand In Work' })
    .click();
  await expect(page.getByRole('heading', { name: 'Check and Hand In' })).toBeVisible();
}
async function addPhoto(page) {
  await page.locator('.sp-send-start input.sp-send-input:not([capture])').setInputFiles(PHOTO);
  const anyway = page.getByRole('button', { name: 'Use It Anyway' });
  await expect(anyway.or(page.locator('.sp-send-page')).first()).toBeVisible();
  if (await anyway.isVisible()) await anyway.click();
  await expect(page.locator('.sp-send-page')).toHaveCount(1);
}

/* Cece's tab, and another on the same browser with her page open. */
async function twoTabs(page) {
  const fn = school();
  await sleepy(page);
  await serve(page, fn);
  await signIn(page);
  const other = await page.context().newPage();
  let down = false;
  await serve(other, fn, { fail: body => down && body.route === 'send-start' });
  await other.goto('/s/');
  await expect(other.getByRole('heading', { name: 'Assignments' })).toBeAttached();
  return { fn, other, cut: on => (down = on) };
}
async function omarSignsIn(tab) {
  await tab.goto('/s/#ABCD-EFGH');
  await tab.getByLabel('Student Number').fill('7654321');
  await tab.getByRole('button', { name: 'Yes' }).click();
  await expect(tab.getByRole('heading', { name: 'Assignments' })).toBeAttached();
}
/* Omar hands a photo in with no internet: it waits on the device. */
async function omarsPhotoWaits({ other, cut }) {
  cut(true);
  await openWork(other);
  await addPhoto(other);
  await other.getByRole('button', { name: 'Hand In', exact: true }).click();
  await expect(other.getByRole('heading', { name: 'Not Handed In Yet' })).toBeVisible();
  await expect.poll(() => waiting(other)).toEqual([OMAR]);
}

const closed = page => expect(page.getByText(SIGNED_OUT)).toBeVisible();
// Whose sign-in the device holds, and whose photos wait on it.
const holds = page => page.evaluate(key => (JSON.parse(localStorage.getItem(key) || 'null') || {}).e || '', KEY);
const waiting = page =>
  page.evaluate(async () => {
    if (!(await indexedDB.databases()).some(d => d.name === 'fv-s-send')) return [];
    const db = await new Promise((yes, no) => {
      const r = indexedDB.open('fv-s-send');
      r.onsuccess = () => yes(r.result);
      r.onerror = () => no(r.error);
    });
    const rows = await new Promise((yes, no) => {
      const r = db.transaction('meta', 'readonly').objectStore('meta').getAll();
      r.onsuccess = () => yes(r.result);
      r.onerror = () => no(r.error);
    });
    db.close();
    return rows.map(r => r.enrollment);
  });

/* Omar's page opens again by itself, and his photo is still there to hand in. */
async function omarKeepsAll(tab, cut) {
  expect(await holds(tab)).toBe(OMAR);
  expect(await waiting(tab)).toEqual([OMAR]);
  cut(true);
  await tab.goto('/s/');
  await expect(tab.getByRole('heading', { name: 'Not Handed In Yet' })).toBeVisible();
  await expect(tab.locator('.sp-send-page')).toHaveCount(1);
}

test('Hand In pressed in Cece’s old tab: Omar stays signed in, and his photo still waits', async ({ page }) => {
  const { other, cut } = await twoTabs(page);
  await openWork(page);
  await addPhoto(page);
  await sleep(page);
  await logOut(other);
  await omarSignsIn(other);
  await omarsPhotoWaits({ other, cut });
  await page.bringToFront();
  await page.getByRole('button', { name: 'Hand In', exact: true }).click();
  await closed(page);
  await omarKeepsAll(other, cut);
});

test('Cece’s old tab looked at again: it closes, and Omar’s photo still waits', async ({ page }) => {
  const { other, cut } = await twoTabs(page);
  await sleep(page);
  await logOut(other);
  await omarSignsIn(other);
  await omarsPhotoWaits({ other, cut });
  await page.bringToFront();
  await wake(page);
  await closed(page);
  await omarKeepsAll(other, cut);
});

test('Sign Out pressed in Cece’s old tab: she is signed out there, Omar isn’t', async ({ page }) => {
  const { other, cut } = await twoTabs(page);
  await sleep(page);
  await logOut(other);
  await omarSignsIn(other);
  await omarsPhotoWaits({ other, cut });
  await page.bringToFront();
  await logOut(page);
  await expect(page.locator('.sp-piece')).toHaveCount(0);
  await omarKeepsAll(other, cut);
});

test('Cece’s old tab closing leaves Omar’s recording on the device, and takes hers', async ({ page }) => {
  const { other } = await twoTabs(page);
  await sleep(page);
  await logOut(other);
  await omarSignsIn(other);
  // A part going, as the recorder keeps it: the student, the piece, the take (s/rec-safety.ts).
  await other.evaluate(
    keys => Promise.all(keys.map(k => window.AudioRecStore.put(k, 0, new Blob(['sound']), 'audio/mp4', 3000))),
    ['fvrec:' + CECE + ':piece:t1', 'fvrec:' + OMAR + ':piece:t2'],
  );
  await page.bringToFront();
  await wake(page);
  await closed(page);
  await expect.poll(() => other.evaluate(() => window.AudioRecStore.keys())).toEqual(['fvrec:' + OMAR + ':piece:t2']);
});

test('another class opened in Cece’s old tab never puts her sign-in back over Omar’s', async ({ page }) => {
  const { other } = await twoTabs(page);
  // Her second class, joined to her sign-in.
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Add Card' }).click();
  await page.getByLabel('Card Code').fill('K7M4-QX2P');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('0123456');
  await page.getByRole('button', { name: 'Yes' }).click();
  await expect(page.locator('.sp-head-class')).toHaveText('Humanities 8Block A');
  await sleep(page);
  await logOut(other);
  await omarSignsIn(other);
  await page.bringToFront();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.locator('.sp-class', { hasText: 'Science 8' }).click();
  await closed(page);
  expect(await holds(other)).toBe(OMAR);
  await other.goto('/s/');
  await expect(other.getByRole('heading', { name: 'Assignments' })).toBeAttached();
});

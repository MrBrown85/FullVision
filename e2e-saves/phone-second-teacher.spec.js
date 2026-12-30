// One phone, two teachers. The first leaves something the server hasn't had; the second signs in on the same phone, with a
// class of their own. Nothing of the first teacher's is on any screen, and none of it is sent as the second.
import { randomUUID } from 'node:crypto';
import { expect, test as base } from '@playwright/test';
import { ask, quoted } from './local-database.js';
import { COMES_BACK, isCounting, onDay, open, shut } from './on-day.js';
import { answerPage, signOut } from './saves.js';
import { endSignIn, FIRST, SECOND_CLASS, secondTeacher } from './second-teacher.js';
import { IS_NEW, SERVER, STUDENT_PAGE, TEACHER } from './where.js';

const APP = `${STUDENT_PAGE}/teacher-mobile/index.html`;
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' };
/** The save of a new observation, and where its words are kept. */
const [NOTE, KEPT] = IS_NEW
  ? ['observation here', 'fv.observation where words']
  : ['create_observation', 'public.observation where body'];

const test = base.extend({
  phone: async ({ browser, contextOptions }, use, info) => {
    const context = await browser.newContext({ ...contextOptions, ...PHONE });
    const page = await context.newPage();
    await use(page);
    await signOut(page, info);
    await context.close();
  },
});

async function signIn(page, email) {
  await page.locator('#m-si-email').fill(email);
  await page.locator('#m-si-password').fill(SERVER.password);
  await page.locator('#m-si-submit').click();
  await expect(page.locator('#m-app .m-tabbar-name').first()).toBeVisible();
}

const tab = (page, name) => page.locator(`.m-tab-item[data-tab="${name}"]`);

/** Whether anything still waits on this phone, as the teacher is told. */
const dot = page => page.locator('#m-app .tb-sync-dot').first();

/** Writes an observation, which stays on the phone: the server can't be reached for it. */
async function leaveOneWaiting(page, saves, words) {
  saves.onSave = async ({ name, route, land }) => (name === NOTE ? route.abort('connectionfailed') : (await land())());
  await tab(page, 'observe').click();
  await page.locator('[data-action="m-obs-new"]').click();
  await page.locator('[data-action="m-obs-picker"][data-kind="students"]').click();
  await page.locator('.m-pick-row', { hasText: 'Ada Birch' }).click();
  await page.locator('[data-action="m-obs-picker-back"]').last().click();
  await page.locator('#m-obs-text').fill(words);
  await page.locator('#m-obs-submit').click();
  await expect(dot(page)).toHaveClass(/syncing|error/);
}

/** The second teacher signs in on the phone the first has left, and looks at every screen. */
async function secondSignsIn(page, saves, words) {
  const email = await secondTeacher();
  await page.goto(APP);
  await expect(page.locator('#m-form-signin')).toBeVisible();
  const before = saves.sent.length;
  saves.onSave = null;
  await signIn(page, email);
  await expect(page.locator('#m-app .m-tabbar-name').first()).toHaveText(SECOND_CLASS);
  const shown = async () => {
    const said = await page.locator('body').innerText();
    expect(said).not.toMatch(FIRST);
    expect(said).not.toContain(words);
  };
  for (const name of ['students', 'observe', 'grade', 'bulletins']) {
    await tab(page, name).click();
    await expect(tab(page, name)).toHaveAttribute('aria-selected', 'true');
    await shown();
  }
  await page.locator('[data-action="m-settings"]').first().click();
  await expect(page.locator('.m-set-email')).toHaveText(email);
  await shown();
  // Whatever waits on this phone has gone up, or never will.
  await page.reload();
  await expect(page.locator('#m-app .m-tabbar-name').first()).toHaveText(SECOND_CLASS);
  await expect(dot(page)).toHaveClass(/idle/);
  expect(JSON.stringify(saves.sent.slice(before))).not.toContain(words);
  expect(await ask(`select count(*) from ${KEPT} = ${quoted(words)}`)).toBe('0');
}

test('after a sign-out, the next teacher on the phone sees nothing of the first', async ({ phone }) => {
  const saves = { sent: [], onSave: null };
  const words = `Seen in the lab ${randomUUID()}`;
  await answerPage(phone, saves);
  await phone.goto(APP);
  await signIn(phone, TEACHER);
  await expect(phone.locator('.m-card-stack-item[data-depth="0"]')).toContainText('Ada Birch');
  await leaveOneWaiting(phone, saves, words);

  const asked = [];
  phone.on('dialog', box => (asked.push(box.message()), box.accept()));
  await phone.locator('[data-action="m-settings"]').first().click();
  await phone.locator('[data-action="m-sign-out"]').click();
  await expect(phone).toHaveURL(/login/);
  expect(asked.join()).toContain('Sign out anyway?');
  await secondSignsIn(phone, saves, words);
});

test('after a sign-in that ended by itself, the next teacher on the phone sends nothing of the first', async ({
  phone,
}) => {
  const saves = { sent: [], onSave: null };
  const words = `Seen in the hall ${randomUUID()}`;
  await answerPage(phone, saves);
  await phone.goto(APP);
  await signIn(phone, TEACHER);
  await leaveOneWaiting(phone, saves, words);

  const letSignIn = await endSignIn(phone);
  await phone.reload();
  await expect(phone.locator('#m-form-signin')).toBeVisible();
  await letSignIn();
  await secondSignsIn(phone, saves, words);
});

/** Whether the words still wait on this phone, in any teacher's own store, or in the note made at once of a change the page
    closed on (layer/at-once.ts). */
const waits = (phone, words) =>
  phone.evaluate(async words => {
    const done = asked => new Promise(resolve => (asked.onsuccess = () => resolve(asked.result)));
    const names = (await indexedDB.databases())
      .map(({ name }) => name)
      .filter(name => /^fullvision [\da-f]{8}-/.test(name));
    const all = names.map(async name => {
      const database = await done(indexedDB.open(name));
      const rows = await done(database.transaction('waiting').objectStore('waiting').getAll());
      database.close();
      return JSON.stringify(rows);
    });
    return [...(await Promise.all(all)), ...Object.values({ ...localStorage })].join().includes(words);
  }, words);

/** The server ends the sign-in while FullVision is closed. It is opened on that day, and what waits goes 31 days later. */
async function goesFrom(phone, words, found) {
  await shut(phone, STUDENT_PAGE);
  await endSignIn(phone);
  for (const day of [found, found + 30]) {
    await onDay(phone, day);
    await open(phone, APP);
    await expect(phone.locator('#m-form-signin')).toBeVisible();
    expect(await waits(phone, words), `day ${day}`).toBe(true);
  }
  await onDay(phone, found + 31);
  await open(phone, APP);
  await expect.poll(() => waits(phone, words)).toBe(false);
}

for (const away of [0, 80])
  test(`on the phone too, what a teacher left goes 31 days after the sign-in is found to have ended, on day ${away}`, async ({
    phone,
  }) => {
    test.skip(!IS_NEW, 'The new layer only');
    const saves = { sent: [], onSave: null };
    const words = `Seen in the gym ${randomUUID()}`;
    await onDay(phone, 0);
    await answerPage(phone, saves);
    await phone.goto(APP);
    await signIn(phone, TEACHER);
    await leaveOneWaiting(phone, saves, words);
    await open(phone, APP);
    await goesFrom(phone, words, away);
  });

for (const [how, site] of COMES_BACK)
  test(`on the phone, one back on day 10${how}, whose sign-in the server ends on day 45, has 30 days from then`, async ({
    phone,
  }) => {
    test.skip(!IS_NEW, 'The new layer only');
    const saves = { sent: [], onSave: null };
    const words = `Seen in the gym ${randomUUID()}`;
    await onDay(phone, -10);
    await answerPage(phone, saves);
    await phone.goto(APP);
    await signIn(phone, TEACHER);
    await shut(phone, STUDENT_PAGE);
    const letSignIn = await endSignIn(phone);
    await open(phone, APP);
    await expect(phone.locator('#m-form-signin')).toBeVisible();
    await expect.poll(() => isCounting(phone)).toBe(true);
    await letSignIn();
    await onDay(phone, 0, site);
    await signIn(phone, TEACHER);
    await leaveOneWaiting(phone, saves, words);
    await goesFrom(phone, words, 35);
  });

test('on the phone, the same teacher signing in twice in one page is back the second time too', async ({ phone }) => {
  test.skip(!IS_NEW, 'The new layer only');
  const saves = { sent: [], onSave: null };
  const words = `Seen in the gym ${randomUUID()}`;
  await onDay(phone, -10);
  await answerPage(phone, saves);
  await phone.goto(APP);
  await signIn(phone, TEACHER);
  await shut(phone, STUDENT_PAGE);
  // They are in as the page opens. The server takes a moment to say that is over, and the form comes up in the same page.
  const letSignIn = await endSignIn(phone);
  const slowly = async route => {
    await new Promise(resolve => setTimeout(resolve, 1500));
    await route.fallback();
  };
  await phone.context().route('**/auth/v1/**', slowly);
  await open(phone, APP);
  await expect(phone.locator('#m-form-signin')).toBeVisible();
  const isStored = () => Object.keys(localStorage).some(name => name.endsWith('-auth-token'));
  await expect.poll(() => phone.evaluate(isStored)).toBe(false);
  await phone.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); // back from another app
  await expect.poll(() => isCounting(phone)).toBe(true);
  await phone.context().unroute('**/auth/v1/**', slowly);
  await letSignIn();

  await onDay(phone, 0);
  await signIn(phone, TEACHER);
  expect(await isCounting(phone)).toBe(false);
  await leaveOneWaiting(phone, saves, words);
  await goesFrom(phone, words, 35);
});

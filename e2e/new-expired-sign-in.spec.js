// A sign-in lasts an hour, and only the server renews it. With no connection to do that, the new web app still opens
// the classes this device saved for this teacher, and catches up by itself after (shared/data-landing.ts). Supabase's own
// client runs here, as it asks again for half a minute before it says so.
import { expect, test } from '@playwright/test';
import { mockAuth, TEACHER, TEST_ASSESSMENT, TEST_COURSE, TEST_LEARNING_MAP, TEST_STUDENTS } from './helpers.js';
import { newAppServer } from './new-app-server.mjs';
import { canAnswerWithWorker, NO_PAGE_OFFLINE } from './new-app.js';

// Server ids: only those open from a saved copy, and are sent.
const [CID, SID, AID, NEVER_OPENED] = [1, 2, 3, 4].map(n => `e2e00000-0000-4000-8000-00000000000${n}`);
const ROSTER = [{ ...TEST_STUDENTS[0], id: SID }];
const WORK = [{ ...TEST_ASSESSMENT, id: AID }];
const USER = { id: TEACHER.id, email: TEACHER.email, user_metadata: { display_name: TEACHER.display_name } };
const READS = [
  ['bootstrap_teacher', {}],
  ['list_teacher_courses', {}],
  ['get_class_bundle', { p_course_id: CID }],
];
const student = page => page.getByRole('rowheader').getByRole('link', { name: /Alice/ });
const asked = [];

let server;
let answers;
/** 'none', 'silent' (joined, and nothing answers), 'up', or 'refused' (up, and the sign-in is no longer good). */
let network;

async function markMissing(page) {
  await page.getByRole('gridcell').first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Mark Missing' }).click();
}

/** A visit that saves the class on the device. Then the sign-in runs out. */
test.beforeEach(async ({ context }) => {
  server = await newAppServer();
  const page = await context.newPage();
  await mockAuth(page);
  await page.addInitScript(
    ([cid, course, roster, work, map, never]) => {
      const seeds = { students: roster, assessments: work, learningMaps: map };
      const other = { ...course, id: never, name: 'Never Opened Here' };
      localStorage.setItem('gb-courses', JSON.stringify({ [cid]: { ...course, id: cid }, [never]: other }));
      localStorage.setItem('gb-config', JSON.stringify({ activeCourse: cid }));
      for (const [part, seed] of Object.entries(seeds)) localStorage.setItem(`gb-${part}-${cid}`, JSON.stringify(seed));
    },
    [CID, TEST_COURSE, ROSTER, WORK, TEST_LEARNING_MAP, NEVER_OPENED],
  );
  await page.goto(server.site + '/gradebook');
  await expect(student(page)).toBeVisible();
  await expect.poll(() => page.evaluate(cid => localStorage.getItem('gb-bundle-meta-' + cid), CID)).toContain('store');
  await page.evaluate(() => navigator.serviceWorker.ready);
  answers = await page.evaluate(
    async reads =>
      Object.fromEntries(await Promise.all(reads.map(async r => [r[0], (await _supabase.rpc(...r)).data]))),
    READS,
  );
  await page.evaluate(user => {
    for (const key of Object.keys(localStorage)) if (key.startsWith('sb-')) localStorage.removeItem(key);
    const ended = {
      access_token: 'old',
      refresh_token: 'r',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: 1,
      user,
    };
    localStorage.setItem('sb-e2e-test-auth-token', JSON.stringify(ended));
  }, USER);
  await page.close();

  asked.length = 0;
  await context.route('https://e2e-test.supabase.co/**', async route => {
    if (network === 'none') return route.abort();
    if (network === 'silent') return;
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
    if (network === 'refused') return route.fulfill({ status: 401, json: { message: 'JWT expired' }, headers });
    const { pathname } = new URL(route.request().url());
    asked.push(pathname.split('/').pop());
    const now = Math.floor(Date.now() / 1000);
    const session = {
      access_token: 'a.e30.b',
      refresh_token: 'r2',
      token_type: 'bearer',
      expires_in: 3600,
      user: USER,
    };
    const json = pathname.endsWith('/token')
      ? { ...session, expires_at: now + 3600 }
      : pathname.endsWith('/user')
        ? USER
        : (answers[asked.at(-1)] ?? null);
    return route.fulfill({
      json,
      headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' },
    });
  });
});
test.afterEach(() => server.close());

test('on a plane: their class, their name, and a mark that is sent once back', async ({ context, browserName }) => {
  test.skip(browserName === 'firefox', NO_PAGE_OFFLINE);
  network = 'none';
  await context.setOffline(true);
  const page = await context.newPage();
  await page.goto(server.site + '/gradebook');
  await expect(student(page)).toBeVisible({ timeout: 8000 });
  await expect(page.getByRole('button', { name: 'Account menu' })).toContainText(TEACHER.display_name);
  await markMissing(page);
  await expect(page.getByRole('button', { name: 'Offline — changes are saved on this device' })).toBeVisible();

  if (!canAnswerWithWorker(browserName)) return;
  network = 'up';
  await context.setOffline(false);
  await expect.poll(() => asked, { timeout: 15_000 }).toContain('set_score_status');
  await expect(page.getByRole('button', { name: 'All changes saved' })).toBeVisible();
  await expect(student(page)).toBeVisible();
});

test('on Wi-Fi that answers nothing: their class', async ({ context }) => {
  network = 'silent';
  const page = await context.newPage();
  await page.goto(server.site + '/gradebook');
  await expect(student(page)).toBeVisible({ timeout: 8000 });
});

test('never another teacher’s class', async ({ context, browserName }) => {
  test.skip(browserName === 'firefox', NO_PAGE_OFFLINE);
  network = 'none';
  await context.setOffline(true);
  const page = await context.newPage();
  await page.addInitScript(() => localStorage.setItem('gb-owner', 'another-teacher'));
  await page.goto(server.site + '/gradebook');
  await expect(page.getByRole('heading', { name: 'FullVision Didn’t Open' })).toBeVisible({ timeout: 8000 });
});

test('a class never opened here says it needs a connection, not that it has no students', async ({
  context,
  browserName,
}) => {
  test.skip(browserName === 'firefox', NO_PAGE_OFFLINE);
  network = 'none';
  await context.setOffline(true);
  const page = await context.newPage();
  await page.goto(server.site + '/gradebook');
  const classes = page.getByRole('combobox', { name: 'Select course' });
  await expect(student(page)).toBeVisible({ timeout: 8000 });
  await classes.selectOption(NEVER_OPENED);
  await expect(page.getByText('This class needs a connection to open the first time')).toBeVisible();
  await expect(page.getByText('no students')).toBeHidden();
  await expect(page.getByRole('link', { name: 'Add Students' })).toBeHidden();
  await classes.selectOption(CID);
  await expect(student(page)).toBeVisible();

  if (!canAnswerWithWorker(browserName)) return;
  await classes.selectOption(NEVER_OPENED);
  network = 'up';
  await context.setOffline(false);
  await expect(student(page)).toBeVisible({ timeout: 15_000 });
});

test('a sign-in the server refuses shows on the sync dot alone, whose click goes to sign in', async ({
  context,
  browserName,
}) => {
  test.skip(!canAnswerWithWorker(browserName), 'It is the server’s refusal that is tested.');
  network = 'up';
  const page = await context.newPage();
  await page.goto(server.site + '/gradebook');
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  await expect(student(page)).toBeVisible();
  network = 'refused';
  await markMissing(page);
  const dot = page.getByRole('button', { name: 'Signed out — changes are waiting until you sign in' });
  await expect(dot).toBeVisible();
  await expect(page.getByText('Session expired')).toBeHidden();
  await dot.click();
  await expect(page).toHaveURL(server.site + '/login.html');
});

// A sign-in lasts an hour, and only the server renews it. With no connection to do that, the new web app still opens
// the classes this device saved for this teacher, and catches up by itself after (shared/data-landing.ts). Supabase's own
// client runs here, as it asks again for half a minute before it says so. A copy of the app too old for the server is here
// too (shared/app-level.ts), as that client's own call is where it is heard.
import { expect, test } from '@playwright/test';
import { mockAuth, TEACHER, TEST_ASSESSMENT, TEST_COURSE, TEST_LEARNING_MAP, TEST_STUDENTS } from './helpers.js';
import { newAppServer } from './new-app-server.mjs';
import { NO_PAGE_OFFLINE } from './new-app.js';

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
/** 'none', 'silent' (joined, and nothing answers), 'up', 'refused' (up, and the sign-in is no longer good), or 'newer'
    (up, and takes no mark from this copy of the app). */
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
    localStorage.setItem('sb-localhost-auth-token', JSON.stringify(ended));
  }, USER);
  await page.close();

  // In place of the built settings, which the service worker checks against the build.
  await context.addInitScript(url => {
    Object.defineProperty(window, '__ENV', { value: { SUPABASE_URL: url, SUPABASE_KEY: 'k' }, writable: false });
  }, server.site);
  asked.length = 0;
  server.supabase = async name => {
    if (network === 'none') return null;
    if (network === 'silent') return new Promise(() => {});
    if (network === 'refused') return { status: 401, json: { message: 'JWT expired' } };
    // As PostgREST answers for fv_app_too_old (migrations/2026121720_app_too_old.sql).
    const tooOld = { code: 'PT503', message: 'FullVision was updated. (network)', details: '99', hint: 'fv_app_old' };
    if (network === 'newer' && name === 'set_score_status') return { status: 503, json: tooOld };
    asked.push(name);
    const session = {
      access_token: 'a.e30.b',
      refresh_token: 'r2',
      token_type: 'bearer',
      expires_in: 3600,
      user: USER,
    };
    if (name === 'token') return { json: { ...session, expires_at: Math.floor(Date.now() / 1000) + 3600 } };
    return { json: name === 'user' ? USER : (answers[name] ?? null) };
  };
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

  await classes.selectOption(NEVER_OPENED);
  network = 'up';
  await context.setOffline(false);
  await expect(student(page)).toBeVisible({ timeout: 15_000 });
});

test('a class first opened while a mark was being sent opens on a plane too, once the mark has gone', async ({
  context,
  browserName,
}) => {
  test.skip(browserName === 'firefox', NO_PAGE_OFFLINE);
  network = 'up';
  let send;
  const isSent = new Promise(done => (send = done));
  const serve = server.supabase;
  server.supabase = async (name, asks) => {
    if (name === 'set_score_status') await isSent;
    // Asked with the version it has, the real server says only that nothing has changed.
    const isKnown = name === 'get_class_bundle' && asks.p_if_version != null;
    return isKnown && network === 'up' ? { json: { not_modified: true } } : serve(name);
  };
  const page = await context.newPage();
  await page.goto(server.site + '/gradebook');
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  await markMissing(page);
  const classes = page.getByRole('combobox', { name: 'Select course' });
  await classes.selectOption(NEVER_OPENED);
  await expect(student(page)).toBeVisible();
  const kept = () => page.evaluate(id => localStorage.getItem('gb-bundle-meta-' + id), NEVER_OPENED);
  await expect.poll(kept).toContain('savedAt');
  expect(await kept()).not.toContain('store');
  send();
  await expect.poll(kept, { timeout: 15_000 }).toContain('store');

  network = 'none';
  await context.setOffline(true);
  await page.reload();
  await expect(classes).toHaveValue(NEVER_OPENED);
  await expect(student(page)).toBeVisible({ timeout: 8000 });
});

test('a sign-in the server refuses shows on the sync dot alone, whose click goes to sign in', async ({ context }) => {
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

const card = page => page.locator('section').filter({ hasText: 'FullVision Was Updated' });
const sentMarks = () => asked.filter(name => name === 'set_score_status').length;

test('too old to save: a card says so, Later puts it away, and the dot still brings the new one (J5)', async ({
  context,
}) => {
  network = 'up';
  const page = await context.newPage();
  await page.goto(server.site + '/gradebook');
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  network = 'newer';
  await markMissing(page);
  await expect(card(page)).toContainText('Reload to finish saving. Changes waiting to save are kept on this device.');
  await expect(card(page)).toBeInViewport({ ratio: 1 });
  await expect(page.locator('#app-old-card')).toHaveCount(0); // today's own
  await card(page).getByRole('button', { name: 'Later' }).click();
  await expect(card(page)).toHaveCount(0);
  await page.waitForTimeout(3500); // it looks again every three seconds
  await expect(card(page)).toHaveCount(0);

  network = 'up';
  expect(sentMarks()).toBe(0);
  const dot = page.getByRole('button', { name: 'FullVision was updated — reload to save your changes' });
  await Promise.all([page.waitForEvent('load'), dot.click()]);
  await expect.poll(sentMarks).toBe(1);
  await expect(page.getByRole('button', { name: 'All changes saved' })).toBeVisible();
});

async function addObservation(page, words) {
  await student(page).click();
  await page.getByRole('menuitem', { name: 'Add Observation' }).click();
  await page.getByRole('textbox', { name: 'Observation note' }).fill(words);
}

test('too old to save, with a note half written: Reload asks for it to be finished first (J5)', async ({ context }) => {
  network = 'up';
  const page = await context.newPage();
  await page.goto(server.site + '/gradebook');
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  await addObservation(page, 'Half a thought');
  await page.keyboard.press('Escape');
  network = 'newer';
  await markMissing(page);
  await card(page).getByRole('button', { name: 'Reload' }).click();
  await expect(card(page)).toContainText('Finish what you are writing, then reload.');
  await addObservation(page, 'A whole thought');
  await page.keyboard.press('ControlOrMeta+Enter');
  network = 'up';
  await Promise.all([page.waitForEvent('load'), card(page).getByRole('button', { name: 'Reload' }).click()]);
  await expect.poll(() => asked).toContain('create_observation');
  expect(sentMarks()).toBe(1);
});

test('long writing is never lost when the sign-in ends: it is sent after signing in again (J6)', async ({
  context,
}) => {
  network = 'up';
  const page = await context.newPage();
  await page.goto(server.site + '/gradebook');
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  network = 'refused';
  await addObservation(page, 'Written as it ended');
  await page.keyboard.press('ControlOrMeta+Enter');
  const dot = page.getByRole('button', { name: 'Signed out — changes are waiting until you sign in' });
  await expect(dot).toBeVisible();

  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Report a Problem' }).click();
  await page.getByLabel('Describe the Problem').fill('Written after it ended');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByText('The report is saved on this device')).toBeVisible({ timeout: 12_000 });
  await page.getByRole('button', { name: 'Done' }).click();

  // What is still being typed stops the way out.
  await addObservation(page, 'Half a thought');
  await page.keyboard.press('Escape');
  await dot.click();
  await expect(page.getByRole('alertdialog')).toContainText('What you typed isn’t saved yet.');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await addObservation(page, 'And finished');
  await page.keyboard.press('ControlOrMeta+Enter');
  await dot.click();

  await page.getByLabel('Email').fill(TEACHER.email);
  await page.getByLabel('Password', { exact: true }).fill('test-password');
  network = 'up';
  asked.length = 0;
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  const writing = () => asked.filter(name => /create_observation|submit_support_report/.test(name)).sort();
  await expect
    .poll(writing, { timeout: 15_000 })
    .toEqual(['create_observation', 'create_observation', 'submit_support_report']);
});

const expired = page => page.getByRole('dialog', { name: 'Session Expired' });
const tab = (page, name) => page.getByRole('navigation').getByRole('link', { name });

test('what was half-typed as the sign-in ended is what Copy Draft gives back, for the page it was typed on (J6 C11)', async ({
  context,
}) => {
  test.slow();
  network = 'up';
  const page = await context.newPage();
  await page.addInitScript(() => {
    navigator.clipboard.writeText = async text => void (window.copied = text);
  });
  await page.goto(server.site + '/reports?tab=questionnaire');
  await expect(page.locator('main')).toHaveAttribute('aria-busy', 'false');
  // A comment is saved as typing rests, so its own save is refused.
  await page.getByRole('button', { name: /^No comment yet/ }).click();
  network = 'refused';
  await page.getByRole('textbox', { name: 'Teacher comment' }).fill('Alice asks careful questions');
  await expect(expired(page)).toContainText('Enter your password to keep working without losing this draft.');
  await expect(expired(page).getByLabel('Email')).toHaveValue(TEACHER.email);
  network = 'up';
  asked.length = 0;
  await expired(page).getByLabel('Password').fill('test-password');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Session restored.')).toBeVisible();
  await expect(expired(page)).toHaveCount(0);
  await expect.poll(() => asked).toContain('save_term_rating');
  await expect(page.locator('main')).toContainText('Alice asks careful questions');

  // A mark is refused while a note is written over the Gradebook.
  await tab(page, 'Gradebook').click();
  let answer;
  const isAnswered = new Promise(done => (answer = done));
  const serve = server.supabase;
  server.supabase = async name => {
    if (name === 'set_score_status') await isAnswered;
    return serve(name);
  };
  await markMissing(page);
  await addObservation(page, 'Helped a classmate with the la');
  network = 'refused';
  answer();
  await expired(page).getByRole('button', { name: 'Not now' }).click();
  const offer = page.getByRole('alert').filter({ hasText: 'Session expired. Copy your draft before it is lost.' });
  await expect(offer).toBeVisible();
  // It can be pressed over the box the note is in, and once that page is left it is still the note.
  await offer.getByRole('button', { name: 'Copy Draft' }).click({ trial: true });
  await page.getByRole('dialog', { name: 'Add Observation' }).getByRole('button', { name: 'Close' }).click();
  await tab(page, 'Dashboard').click();
  await expect(page).toHaveURL(server.site + '/dashboard');
  await offer.getByRole('button', { name: 'Copy Draft' }).click();
  await expect(page.getByText('Draft copied to clipboard.')).toBeVisible();
  expect(await page.evaluate(() => window.copied)).toBe('Helped a classmate with the la');
});

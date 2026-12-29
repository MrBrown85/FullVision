// One phone, two teachers. The first leaves something the server hasn't had; the second signs in on the same phone, with a
// class of their own. Nothing of the first teacher's is on any screen, and none of it is sent as the second.
import { randomUUID } from 'node:crypto';
import { expect, test as base } from '@playwright/test';
import { ask, quoted } from './local-database.js';
import { askAs } from './new/database.js';
import { deviceOn } from './new/device.js';
import { answerPage, CORS, signOut } from './saves.js';
import { IS_NEW, SERVER, STUDENT_PAGE, TEACHER } from './where.js';

const APP = `${STUDENT_PAGE}/teacher-mobile/index.html`;
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' };
/** The first teacher's class and students (seed.sql). */
const FIRST = /Science 8 Saves|Ada|Birch|Ben|Cedar|Cleo|Dale|Dev|Elm|Ms\. Saves|teacher\.saves|Points Quiz|Rubric Lab/;
const SECOND_CLASS = 'Art 9 Other';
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

const makeToday = (id, email) =>
  ask(`begin;
    select set_config('request.jwt.claims', ${quoted(JSON.stringify({ sub: id, role: 'authenticated', email }))}, true);
    set local role authenticated;
    do $$ declare c uuid; begin
      perform public.bootstrap_teacher(${quoted(email)}, 'Ms. Other');
      c := public.create_course(p_name => ${quoted(SECOND_CLASS)}, p_grade_level => '9', p_subjects => array['Art'],
                                p_grading_system => 'both', p_idempotency_key => gen_random_uuid());
      perform public.create_student_and_enroll(c, 'Nia', 'Frost', p_idempotency_key => gen_random_uuid());
    end $$;
    commit;`);

async function makeNew(id) {
  await askAs(id, `select public.me('Ms. Other')`);
  const course = randomUUID();
  const { things, students, send } = await deviceOn(id, course);
  things.make(course, [
    { thing: 'class', id: course, fields: { name: SECOND_CLASS, grade: '9', gradingStyle: 'both' } },
  ]);
  students.add(course, [{ firstName: 'Nia', lastName: 'Frost' }]);
  await send();
}

/** Another made-up teacher, with one class and one student. */
async function secondTeacher() {
  const [email, id] = [`other.${randomUUID()}@example.com`, randomUUID()];
  await ask(`insert into auth.users (id, email) values (${quoted(id)}, ${quoted(email)})`);
  await (IS_NEW ? makeNew(id) : makeToday(id, email));
  return email;
}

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

  const isSignIn = url => url.pathname.startsWith('/auth/v1/');
  const ended = JSON.stringify({ code: 400, error_code: 'refresh_token_not_found', msg: 'Refresh Token Not Found' });
  await phone
    .context()
    .route(isSignIn, route =>
      route.fulfill({ status: 400, headers: CORS, contentType: 'application/json', body: ended }),
    );
  await phone.evaluate(() => {
    const key = Object.keys(localStorage).find(each => each.endsWith('-auth-token'));
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), expires_at: 1 }));
  });
  await phone.reload();
  await expect(phone.locator('#m-form-signin')).toBeVisible();
  await phone.context().unroute(isSignIn);
  await secondSignsIn(phone, saves, words);
});

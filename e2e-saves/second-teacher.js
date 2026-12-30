// Another made-up teacher, with one class and one student, for whoever uses a device after the first (seed.sql).
import { randomUUID } from 'node:crypto';
import { ask, quoted } from './local-database.js';
import { askAs } from './new/database.js';
import { deviceOn } from './new/device.js';
import { CORS, expect } from './saves.js';
import { IS_NEW, SERVER } from './where.js';

export const SECOND_CLASS = 'Art 9 Other';
/** The first teacher's class and students. */
export const FIRST =
  /Science 8 Saves|\b(Ada|Birch|Ben|Cedar|Cleo|Dale|Dev|Elm)\b|Ms\. Saves|teacher\.saves|Points Quiz|Rubric Lab/;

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

/** Makes one. Answers with the email they sign in with. */
export async function secondTeacher() {
  const [email, id] = [`other.${randomUUID()}@example.com`, randomUUID()];
  await ask(`insert into auth.users (id, email) values (${quoted(id)}, ${quoted(email)})`);
  await (IS_NEW ? makeNew(id) : makeToday(id, email));
  return email;
}

const ENDED = JSON.stringify({ code: 400, error_code: 'refresh_token_not_found', msg: 'Refresh Token Not Found' });
const isSignIn = url => url.pathname.startsWith('/auth/v1/');

/** Has the server end the page's sign-in, as when it was ended elsewhere: the page's own runs out, and no new one comes.
    Answers with what lets someone sign in again. */
export async function endSignIn(page) {
  const context = page.context();
  await context.route(isSignIn, route =>
    route.fulfill({ status: 400, headers: CORS, contentType: 'application/json', body: ENDED }),
  );
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find(each => each.endsWith('-auth-token'));
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), expires_at: 1 }));
  });
  return () => context.unroute(isSignIn);
}

export async function signIn(page, email) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(SERVER.password);
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await expect(page).toHaveURL(/dashboard/);
  await expect(page.getByRole('complementary', { name: 'Student roster' })).toBeVisible();
}

/** The sign-in ends by itself, and the sign-in page is up for whoever is next. */
export async function leftSignedOut(page) {
  const letSignIn = await endSignIn(page);
  // The app may be on its way there already, its sign-in having ended, and that stops this.
  await page.goto('/login.html').catch(error => {
    if (!/ERR_ABORTED|interrupted by another navigation/.test(error.message)) throw error;
  });
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByLabel('Email')).toBeVisible();
  await letSignIn();
}

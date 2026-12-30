// Demo Mode on a computer that still holds what a teacher hasn't finished or sent. None of it is in the demo, none of it is
// the next teacher's, and all of it is there when its own teacher signs in again. The new layer only.
import { randomUUID } from 'node:crypto';
import { ask, quoted } from './local-database.js';
import { askAs } from './new/database.js';
import { deviceOn } from './new/device.js';
import { expect, test } from './saves.js';
import { IS_NEW, SERVER, TEACHER } from './where.js';

test.skip(!IS_NEW, 'The new layer only');

const button = (page, name) => page.getByRole('button', { name, exact: true });
const words = page => page.getByRole('form').getByRole('textbox', { name: 'Words', exact: true });
const className = page => page.getByLabel('Class Name');

/** Another made-up teacher, with one class and one student. */
async function otherTeacher() {
  const [email, id, course] = [`other.${randomUUID()}@example.com`, randomUUID(), randomUUID()];
  await ask(`insert into auth.users (id, email) values (${quoted(id)}, ${quoted(email)})`);
  await askAs(id, `select public.me('Ms. Other')`);
  const { things, students, send } = await deviceOn(id, course);
  things.make(course, [
    { thing: 'class', id: course, fields: { name: 'Art 9 Other', grade: '9', gradingStyle: 'both' } },
  ]);
  students.add(course, [{ firstName: 'Nia', lastName: 'Frost' }]);
  await send();
  return email;
}

async function signIn(page, email) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(SERVER.password);
  await button(page, 'Sign In').click();
  await expect(page).toHaveURL(/dashboard/);
  await expect(page.getByRole('complementary', { name: 'Student roster' })).toBeVisible();
}

/** The sign-in ends by itself: nobody chose Sign Out. */
async function endSignIn(page) {
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage)) if (key.endsWith('-auth-token')) localStorage.removeItem(key);
  });
  await page.goto('/login.html');
  await expect(page.getByLabel('Email')).toBeVisible();
}

/** A bulletin and a class are half made on their own pages. The rest is as the old app left it: a reflection half made, and a
    bulletin, a handout and a piece of work waiting to go up, with the handout's page. Said in `said`, to know it by. */
async function leaveUnfinished(page, course, said) {
  await page.goto(`/bulletins?course=${course}`);
  await page.getByRole('button', { name: /^Write to/ }).click();
  await words(page).fill(said);
  await page.goto('/class-settings?manage=new');
  await button(page, 'Not in the BC Curriculum? Make Your Own Class').click();
  await className(page).fill(said);
  await page.evaluate(
    async ([course, said]) => {
      const lists = {
        [`gb-reflection-draft-${course}`]: said,
        [`gb-bulletins-pending-${course}`]: [{ key: crypto.randomUUID(), text: said }],
        'gb-handout-uploads': { [said]: { cid: course, title: said } },
        'gb-work-uploads': { [said]: { key: said, cid: course, batch: said, ids: [], pages: [] } },
      };
      for (const [key, list] of Object.entries(lists)) localStorage.setItem(key, JSON.stringify(list));
      const ref = { course, assessment: 'a-not-made-yet', resource: 'r-not-made-yet' };
      await window._wireWorkQueue().addHandout(ref, [{ blob: new Blob(['a page']), name: said }]);
    },
    [course, said],
  );
}

/** What the app would find of it, as whoever is here now. */
const found = (page, said) =>
  page.evaluate(async said => {
    await window.PhotoQueue.ready();
    window._wireWorkQueue();
    return {
      kept: Object.keys(localStorage)
        .filter(key => /^(gb|fv)-/.test(key) && localStorage.getItem(key).includes(said))
        .map(key => key.replace(/-[\da-f]{8}-.*/, ''))
        .sort(),
      pages: window.PhotoQueue.pages().filter(({ name }) => name === said).length,
    };
  }, said);

test('what is not finished or sent stays through Demo Mode for its own teacher, and nobody else has it', async ({
  page,
  database,
}) => {
  const said = `Half a thought ${randomUUID()}`;
  await leaveUnfinished(page, database.course, said);
  const left = await found(page, said);
  expect([left.kept.length, left.pages]).toEqual([6, 1]);

  await page.goto('/login.html?demo=1');
  await expect(button(page, 'Demo Mode')).toBeVisible();
  await page.goto('/bulletins');
  await page.getByRole('button', { name: /^Write to/ }).click();
  await expect(words(page)).toHaveValue('');
  await words(page).fill('Only the demo’s');
  await page.goto('/class-settings?manage=new');
  await button(page, 'Not in the BC Curriculum? Make Your Own Class').click();
  await expect(className(page)).toHaveValue('');
  expect((await found(page, said)).kept).toEqual([]);
  await button(page, 'Demo Mode').click();
  await button(page, 'Sign In').click();
  await expect(page).toHaveURL(/login/);

  await signIn(page, await otherTeacher());
  expect(await found(page, said)).toEqual({ kept: [], pages: 0 });
  await endSignIn(page);

  await signIn(page, TEACHER);
  expect(await found(page, said)).toEqual(left);
  await page.goto(`/bulletins?course=${database.course}`);
  await expect(words(page)).toHaveValue(said);
  await page.goto('/class-settings?manage=new&step=2');
  await expect(className(page)).toHaveValue(said);
});

test('Try Demo Mode asks nothing where nothing would be lost, and asks where the old app’s own saves would be', async ({
  page,
  saves,
}) => {
  const asked = [];
  page.on('dialog', box => (asked.push(box.message()), box.dismiss()));
  await endSignIn(page);
  await button(page, 'Try Demo Mode').click();
  await expect(button(page, 'Demo Mode')).toBeVisible();
  expect(asked).toEqual([]);
  await button(page, 'Demo Mode').click();
  await button(page, 'Sign In').click();

  await signIn(page, TEACHER);
  saves.onSave = ({ route }) => route.abort('internetdisconnected');
  await page.evaluate(() => void window.v2Queue.push('upsert_note', { p_body: 'From before the move' }));
  await expect.poll(() => page.evaluate(() => window.v2Queue.stats().queued)).toBe(1);
  await endSignIn(page);
  await button(page, 'Try Demo Mode').click();
  await expect.poll(() => asked).toHaveLength(1);
  expect(asked[0]).toContain('Anything not synced to your account will be lost.');
  await expect(page).toHaveURL(/login/);
  expect(await page.evaluate(() => window.v2Queue.stats().queued)).toBe(1);
});

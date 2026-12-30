// Demo Mode on a computer that still holds what a teacher hasn't finished or sent. None of it is in the demo, none of it is
// the next teacher's, and all of it is there when its own teacher signs in again. The new layer only.
import { randomUUID } from 'node:crypto';
import { ask, quoted } from './local-database.js';
import { expect, test } from './saves.js';
import { endSignIn, secondTeacher } from './second-teacher.js';
import { IS_NEW, SERVER, TEACHER } from './where.js';

test.skip(!IS_NEW, 'The new layer only');

const button = (page, name) => page.getByRole('button', { name, exact: true });
const words = page => page.getByRole('form').getByRole('textbox', { name: 'Words', exact: true });
const className = page => page.getByLabel('Class Name');

async function signIn(page, email) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(SERVER.password);
  await button(page, 'Sign In').click();
  await expect(page).toHaveURL(/dashboard/);
  await expect(page.getByRole('complementary', { name: 'Student roster' })).toBeVisible();
}

/** The sign-in ends by itself, and the sign-in page is up for whoever is next. */
async function leftSignedOut(page) {
  const letSignIn = await endSignIn(page);
  await page.goto('/login.html');
  await expect(page.getByLabel('Email')).toBeVisible();
  await letSignIn();
}

/** A handout's page, waiting for the server to say where it goes. */
const leavePage = (page, name) =>
  page.evaluate(async name => {
    const ref = { course: 'c-not-made-yet', assessment: 'a-not-made-yet', resource: 'r-not-made-yet' };
    await window._wireWorkQueue().addHandout(ref, [{ blob: new Blob(['a page']), name }]);
  }, name);

/** Ben's card, printed with no internet: this computer knows it, and the server doesn't yet. Answers with what the server
    says. */
async function printCard(page, database) {
  const [id, ben] = [randomUUID(), await database.student('Ben')];
  await ask(`insert into fv.card_key (key_id) values ('abcdef01') on conflict (is_only) do update set key_id = 'abcdef01';
    delete from fv.card where student_id = ${quoted(ben)};
    insert into fv.card (id, class_id, student_id, seq, code_tag, key_id, works_until)
    values (${quoted(id)}, ${quoted(database.course)}, ${quoted(ben)}, 1,
            md5(random()::text) || md5(random()::text), 'abcdef01', current_date + 60)`);
  await page.evaluate(([at, id]) => localStorage.setItem(at, id), [`fv-cards-printed-${database.course}`, id]);
  return () => ask(`select printed_at is not null from fv.card where id = ${quoted(id)}`);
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
    ([course, said]) => {
      const lists = {
        [`gb-reflection-draft-${course}`]: said,
        [`gb-bulletins-pending-${course}`]: [{ key: crypto.randomUUID(), text: said }],
        'gb-handout-uploads': { [said]: { cid: course, title: said } },
        'gb-work-uploads': { [said]: { key: said, cid: course, batch: said, ids: [], pages: [] } },
      };
      for (const [key, list] of Object.entries(lists)) localStorage.setItem(key, JSON.stringify(list));
    },
    [course, said],
  );
  await leavePage(page, said);
}

/** What the app finds of it, as whoever is here now. */
const found = (page, said) =>
  page.evaluate(async said => {
    await window.PhotoQueue.ready();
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
  const isPrinted = await printCard(page, database);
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

  // Ms. Other leaves a page of her own, and signs out for good. She is told of hers alone.
  await signIn(page, await secondTeacher());
  await expect.poll(() => found(page, said)).toEqual({ kept: [], pages: 0 });
  await leavePage(page, 'Hers');
  await page.reload();
  await button(page, 'Account menu').click();
  await page.getByRole('menuitem', { name: 'Sign Out' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('1 change hasn’t reached the server yet.');
  await button(page, 'Sign Out Anyway').click();
  await expect(page).toHaveURL(/login/);

  await signIn(page, TEACHER);
  await expect.poll(() => found(page, said)).toEqual(left);
  expect((await found(page, 'Hers')).pages).toBe(0);
  await page.goto(`/bulletins?course=${database.course}`);
  await expect(words(page)).toHaveValue(said);
  await page.goto('/class-settings?manage=new&step=2');
  await expect(className(page)).toHaveValue(said);
  expect(await isPrinted()).toBe('f');
  await page.goto('/class-settings?manage=student-page');
  await expect.poll(isPrinted).toBe('t');
});

test('a class half made before the update is still there after it, and only for its own teacher', async ({ page }) => {
  /** As the app before the update kept it. */
  const keptTheOldWay = () =>
    page.evaluate(() => {
      localStorage.setItem('fv-new-class', JSON.parse(localStorage.getItem('gb-new-class')));
      localStorage.removeItem('gb-new-class');
    });
  await page.goto('/class-settings?manage=new');
  await button(page, 'Not in the BC Curriculum? Make Your Own Class').click();
  await className(page).fill('Begun last week');
  await keptTheOldWay();
  await page.goto('/class-settings?manage=new&step=2');
  await expect(className(page)).toHaveValue('Begun last week');

  // The sign-in is gone by the time the update comes, and someone else is the first to open it.
  await leftSignedOut(page);
  await keptTheOldWay();
  await signIn(page, await secondTeacher());
  for (let times = 0; times < 2; times += 1) {
    await page.goto('/class-settings?manage=new');
    await button(page, 'Not in the BC Curriculum? Make Your Own Class').click();
    await expect(className(page)).toHaveValue('');
  }
  await leftSignedOut(page);
  await signIn(page, TEACHER);
  await page.goto('/class-settings?manage=new&step=2');
  await expect(className(page)).toHaveValue('Begun last week');
});

test('a card printed with no internet still is after the demo, and after a Sign Out before the server answers', async ({
  page,
  database,
  saves,
}) => {
  const isPrinted = await printCard(page, database);
  await page.goto('/login.html?demo=1');
  await button(page, 'Demo Mode').click();
  await button(page, 'Sign In').click();
  await signIn(page, TEACHER);
  let asked = 0;
  saves.onSave = async ({ name, route, land }) => {
    if (name !== 'class_cards') return (await land())();
    asked += 1;
    return route.abort('failed');
  };
  await page.goto('/class-settings?manage=student-page');
  await expect.poll(() => asked).toBeGreaterThan(0);
  await button(page, 'Account menu').click();
  await page.getByRole('menuitem', { name: 'Sign Out' }).click();
  await expect(page).toHaveURL(/login/);
  expect(await isPrinted()).toBe('f');

  saves.onSave = null;
  await signIn(page, TEACHER);
  await page.goto('/class-settings?manage=student-page');
  await expect.poll(isPrinted).toBe('t');
});

test('Try Demo Mode asks nothing where nothing would be lost, and asks where the old app’s own saves would be', async ({
  page,
  saves,
}) => {
  const asked = [];
  page.on('dialog', box => (asked.push(box.message()), box.dismiss()));
  const letSignIn = await endSignIn(page);
  await page.goto('/login.html');
  await button(page, 'Try Demo Mode').click();
  await expect(button(page, 'Demo Mode')).toBeVisible();
  expect(asked).toEqual([]);
  await button(page, 'Demo Mode').click();
  await button(page, 'Sign In').click();

  await letSignIn();
  await signIn(page, TEACHER);
  saves.onSave = ({ route }) => route.abort('internetdisconnected');
  await page.evaluate(() => void window.v2Queue.push('upsert_note', { p_body: 'From before the move' }));
  await expect.poll(() => page.evaluate(() => window.v2Queue.stats().queued)).toBe(1);
  await endSignIn(page);
  await page.reload(); // the server says so as the page opens, and the class's copies go with it
  await expect(page).toHaveURL(/login/);
  await button(page, 'Try Demo Mode').click();
  await expect.poll(() => asked).toHaveLength(1);
  expect(asked[0]).toContain('Anything not synced to your account will be lost.');
  await expect(page).toHaveURL(/login/);
  expect(await page.evaluate(() => window.v2Queue.stats().queued)).toBe(1);
});

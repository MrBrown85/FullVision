// What a teacher left on a device and never came back for goes once they haven't been signed in there for 30 days
// (docs/decisions/2026-12-30-kept-work-goes-after-30-days.md): marks, saves, photos and words. Nothing of anyone who has
// been in since goes, and nothing goes by a clock that is wrong. The new layer only.
import { randomUUID } from 'node:crypto';
import { cell, chooseCell, comment, grader, openGrader } from '../e2e/new-grader.js';
import { ask, quoted } from './local-database.js';
import { COMES_BACK, isCounting, onDay, open, shut } from './on-day.js';
import { expect, test } from './saves.js';
import { endSignIn, leftSignedOut, secondTeacher, signIn } from './second-teacher.js';
import { IS_NEW, TEACHER } from './where.js';

test.skip(!IS_NEW, 'The new layer only');

const ALL = ['mark', 'words', 'save', 'photo'];
const button = (page, name) => page.getByRole('button', { name, exact: true });

/** What the device holds with these words in it: a mark the server hasn't had, a bulletin half written, one of the old app's
    saves, and a handout's photo. */
const held = (page, said) =>
  page.evaluate(
    async ({ said, all }) => {
      const done = asked => new Promise(resolve => (asked.onsuccess = () => resolve(asked.result)));
      const texts = [JSON.stringify({ ...localStorage })];
      for (const { name } of await indexedDB.databases()) {
        const database = await done(indexedDB.open(name));
        for (const store of database.objectStoreNames)
          texts.push(JSON.stringify(await done(database.transaction(store).objectStore(store).getAll())));
        database.close();
      }
      return all.filter(kind => texts.some(text => text.includes(`${said} ${kind}`)));
    },
    { said, all: ALL },
  );

/** No change reaches the server, though whoever signs in is let in and sees their classes. */
const outOfReach = async ({ name, route, land }) =>
  name === 'create_observation' || route.request().postDataJSON()?.p_changes?.length
    ? route.abort('connectionfailed')
    : (await land())();

/** Leaves one of each with the server out of reach. The class is the one open. */
async function leaveAll(page, saves, course, { who, work }, said) {
  saves.onSave = outOfReach;
  await page.goto(`/gradebook?course=${course}`);
  await openGrader(page, who, work);
  await comment(page).fill(`${said} mark`);
  await button(grader(page), 'Done').click();
  await page.evaluate(async said => {
    window.v2Queue.enqueue('create_observation', { p_course_id: crypto.randomUUID(), p_body: `${said} save` }, {});
    const ref = { course: 'c-not-made-yet', assessment: 'a-not-made-yet', resource: 'r-not-made-yet' };
    await window._wireWorkQueue().addHandout(ref, [{ blob: new Blob(['a page']), name: `${said} photo` }]);
  }, said);
  await page.goto(`/bulletins?course=${course}`);
  await page.getByRole('button', { name: /^Write to/ }).click();
  await page.getByRole('form').getByRole('textbox', { name: 'Words', exact: true }).fill(`${said} words`);
  await expect.poll(() => held(page, said)).toEqual(ALL);
}

const BEN = { who: 'Ben Cedar', work: 'Points Quiz' };
const fresh = () => `Left ${randomUUID()}`;
const stored = words => ask(`select count(*) from fv.mark_part where words = ${quoted(words)}`);

/** The page's sign-in lasts, whatever day it is. */
const lasts = page =>
  page.evaluate(() => {
    const key = Object.keys(localStorage).find(each => each.endsWith('-auth-token'));
    const session = JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key, JSON.stringify({ ...session, expires_at: session.expires_at + 90 * 24 * 3600 }));
  });

/** The sign-in has ended, and FullVision has been opened since: their days away have begun. */
async function goesAway(page) {
  await leftSignedOut(page);
  await open(page);
}

/** On each of these days, what is still here. */
async function staysUntil(page, said, days, kinds = ALL) {
  for (const day of days) {
    await onDay(page, day);
    await open(page);
    expect(await held(page, said), `day ${day}`).toEqual(kinds);
  }
}
async function goesOn(page, said, day) {
  await onDay(page, day);
  await open(page);
  await expect.poll(() => held(page, said)).toEqual([]);
}

test('what a teacher left stays on day 30, and on day 31 it is gone and is never sent', async ({
  page,
  database,
  saves,
}) => {
  const said = fresh();
  await onDay(page, 0);
  await leaveAll(page, saves, database.course, BEN, said);
  await goesAway(page);
  await staysUntil(page, said, [30]);
  await goesOn(page, said, 31);

  await onDay(page, 0);
  saves.onSave = null;
  await signIn(page, TEACHER);
  await expect(button(page, 'All changes saved')).toBeAttached();
  await page.waitForTimeout(2000); // for what should not be sent
  expect(await stored(`${said} mark`)).toBe('0');
});

test('one who has been in since loses nothing: the mark goes, and the days are counted again', async ({
  page,
  database,
  saves,
}) => {
  const said = fresh();
  await onDay(page, 0);
  await leaveAll(page, saves, database.course, BEN, said);
  await goesAway(page);
  // The old app's save goes to the old tables, which aren't here.
  saves.onSave = async ({ name, route, land }) =>
    name === 'create_observation' ? route.abort('connectionfailed') : (await land())();
  await signIn(page, TEACHER);
  await expect.poll(() => stored(`${said} mark`), { timeout: 45_000 }).toBe('1');
  await lasts(page);
  await onDay(page, 20);
  await open(page, '/dashboard');
  const left = ALL.filter(kind => kind !== 'mark');
  await goesAway(page);
  await staysUntil(page, said, [50], left);
  await goesOn(page, said, 51);
});

for (const address of ['/gradebook', '/login.html'])
  test(`one signed in until the server ends it as ${address} opens, on day 80, has 30 days from then`, async ({
    page,
    database,
    saves,
  }) => {
    const said = fresh();
    await onDay(page, 0);
    await leaveAll(page, saves, database.course, BEN, said);
    await open(page, '/dashboard');
    await shut(page);
    await endSignIn(page);
    await onDay(page, 80);
    await open(page, address);
    await expect(page.getByLabel('Email')).toBeVisible();
    await staysUntil(page, said, [80, 110]);
    await goesOn(page, said, 111);
  });

for (const [how, site] of COMES_BACK)
  test(`one back on day 10${how}, whose sign-in the server ends on day 45, has 30 days from then`, async ({
    page,
    database,
    saves,
  }) => {
    const said = fresh();
    await onDay(page, -10);
    await goesAway(page);
    expect(await isCounting(page)).toBe(true);
    await onDay(page, 0, site);
    await signIn(page, TEACHER);
    await leaveAll(page, saves, database.course, BEN, said);
    await shut(page);
    await endSignIn(page);
    await onDay(page, 35);
    await open(page, '/gradebook');
    await expect(page.getByLabel('Email')).toBeVisible();
    await staysUntil(page, said, [35, 65]);
    await goesOn(page, said, 66);
  });

test('a teacher still signed in loses nothing, however long ago it was', async ({ page, database, saves }) => {
  const said = fresh();
  await onDay(page, 0);
  await leaveAll(page, saves, database.course, BEN, said);
  await open(page, '/dashboard');
  await lasts(page);
  await onDay(page, 80);
  await open(page, '/dashboard');
  await open(page, '/login.html');
  expect(await held(page, said)).toEqual(ALL);
});

test('work from before any day was noted counts from the day it is first found', async ({ page, database, saves }) => {
  const said = fresh();
  await onDay(page, 0, null);
  await leaveAll(page, saves, database.course, BEN, said);
  await leftSignedOut(page);
  await staysUntil(page, said, [100, 130]);
  await goesOn(page, said, 131);
});

test('a device whose clock is wrong deletes nothing, then or once it is right', async ({ page, database, saves }) => {
  const said = fresh();
  await onDay(page, 0);
  await leaveAll(page, saves, database.course, BEN, said);
  // Back a year as they are first found away: that isn't the day it counts from.
  await shut(page);
  await onDay(page, -365, 0);
  await goesAway(page);
  await staysUntil(page, said, [1]);
  // Ahead a year, on two different days, and by as long as the site's copy of the file is old.
  for (const day of [365, 366]) {
    await onDay(page, day, 2, day - 2);
    await open(page);
    expect(await held(page, said), `day ${day}`).toEqual(ALL);
  }
  await staysUntil(page, said, [3, 31]);
  await goesOn(page, said, 32);
});

test('two teachers on one computer: only the one who hasn’t been in loses anything, and what is nobody’s goes in its own time', async ({
  page,
  database,
  saves,
}) => {
  const [first, second, nobodys] = [fresh(), fresh(), fresh()];
  const email = await secondTeacher();
  await onDay(page, 0);
  await leaveAll(page, saves, database.course, BEN, first);
  await goesAway(page);
  await signIn(page, email);
  await lasts(page);
  // The second is in on day 10, and leaves what they have too. A save the old app kept with no name on it turns up then.
  await onDay(page, 10);
  await page.goto('/bulletins');
  await page.getByRole('button', { name: /^Write to/ }).click();
  await page.getByRole('form').getByRole('textbox', { name: 'Words', exact: true }).fill(`${second} words`);
  await page.evaluate(said => {
    const entries = [{ id: crypto.randomUUID(), owner: null, endpoint: 'x', payload: { p_body: `${said} save` } }];
    localStorage.setItem('fv-outbox-aside-nobody', JSON.stringify({ entries, dead: [], ids: {} }));
  }, nobodys);
  const all = () => Promise.all([first, second, nobodys].map(said => held(page, said)));
  await open(page, '/dashboard');
  expect(await all()).toEqual([ALL, ['words'], ['save']]);

  await onDay(page, 31);
  await open(page, '/dashboard');
  await expect.poll(all).toEqual([[], ['words'], ['save']]);
  await onDay(page, 41);
  await open(page, '/dashboard');
  await expect.poll(all).toEqual([[], ['words'], []]);
});

test('what is nobody’s has days of its own, not those of something that has gone', async ({ page }) => {
  const [first, next] = [fresh(), fresh()];
  const leave = said =>
    page.evaluate(said => {
      const entries = [{ id: crypto.randomUUID(), owner: null, endpoint: 'x', payload: { p_body: `${said} save` } }];
      localStorage.setItem('fv-outbox-aside-nobody', JSON.stringify({ entries, dead: [], ids: {} }));
    }, said);
  await onDay(page, 0);
  await leave(first);
  await open(page, '/dashboard');
  await lasts(page);
  await onDay(page, 5);
  await page.evaluate(() => localStorage.removeItem('fv-outbox-aside-nobody'));
  await open(page, '/dashboard');
  await leave(next);
  await onDay(page, 40);
  await open(page, '/dashboard');
  expect(await held(page, next)).toEqual(['save']);
  await onDay(page, 71);
  await open(page, '/dashboard');
  await expect.poll(() => held(page, next)).toEqual([]);
});

test('in Demo Mode nothing is looked at: what a teacher left stays, and so does what the visitor did', async ({
  page,
  database,
  saves,
}) => {
  const said = fresh();
  await onDay(page, 0);
  await leaveAll(page, saves, database.course, BEN, said);
  // Demo Mode asks before it lets go of one of the old app's saves, and that question isn't this rule's.
  await page.evaluate(() => window.v2Queue.clear());
  const left = ALL.filter(kind => kind !== 'save');
  await goesAway(page);
  await page.goto('/login.html?demo=1');
  await expect(button(page, 'Demo Mode')).toBeVisible();
  await page.goto('/gradebook');
  await chooseCell(await cell(page, 'Cece Adeyemi', 'Data Reading Quiz'));
  await page.keyboard.type('9');
  await page.keyboard.press('Enter');
  await onDay(page, 60);
  await open(page, '/gradebook');
  await expect(await cell(page, 'Cece Adeyemi', 'Data Reading Quiz')).toHaveText(/^9/);
  expect(await held(page, said)).toEqual(left);
});

// What is on screen while a class is on its way, or doesn't come: never another class's students under its name, and never
// that a class or a teacher has nothing when the server didn't say so. The new layer only.
import { cell, chooseCell } from '../e2e/new-grader.js';
import { answerPage, expect, signInAs, test as base } from './saves.js';
import { SECOND_CLASS, secondTeacher } from './second-teacher.js';
import { openUsualNext } from './usual-class.js';
import { IS_NEW, SERVER, TEACHER } from './where.js';

const test = base.extend({
  /** The made-up teacher's computer, signed in, on the usual class. A class that can't be read is an error on the page too,
      which `page` allows none of. */
  desk: async ({ browser, contextOptions, baseURL, database }, use) => {
    await openUsualNext(database);
    const context = await browser.newContext({ ...contextOptions, baseURL, serviceWorkers: 'block' });
    const page = await context.newPage();
    await signInAs(page, TEACHER, { sent: [], onSave: null });
    await page.goto('about:blank'); // it hears of the classes a test makes when it is next open
    await use(page);
    await context.unrouteAll({ behavior: 'ignoreErrors' });
    await context.close();
    await openUsualNext(database);
  },
});

test.skip(!IS_NEW, 'The new layer only');

const EXCHANGE = SERVER.url + '/rest/v1/rpc/exchange';
const roster = page => page.getByRole('complementary', { name: 'Student roster' });
const students = page => roster(page).getByRole('listitem');
const picker = page => page.getByRole('combobox', { name: 'Select course' });
const button = (page, name) => page.getByRole('button', { name, exact: true });

/** A class with one student, by their last name. */
async function classOf(database, p_name, p_last_name) {
  const id = await database.call('create_course', { p_name, p_grade_level: '8' });
  await database.call('create_student_and_enroll', { p_course_id: id, p_first_name: 'Zed', p_last_name });
  return id;
}

/** Holds everything asked of these classes from now on. `let(id)` lets one's go, and `let(id, true)` loses it. */
async function hold(page, ids) {
  const held = Object.fromEntries(ids.map(id => [id, []]));
  const gone = {};
  const answer = (route, isLost) => (isLost ? route.abort('connectionfailed') : route.fallback());
  await page.context().route(EXCHANGE, route => {
    const id = ids.find(each => route.request().postData()?.includes(each));
    if (!id || id in gone) return answer(route, gone[id]);
    held[id].push(route);
  });
  return {
    held,
    let: async (id, isLost = false) => {
      gone[id] = isLost;
      for (const route of held[id].splice(0)) await answer(route, isLost).catch(() => {}); // given up by the page
    },
  };
}

for (const [how, isLost] of [
  ['comes late', false],
  ['is lost once', true],
])
  test(`of two classes picked quickly the last is shown, and only its students: the first ${how}`, async ({
    desk: page,
    database,
  }) => {
    const [one, two] = [
      await classOf(database, 'Picked First', 'Zane'),
      await classOf(database, 'Picked Last', 'Young'),
    ];
    const loads = await hold(page, [one, two]);
    await page.goto('/dashboard');
    await expect(picker(page).locator(`option[value="${two}"]`)).toBeAttached();
    await expect(students(page).filter({ hasText: 'Birch' })).toBeVisible();
    await picker(page).selectOption(one);
    await expect.poll(() => loads.held[one].length).toBeGreaterThan(0);
    await picker(page).selectOption(two);
    await loads.let(one, isLost);
    // The second is asked for once the first is answered.
    await expect.poll(() => loads.held[two].length).toBeGreaterThan(0);
    await page.waitForTimeout(700);
    expect(await page.locator('body').innerText()).not.toContain('Zane');
    await loads.let(one);
    await loads.let(two);
    await expect(students(page)).toHaveText([/Young/]);
    await expect(picker(page)).toHaveValue(two);
    await page.waitForTimeout(700);
    await expect(students(page)).toHaveText([/Young/]);
  });

// S13 in live-faults.md: both fail until it is mended, then take .fail off. In the first the class that doesn't come is the one
// last open, so it is asked for first.
for (const [how, isLost] of [
  ['is lost each time', true],
  ['never comes', false],
])
  test.fail(`a class whose answer ${how} holds up no mark in another`, async ({ desk: page, database }) => {
    const stuck = await classOf(database, `Stuck ${isLost}`, 'Yew');
    const holds = { enrollment_id: await database.student('Dev'), assessment_id: await database.work('Points Quiz') };
    const stored = async () => (await database.rows('score', holds))[0]?.value ?? null;
    const fresh = (await stored()) === 18 ? 19 : 18;
    const loads = await hold(page, [stuck]);
    if (isLost) await loads.let(stuck, true);
    await page.goto('/dashboard');
    await expect(students(page).filter({ hasText: 'Birch' })).toBeVisible();
    await picker(page).selectOption(stuck);
    if (isLost) {
      await expect(page.locator('main')).toContainText('This Class Didn’t Load');
      await page.reload();
      await expect(page.locator('main')).toContainText('This Class Didn’t Load');
    } else await expect.poll(() => loads.held[stuck].length).toBeGreaterThan(0);
    await picker(page).selectOption(database.course);
    await expect(students(page).filter({ hasText: 'Birch' })).toBeVisible();
    await page.getByRole('link', { name: 'Gradebook', exact: true }).click();
    await chooseCell(await cell(page, 'Dev Elm', 'Points Quiz'));
    await page.keyboard.type(String(fresh));
    await page.keyboard.press('Enter');
    await expect.poll(stored, { timeout: 35_000 }).toBe(fresh);
  });

for (const [why, isPlane, says] of [
  ['the server can’t read', false, 'This Class Didn’t Load'],
  ['never opened here, with no internet,', true, 'This class needs a connection to open the first time'],
])
  test(`a class ${why} is said not to have come, never to have no students, and comes when it can`, async ({
    desk: page,
    database,
  }) => {
    const id = await classOf(database, `Comes Later ${isPlane}`, 'Yarrow');
    const loads = await hold(page, [id]);
    await page.goto('/dashboard');
    await expect(students(page).filter({ hasText: 'Birch' })).toBeVisible();
    await loads.let(id, true);
    if (isPlane)
      await page.evaluate(() => Object.defineProperty(navigator, 'onLine', { get: () => window.isBack === true }));
    await picker(page).selectOption(id);
    await expect(page.locator('main')).toContainText(says, { timeout: 5000 });
    expect(await page.locator('body').innerText()).not.toMatch(/No Students|Add Students|Birch/i);

    await loads.let(id);
    await page.evaluate(() => {
      window.isBack = true;
      window.dispatchEvent(new Event('online'));
    });
    await picker(page).selectOption(id);
    await expect(students(page)).toHaveText([/Yarrow/], { timeout: 45_000 });
  });

test('a first opening the server doesn’t answer says FullVision didn’t open, never that there are no classes', async ({
  browser,
  contextOptions,
  baseURL,
}) => {
  const email = await secondTeacher();
  const context = await browser.newContext({ ...contextOptions, baseURL, serviceWorkers: 'block' });
  const page = await context.newPage();
  const saves = { sent: [], onSave: null };
  // The sign-in itself is good.
  saves.onSave = async ({ name, route, land }) =>
    /^(my_classes|exchange)$/.test(name) ? route.abort('connectionfailed') : (await land())();
  await answerPage(page, saves);
  await page.goto('/login.html');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(SERVER.password);
  await button(page, 'Sign In').click();
  await expect(page.getByRole('heading', { name: 'FullVision Didn’t Open' })).toBeVisible({ timeout: 40_000 });
  expect(await page.locator('body').innerText()).not.toMatch(/No Classes/i);
  saves.onSave = null;
  await button(page, 'Try Again').click();
  await expect(picker(page).getByRole('option', { name: SECOND_CLASS })).toBeAttached();
  await context.close();
});

// A student's work beside the grading in a signed-in class, where it comes from a server (e2e/work-stand-in.js) and can
// be late, or not come. Every name and picture is made up.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { grader, grid, openGrader, status, step } from './new-grader.js';
import { FONTS, useFont } from './wide-font.js';
import { ALICE, server, workSeed } from './work-stand-in.js';

const side = page => grader(page).getByRole('region', { name: 'Student Work' });
const pictures = page => side(page).getByRole('img');

/** What the server holds can change under the page: `change` has its list, and `answer` what it says to one kind of ask. */
async function open(page, { seed = workSeed(1), delay = 0, answers } = {}) {
  await page.setViewportSize({ width: 1440, height: 900 });
  const fetched = await server(page, seed, delay);
  await page.addInitScript(() => {
    const { rpc } = window._supabase;
    window.__asked = [];
    window.__answers = {};
    window._supabase.rpc = async (name, params) => {
      window.__asked.push(name);
      const answer = window.__answers[name];
      return answer ? answer(await rpc(name, params), params) : rpc(name, params);
    };
  });
  if (answers) await page.addInitScript(answers);
  await page.goto(NEW_APP + '/gradebook');
  await expect(grid(page)).toBeVisible();
  return fetched;
}

test('asks for the newest hand-ins as it opens (A8)', async ({ page }) => {
  const opened = Date.now();
  await open(page);
  const lists = () =>
    page.evaluate(() => window.__asked.filter(each => each === 'list_course_submissions_since').length);
  await expect.poll(lists).toBeGreaterThan(0);
  await page.waitForLoadState('networkidle');
  const before = await lists();
  // Handed in since the Gradebook loaded: Alice's second takes the place of her first.
  await page.evaluate(() => {
    window.__answers.list_course_submissions_since = ({ data }) => {
      const [first] = data.submissions;
      const again = { ...first, id: 'e2e00000-0000-4000-8000-000000000999', version: 2, note: 'My second try.' };
      return { data: { ...data, submissions: [...data.submissions, again] }, error: null };
    };
  });
  await openGrader(page, 'Alice Anderson', 'Piece 1');
  await expect(side(page).getByText('My second try.')).toBeVisible();
  expect(await lists()).toBeGreaterThan(before);
  // Sooner than the 30 seconds within which a page's own look asks nothing.
  expect(Date.now() - opened).toBeLessThan(30_000);
});

test('asks for the hand-ins once, however long it is open with nothing touched', async ({ page }) => {
  const going = new Set();
  page.on('request', r => going.add(r));
  for (const end of ['requestfinished', 'requestfailed']) page.on(end, r => going.delete(r));
  await open(page);
  for (let i = 0; i < 4; i++) {
    await page.waitForTimeout(3000);
    console.log(
      'LOOK going',
      JSON.stringify([...going].map(r => [r.method(), r.url().slice(0, 160), r.resourceType()])),
    );
  }
  await openGrader(page, 'Alice Anderson', 'Piece 1');
  await expect(pictures(page)).toHaveCount(1);
  const lists = () =>
    page.evaluate(() => window.__asked.filter(each => each === 'list_course_submissions_since').length);
  const once = await lists();
  await page.waitForTimeout(2000);
  expect(await lists()).toBe(once);
});

test('a page is a grey box, then its small picture, then the whole one, and never a broken picture (D18)', async ({
  page,
}) => {
  const lets = {};
  const waits = { small: new Promise(go => (lets.small = go)), whole: new Promise(go => (lets.whole = go)) };
  await open(page, { delay: path => (path.includes(ALICE) ? waits[/-thumb/.test(path) ? 'small' : 'whole'] : 0) });
  await openGrader(page, 'Alice Anderson', 'Piece 1');
  const sheet = side(page).getByRole('figure', { name: 'Page 1 of 1' });
  await expect(sheet).toBeVisible();
  const empty = await sheet.boundingBox();
  expect(empty.height).toBeGreaterThan(300);
  await expect(sheet).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(pictures(page)).toHaveCount(0);

  const drawn = () => pictures(page).evaluate(each => each.naturalWidth);
  lets.small();
  await expect(pictures(page)).toHaveCount(1);
  await expect.poll(drawn).toBeGreaterThan(0);
  const small = await drawn();
  // It fills the page's own place.
  expect(Math.round((await pictures(page).boundingBox()).width)).toBe(Math.round((await sheet.boundingBox()).width));
  lets.whole();
  await expect.poll(drawn).toBeGreaterThan(small);
});

test('a picture that comes after › is never under the next name (D20)', async ({ page }) => {
  let go;
  const held = new Promise(done => (go = done));
  await open(page, { delay: path => (path.includes(ALICE) ? held : 0) });
  await openGrader(page, 'Alice Anderson', 'Piece 1');
  await step(page, 'Next').click();
  await expect(grader(page).locator('header p').first()).toHaveText('Bob Baker');
  await expect(pictures(page)).toHaveCount(1);
  const bobs = await pictures(page).getAttribute('src');
  go();
  await step(page, 'Previous').click();
  await expect(pictures(page)).toHaveCount(1);
  expect(await pictures(page).getAttribute('src')).not.toBe(bobs);
  await step(page, 'Next').click();
  await expect(pictures(page)).toHaveAttribute('src', bobs);
});

test('typed writing says it is opening, then that it didn’t, and opens on Try Again (F3)', async ({ page }) => {
  const seed = workSeed(1);
  seed.submissions = [{ ...seed.submissions[1], files: [], writing: { chars: 9, start: 'Bob wrote' } }];
  await open(page, {
    seed,
    answers: () => {
      const body = { v: 1, blocks: [{ t: 'p', c: [{ x: 'Bob wrote' }] }] };
      window.__answers.get_submission_writing = () => new Promise(give => (window.__give = give));
      window.__good = { data: { body }, error: null };
    },
  });
  await openGrader(page, 'Bob Baker', 'Piece 1');
  const writing = side(page).getByRole('region', { name: 'Writing' });
  await expect(writing).toHaveText('Opening the writing…');
  await page.evaluate(() => window.__give({ data: null, error: { message: 'offline' } }));
  await expect(writing).toContainText('The writing didn’t open. Check your connection, then open it again.');
  await writing.getByRole('button', { name: 'Try Again' }).click();
  await expect(writing).toHaveText('Opening the writing…');
  await page.evaluate(() => window.__give(window.__good));
  await expect(writing).toHaveText('Bob wrote');
});

test('work that didn’t load says so beside the rubric or, where the class takes none, over it, and comes with Try Again', async ({
  page,
}) => {
  const seed = workSeed(1);
  await open(page, {
    seed,
    answers: () => {
      window.__answers.get_class_bundle = came => {
        if (came.data?.gradebook) came.data.gradebook.course.send_work = !location.search.includes('off');
        return came;
      };
      window.__answers.list_course_submissions_since = came =>
        window.__isBack ? came : { data: null, error: { message: 'offline' } };
    },
  });
  const says = part => part.getByText('Work Didn’t Load');
  await openGrader(page, 'Alice Anderson', 'Piece 1');
  await expect(says(side(page))).toBeVisible();
  await expect(grader(page).getByText('Not In')).toHaveCount(0);

  await page.goto(NEW_APP + '/gradebook?off');
  await expect(grid(page)).toBeVisible();
  await openGrader(page, 'Alice Anderson', 'Piece 1');
  await expect(says(grader(page))).toBeVisible();
  await expect(side(page)).toHaveCount(0);
  await page.evaluate(() => (window.__isBack = true));
  await grader(page).getByRole('button', { name: 'Try Again' }).click();
  await expect(pictures(page)).toHaveCount(1);
  await expect(says(grader(page))).toHaveCount(0);
});

test('opened before the list of work comes, the page keeps its height and says nothing was handed in when none is', async ({
  page,
}) => {
  const seed = workSeed(1);
  Object.assign(seed.assessments[0], { scoreMode: 'points', maxPoints: 10 });
  await open(page, {
    seed,
    answers: () => {
      const come = new Promise(go => (window.__come = go));
      const none = ({ data }) => ({ data: { ...data, assessments: [], submissions: [] }, error: null });
      window.__answers.list_course_submissions_since = came => come.then(() => none(came));
    },
  });
  await openGrader(page, 'Alice Anderson', 'Piece 1');
  await expect(side(page)).toContainText('Opening the work…');
  const height = () => grader(page).evaluate(each => each.getBoundingClientRect().height);
  expect(await height()).toBe(900 - 24);
  await page.evaluate(() => window.__come());
  await expect(grader(page).getByText('Nothing handed in.')).toBeVisible();
  await step(page, 'Next').click();
  await expect(grader(page).getByText('Nothing handed in.')).toHaveCount(0);
  expect(await height()).toBe(900 - 24);
  // Opened again, the list is here, and the page is as tall as what is in it.
  await grader(page).getByRole('button', { name: 'Done' }).click();
  await openGrader(page, 'Alice Anderson', 'Piece 1');
  expect(await height()).toBeLessThan(700);
});

/** On this device the class takes no work. The server's list, which waits for `window.__come`, says it does, with work in
    from Alice and none from Bob. */
const listComesLate = () => {
  window.__answers.get_class_bundle = came => {
    if (came.data?.gradebook) came.data.gradebook.course.send_work = false;
    return came;
  };
  const come = new Promise(go => (window.__come = go));
  window.__answers.list_course_submissions_since = ({ data }) =>
    come.then(() => ({
      data: { ...data, submissions: [{ ...data.submissions[0], sent_by: 'teacher' }] },
      error: null,
    }));
};
const chipOf = (page, words) => grader(page).locator('header').getByRole('button', { name: words });

test('work that comes after the page opened has its chip open it, and moves nothing until then (A6 B9)', async ({
  page,
}) => {
  await open(page, { answers: listComesLate });
  await openGrader(page, 'Alice Anderson', 'Piece 1');
  const levels = grader(page).getByRole('group', { name: 'Level' });
  const before = [await grader(page).boundingBox(), await levels.boundingBox()];
  // Show is there from the start, and no chip.
  await expect(chipOf(page, /^Added by you/)).toHaveCount(0);
  await page.evaluate(() => window.__come());
  const chip = chipOf(page, /^Added by you Nov 5/);
  await expect(chip).toHaveText('Added by You Nov 5');
  await expect(chip).toHaveAttribute('aria-expanded', 'false');
  await expect(chip.locator('svg')).toHaveCount(1);
  await expect(side(page)).toHaveCount(0);
  expect([await grader(page).boundingBox(), await levels.boundingBox()]).toEqual(before);
  await chip.hover();
  const line = page.getByText(/^Added by you Nov 5, .+ · 1 photo$/);
  await expect(line).toBeVisible();

  await chip.click();
  await expect(pictures(page)).toHaveCount(1);
  await expect(line).toHaveCount(0);
  await expect(chip).toBeFocused();
  // Open, it is as on any other page: no arrow, and a press gives its line.
  await expect(chip).not.toHaveAttribute('aria-expanded');
  await expect(chip.locator('svg')).toHaveCount(0);
  await chip.click();
  await expect(line).toBeVisible();
  await expect(side(page)).toHaveCount(1);
});

test('the chip opens nothing where nothing is in, or where the work already has its half', async ({ page }) => {
  await open(page, { answers: listComesLate });
  await openGrader(page, 'Bob Baker', 'Piece 1');
  await page.evaluate(() => window.__come());
  const notIn = chipOf(page, /^Not In/);
  await expect(notIn).toBeVisible();
  await expect(notIn).not.toHaveAttribute('aria-expanded');
  await notIn.click();
  await expect(side(page)).toHaveCount(0);
  await step(page, 'Previous').click();
  await expect(pictures(page)).toHaveCount(1);
  await expect(chipOf(page, /^Added by you/)).not.toHaveAttribute('aria-expanded');
});

test.describe('in the wide font too', () => {
  // It is a style the page's own rules would refuse. The other tests keep those rules.
  test.use({ bypassCSP: true });

  test('on a phone the chip that opens work covers nothing beside it, and nothing covers it', async ({ page }) => {
    await open(page, { answers: listComesLate });
    await openGrader(page, 'Alice Anderson', 'Piece 1');
    await page.evaluate(() => window.__come());
    const bar = grader(page).locator('header');
    const chip = chipOf(page, /^Added by you/);
    await expect(chip).toHaveAttribute('aria-expanded', 'false');
    const buttons = [chip, step(page, 'Previous'), step(page, 'Next'), bar.getByRole('button', { name: 'Done' })];
    /** At its middle and near each end. */
    const isOnTop = part =>
      part.evaluate(each => {
        const { left, top, width, height } = each.getBoundingClientRect();
        return [left + 4, left + width / 2, left + width - 4].map(x =>
          each.contains(document.elementFromPoint(x, top + height / 2)),
        );
      });
    const all = [true, true, true];
    for (const width of [400, 320])
      for (const font of FONTS) {
        await page.setViewportSize({ width, height: 720 });
        await useFont(page, font);
        const at = `${width} ${font}`;
        expect(await Promise.all(buttons.map(isOnTop)), at).toEqual([all, all, all, all]);
        expect(await isOnTop(bar.getByText('1 of 2', { exact: true })), at).toEqual(all);
        // Its arrow is whole, however little room the words have.
        const [inside, arrow] = [await chip.boundingBox(), await chip.locator('svg').boundingBox()];
        expect(arrow.width, at).toBe(10);
        expect(arrow.x + arrow.width, at).toBeLessThanOrEqual(inside.x + inside.width);
      }
    await chip.click();
    await expect(pictures(page)).toHaveCount(1);
  });
});

test('at 600 px the chip that says what came in stays, and Late goes (B23)', async ({ page }) => {
  const seed = workSeed(1);
  seed.assessments[0].dueDate = '2026-11-04';
  seed.submissions.pop();
  await open(page, { seed });
  await openGrader(page, 'Alice Anderson', 'Piece 1');
  const bar = grader(page).locator('header');
  await page.setViewportSize({ width: 601, height: 900 });
  await expect(bar.getByText('Handed In Nov 5')).toBeVisible();
  await expect(bar.getByText('Late', { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 600, height: 900 });
  await expect(bar.getByText('Handed In Nov 5')).toBeVisible();
  await expect(bar.getByText('Late', { exact: true })).toBeHidden();
  // With nothing in it says so there too.
  await step(page, 'Next').click();
  await expect(bar.getByRole('button', { name: /^Not In/ })).toBeVisible();
  for (const words of ['Missing', 'Excused']) {
    await status(page, words).click();
    await expect(bar.getByRole('button', { name: words })).toBeVisible();
  }
});

for (const key of ['Enter', 'Space'])
  test(`${key} on the chip opens the work too`, async ({ page }) => {
    await open(page, { answers: listComesLate });
    await openGrader(page, 'Alice Anderson', 'Piece 1');
    await page.evaluate(() => window.__come());
    const chip = chipOf(page, /^Added by you/);
    await expect(chip).toHaveAttribute('aria-expanded', 'false');
    await chip.press(key);
    await expect(pictures(page)).toHaveCount(1);
    await expect(chip).toBeFocused();
    await expect(page.getByText(/^Added by you Nov 5, .+ · 1 photo$/)).toHaveCount(0);
  });

test.describe('by finger', () => {
  test.use({ hasTouch: true });

  test('one tap on the chip opens the work, and leaves no line over it', async ({ page }) => {
    await open(page, { answers: listComesLate });
    await openGrader(page, 'Alice Anderson', 'Piece 1');
    await page.setViewportSize({ width: 400, height: 720 });
    await page.evaluate(() => window.__come());
    const chip = chipOf(page, /^Added by you/);
    await expect(chip).toHaveAttribute('aria-expanded', 'false');
    await chip.tap();
    await expect(pictures(page)).toHaveCount(1);
    await expect(page.getByText(/^Added by you Nov 5, .+ · 1 photo$/)).toHaveCount(0);
    // It is open once: a tap now gives the line, and the work stays.
    await chip.tap();
    await expect(page.getByText(/^Added by you Nov 5, .+ · 1 photo$/)).toBeVisible();
    await expect(pictures(page)).toHaveCount(1);
  });
});

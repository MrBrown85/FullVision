/**
 * The speed guard of the computer app, on the live site's data layer: the Gradebook, the Grader and Assignments, on Demo Mode's
 * class of 27 students and 52 pieces of work with about 640 pieces of student work in (work-in.js), at a quarter of the CPU's
 * speed, near a school Chromebook. The old app's was tests/speed-guard.test.js.
 *
 * Each step is timed ROUNDS times, from the press reaching the page to the first frame that shows what it does, and the middle
 * one is held to its limit in LIMITS. The numbers are in the run's summary.
 *
 *   npx playwright test --config=playwright.speed.config.js      SPEED_ROUNDS=10 for the spread, when a limit is set
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { PIECE, workIn } from './work-in.js';

const APP = process.env.SPEED_APP;
const ROUNDS = Number(process.env.SPEED_ROUNDS) || 3;
const CPU = Number(process.env.PERF_CPU) || 4;
/** In milliseconds. */
const LIMITS = {};

const THUMB = readFileSync('assets/sample-work/cell-lab-cece-1-thumb.jpg').toString('base64');

/** Puts the work in Demo Mode's log, its photos beside it, before the next page is opened. */
async function putIn(page, { entries }) {
  await page.evaluate(
    async ([all, picture]) => {
      const bytes = Uint8Array.from(atob(picture), each => each.charCodeAt(0));
      const data = new Blob([bytes], { type: 'image/jpeg' });
      const open = indexedDB.open('fullvision demo log');
      await new Promise((done, failed) => Object.assign(open, { onsuccess: done, onerror: failed }));
      const write = open.result.transaction(['entries', 'files'], 'readwrite');
      for (const id of all.flatMap(({ arrived = [] }) => arrived))
        for (const name of [id, `${id}-small`]) write.objectStore('files').put(data, `sci8/${name}`);
      for (const entry of all) write.objectStore('entries').add(entry);
      await new Promise((done, failed) => Object.assign(write, { oncomplete: done, onerror: failed }));
      open.result.close();
    },
    [entries, THUMB],
  );
}

/** From the press reaching the page to the first frame that shows `done`. */
async function timed(page, press, done) {
  await page.evaluate(() => {
    window.pressedAt = null;
    const note = event => (window.pressedAt ??= event.timeStamp);
    for (const kind of ['pointerdown', 'keydown']) addEventListener(kind, note, { capture: true, once: true });
  });
  await press();
  await done();
  return page.evaluate(
    () => new Promise(tell => requestAnimationFrame(() => tell(Math.round(performance.now() - window.pressedAt)))),
  );
}

const grid = page => page.getByRole('grid', { name: 'Scores' });
const grader = page => page.getByRole('dialog').filter({ has: page.getByRole('button', { name: 'Done' }) });
const go = (page, name) => page.getByRole('navigation').getByRole('link', { name, exact: true });

/** The piece's title in the Gradebook, which draws only the columns in sight. */
async function titleOf(page) {
  const title = page.getByRole('button', { name: new RegExp(`^${PIECE.title}`) });
  if (!(await title.count()))
    await grid(page).evaluate(sheet => {
      for (const each of [sheet, ...sheet.querySelectorAll('*')]) each.scrollLeft = each.scrollWidth;
      for (let up = sheet.parentElement; up; up = up.parentElement) up.scrollLeft = up.scrollWidth;
    });
  await title.waitFor();
  return title;
}

/** One round: every step's time, by its name, into `took`. */
async function round(page, took) {
  await page.goto(`${APP}/gradebook`);
  await grid(page).waitFor();
  took['Gradebook, opened'] = await page.evaluate(() => Math.round(performance.now()));

  const column = await (await titleOf(page)).getAttribute('data-title');
  const cell = page.locator(`[data-row][data-column="${column}"]`).first();
  const who = grader(page).locator('header p').first();
  took['Grader, from a cell'] = await timed(
    page,
    () => cell.click(),
    () => who.waitFor(),
  );
  // Its work beside it, or the class isn't the one this is about.
  await expect(grader(page).getByRole('region', { name: 'Student Work' })).toBeVisible();
  const was = await who.textContent();
  took['Grader, next student'] = await timed(
    page,
    () => grader(page).getByRole('button', { name: 'Next Student' }).click(),
    () => expect(who).not.toHaveText(was),
  );
  const levels = grader(page)
    .getByRole('group', { name: PIECE.row, exact: true })
    .getByRole('button', { name: /^(Emerging|Extending)( [−+])?$/ });
  const at = (await levels.first().getAttribute('aria-pressed')) === 'true' ? 1 : 0;
  took['Grader, a level'] = await timed(
    page,
    () => levels.nth(at).click(),
    () => expect(levels.nth(at)).toHaveAttribute('aria-pressed', 'true'),
  );
  took['Grader, closed'] = await timed(
    page,
    () => grader(page).getByRole('button', { name: 'Done' }).click(),
    () => expect(grader(page)).toHaveCount(0),
  );

  const card = page.getByRole('article', { name: PIECE.title, exact: true });
  took['Assignments, from the Gradebook'] = await timed(
    page,
    () => go(page, 'Assignments').click(),
    () => card.waitFor(),
  );
  took['Assignments, a piece opened'] = await timed(
    page,
    () => card.getByRole('button', { name: PIECE.title, exact: true }).click(),
    () => card.locator('section [data-row]').first().waitFor(),
  );
  took['Gradebook, from Assignments'] = await timed(
    page,
    () => go(page, 'Gradebook').click(),
    () => grid(page).waitFor(),
  );
}

const middle = all => [...all].sort((one, other) => one - other)[Math.floor(all.length / 2)];

test('the Gradebook, the Grader and Assignments are as quick as they were', async ({ browser }) => {
  const rounds = [];
  for (let at = 0; at < ROUNDS; at += 1) {
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto(`${APP}/login.html?demo=1`);
    await page.getByRole('complementary', { name: 'Student roster' }).getByRole('listitem').first().waitFor();
    await putIn(page, workIn(Date.now()));
    const slow = await context.newCDPSession(page);
    await slow.send('Emulation.setCPUThrottlingRate', { rate: CPU });
    const took = {};
    rounds.push(took);
    await round(page, took).catch(async error => {
      console.log(took, (await page.locator('body').ariaSnapshot()).slice(0, 6000)); // where it stopped
      throw error;
    });
    await context.close();
  }
  const steps = Object.keys(rounds[0]).map(name => {
    const all = rounds.map(each => each[name]);
    return { name, middle: middle(all), least: Math.min(...all), most: Math.max(...all), limit: LIMITS[name] };
  });
  console.table(steps);
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `## Speed of the computer app (ms, ${ROUNDS} rounds)\n\n| Step | Middle | Least | Most | Limit |\n| --- | --- | --- | --- | --- |\n` +
        steps.map(each => `| ${Object.values(each).join(' | ')} |\n`).join(''),
    );
  expect(steps.filter(each => !(each.middle <= each.limit)).map(({ name, middle: ms, limit }) => `${name}: ${ms} ms, over ${limit}`)).toEqual([]); // prettier-ignore
});

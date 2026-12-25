// Pressing the new app as people do: twice at once, and anywhere, in Demo Mode. It holds saves: a level or a mark given
// with a double click is saved, and no press, wherever it lands, takes the page down with what was being done on it.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import { HANNAH, RUBRIC, level, nameShown, openGrader, openGradebook, saved, sign } from './new-grader.js';

test.beforeEach(({ page }) => openDemo(page));

const FIRST = 'Variable Identification';

test('a double click on a level in the Grader saves that level, and one on its − saves the −', async ({ page }) => {
  await openGradebook(page);
  await openGrader(page, HANNAH, RUBRIC);
  await level(page, FIRST, 'Extending').dblclick();
  expect((await saved(page, HANNAH, RUBRIC)).scores[0]).toBe(4);
  await sign(page, FIRST, 'Low Extending').dblclick();
  const { scores, signs } = await saved(page, HANNAH, RUBRIC);
  expect([scores[0], signs[0]]).toEqual([4, -1]);
  // A press of its own, later, still clears it.
  await level(page, FIRST, 'Extending').click();
  expect((await saved(page, HANNAH, RUBRIC)).scores[0]).toBe(0);
});

test('a level pressed for the next student in the same place, straight after the last one’s, is saved', async ({
  page,
}) => {
  await openGradebook(page);
  await openGrader(page, HANNAH, RUBRIC);
  const { x, y, width, height } = await level(page, FIRST, 'Extending').boundingBox();
  const press = async clickCount => {
    await page.mouse.move(x + width / 3, y + height / 2);
    await page.mouse.down({ clickCount });
    await page.mouse.up({ clickCount });
  };
  await press(1);
  await page.keyboard.press('ArrowRight');
  await expect(nameShown(page)).not.toHaveText(HANNAH);
  const next = await nameShown(page).textContent();
  const was = (await saved(page, next, RUBRIC)).scores[0];
  // As the browser counts it: the key between them doesn't start its count again.
  await press(2);
  expect((await saved(page, HANNAH, RUBRIC)).scores[0]).toBe(4);
  // Pressed on one they already have, it clears it.
  expect((await saved(page, next, RUBRIC)).scores[0]).toBe(was === 4 ? 0 : 4);
});

/** Presses that go anywhere, the same ones each run, so one that fails can be run again. */
function anywhere(seed) {
  let at = seed;
  return () => {
    at = (at * 1664525 + 1013904223) % 4294967296;
    return at / 4294967296;
  };
}
const PRESSES = 60;
/** The sign-in library's look, twice a minute, at whether the sign-in needs renewing. It asks for a lock only if it is free,
    skips that look if not, and looks again at the next; every request looks for itself too. The library catches this, and
    Firefox reports it all the same: it does so on a page with nothing on it but a lock refused and caught. */
const SKIPPED_LOOK = /^Acquiring an exclusive Navigator LockManager lock "lock:[^"]+" immediately failed$/;

for (const path of [
  'dashboard',
  'assignments',
  'gradebook',
  'observations',
  'bulletins',
  'reports?tab=questionnaire',
  'reports?tab=progress',
])
  test(`${PRESSES} presses anywhere on ${path} never take it down`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const real = () => errors.filter(message => !SKIPPED_LOOK.test(message));
    page.on('dialog', dialog => dialog.dismiss());
    // It prints nothing, picks no file and leaves for no other site.
    await page.addInitScript(() => (window.print = () => {}));
    await page.context().route(
      url => !url.href.startsWith(NEW_APP),
      route => route.abort(),
    );
    page.context().on('page', opened => opened.close().catch(() => {}));
    const go = () => page.goto(`${NEW_APP}/${path}`);
    await go();
    const next = anywhere(path.length * 7919);
    const { width, height } = page.viewportSize();
    const done = [];
    for (let i = 0; i < PRESSES; i++) {
      const [x, y, kind] = [Math.round(next() * width), Math.round(next() * height), next()];
      done.push(`${kind < 0.25 ? 'twice' : kind < 0.9 ? 'once' : 'Escape'} at ${x}, ${y}`);
      if (kind < 0.25) await page.mouse.dblclick(x, y);
      else if (kind < 0.9) await page.mouse.click(x, y);
      else await page.keyboard.press('Escape');
      if (!page.url().startsWith(`${NEW_APP}/${path.split('?')[0]}`)) await go();
      const isDown = await page.getByText('This Page Didn’t Open').count();
      expect(real().concat(isDown ? 'The page went down.' : []), done.slice(-4).join('; ')).toEqual([]);
    }
  });

/**
 * The Work tab's first screen of pictures, fetched before the click
 * (signed-in class, stand-in server). Colin, Dec 10 2026: pictures load
 * "quick, but definitely not at a level that anyone would pay for". A
 * student's page opened on another tab fetches, in idle time, the
 * thumbnails the Work tab shows first (shared/work-wall.js mountPiece,
 * WorkThumbs.warmLater), so clicking Work draws them with no request.
 *
 * Storage answers each picture after 400 ms, as a school network does on a
 * slow day. The time from the click to the on-screen tiles showing pictures
 * is printed for the pull request. Measured before this change (Dec 10,
 * 1366 by 900, 18 tiles on screen): about 450 ms from Grades, Competencies,
 * Observations and Learner Profile, 34 requests after the click; about
 * 25 ms from Overview, whose All Your Work rows already show every piece's
 * thumbnails.
 */
import { test, expect } from '@playwright/test';
import { server, workSeed, CID, ALICE, BOB } from './work-stand-in.js';

test.use({ viewport: { width: 1366, height: 900 } });

const PIECES = 34;
const SEED = workSeed(PIECES);
const AHEAD = 18; // shared/work-wall.js FIRST_SCREEN
const studentUrl = (sid, tab) => '/student?id=' + sid + '&course=' + CID + '&tab=' + tab;
const ofStudent = (list, sid) => list.filter(f => f.path.indexOf('/' + sid + '/') > 0);
const keptNow = page => page.evaluate(() => WorkThumbs.kept().pictures);
// Two idle turns, then past the 3-second cap on how long a busy page puts the fetch off.
const afterIdle = async page => {
  await page.evaluate(() => new Promise(r => requestIdleCallback(() => requestIdleCallback(r))));
  await page.waitForTimeout(3500);
};

/* Clicks Work and waits, in the page, for every tile on screen to show its
   picture. { ms, aids }: the time from the click, and the pieces on screen. */
function clickWork(page) {
  return page.evaluate(
    () =>
      new Promise(resolve => {
        const t0 = performance.now();
        document.getElementById('stu-tab-work').click();
        const tick = () => {
          const imgs = Array.from(document.querySelectorAll('#stu-panel .sw-card img.ww-img')).filter(img => {
            const r = img.getBoundingClientRect();
            return r.bottom > 0 && r.top < window.innerHeight;
          });
          const done = img => /^blob:/.test(img.getAttribute('src') || '') && img.complete && img.naturalWidth > 0;
          if (imgs.length && imgs.every(done)) {
            resolve({ ms: Math.round(performance.now() - t0), aids: imgs.map(img => img.getAttribute('data-aid')) });
          } else requestAnimationFrame(tick);
        };
        tick();
      }),
  );
}

const allShown = page =>
  expect
    .poll(
      () =>
        page.evaluate(
          () =>
            Array.from(document.querySelectorAll('#stu-panel .sw-card img.ww-img')).filter(
              img => /^blob:/.test(img.getAttribute('src') || '') && img.complete && img.naturalWidth > 0,
            ).length,
        ),
      { timeout: 15000 },
    )
    .toBe(PIECES);

for (const [tab, label] of [
  ['grades', 'Grades'],
  ['overview', 'Overview'],
]) {
  test('a student opened on ' + label + ': clicking Work draws the first screen with no request', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    const fetched = await server(page, SEED, 400);
    await page.goto(studentUrl(ALICE, tab));
    await expect(page.locator('#stu-tab-work')).toBeVisible({ timeout: 15000 });

    // In idle time the Work tab's first screen comes into memory (Overview's own rows fetch every piece's).
    await expect.poll(() => keptNow(page), { timeout: 15000 }).toBeGreaterThanOrEqual(AHEAD);
    const before = fetched.length;
    if (tab === 'grades') expect(before).toBe(AHEAD);
    expect(fetched.every(f => /-thumb\.jpg$/.test(f.path))).toBe(true);

    const drawn = await clickWork(page);
    const atDraw = fetched.slice(before);
    console.log(
      '[work-ahead] from ' + label + ': click to pictures ' + drawn.ms + ' ms for ' + drawn.aids.length,
      'tiles on screen; ' + before + ' requests before the click, ' + atDraw.length + ' by the time they showed',
    );
    // Every tile on screen was fetched before the click, and none since.
    expect(drawn.aids.length).toBeGreaterThan(5);
    expect(drawn.aids.length).toBeLessThanOrEqual(AHEAD);
    const ahead = fetched.slice(0, before);
    expect(drawn.aids.every(aid => ahead.some(f => f.path.indexOf('/' + aid + '/') > 0))).toBe(true);
    expect(atDraw.filter(f => drawn.aids.some(aid => f.path.indexOf('/' + aid + '/') > 0))).toEqual([]);
    expect(drawn.ms).toBeLessThan(400);

    // The rest come after, each once.
    await allShown(page);
    const all = fetched.slice();
    console.log('[work-ahead] from ' + label + ': ' + all.length + ' requests in all');
    expect(all).toHaveLength(PIECES);
    expect(new Set(all.map(f => f.path)).size).toBe(PIECES);
    expect(errors).toEqual([]);
  });
}

test('never more than one student ahead: the next student takes the place of the one before', async ({ page }) => {
  const fetched = await server(page, SEED, 400);
  await page.goto(studentUrl(ALICE, 'grades'));
  await expect(page.locator('#stu-tab-work')).toBeVisible({ timeout: 15000 });
  await expect.poll(() => keptNow(page), { timeout: 15000 }).toBe(AHEAD);
  // Bob's page on Grades: his first screen, not more of Alice's.
  await page.evaluate(url => Router.navigate(url), studentUrl(BOB, 'grades'));
  await expect.poll(() => keptNow(page), { timeout: 15000 }).toBe(AHEAD * 2);
  await afterIdle(page);
  expect(ofStudent(fetched, ALICE)).toHaveLength(AHEAD);
  expect(ofStudent(fetched, BOB)).toHaveLength(AHEAD);
  // On the Work tab nothing is fetched ahead: the tab asks for its own.
  await page.locator('#stu-tab-work').click();
  await allShown(page);
  expect(ofStudent(fetched, BOB)).toHaveLength(PIECES);
  expect(ofStudent(fetched, ALICE)).toHaveLength(AHEAD);
});

test('Save-Data on: nothing is fetched before the click', async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(Navigator.prototype, 'connection', { get: () => ({ saveData: true }), configurable: true }),
  );
  const fetched = await server(page, SEED, 400);
  await page.goto(studentUrl(ALICE, 'grades'));
  await expect(page.locator('#stu-tab-work')).toBeVisible({ timeout: 15000 });
  await afterIdle(page);
  expect(fetched).toHaveLength(0);
  await page.locator('#stu-tab-work').click();
  await allShown(page);
  expect(fetched).toHaveLength(PIECES);
});

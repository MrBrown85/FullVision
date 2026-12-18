/**
 * How many picture requests the Work tab on the teacher's student page makes
 * (signed-in class, stand-in server): one visit, a redraw, and a return
 * visit. Colin, Dec 10 2026: a 34-piece Work tab sat grey; the logs showed
 * the same 34 thumbnails fetched three times in 15 seconds.
 *
 * A picture fetched once this session is kept in memory (shared/work-thumbs.ts)
 * and asked for again only after it has been let go: the size limit, ten idle
 * minutes, a class switch or signing out. So the visit asks for each tile's
 * thumbnail once, and nothing after that does: a filter, another tab and
 * back, another student and back, the whole page drawn again (as the boot
 * does when the server's class list differs), or a redraw while the first
 * answers are still on their way.
 *
 * helpers.js `mockAuth` answers the class load; this file adds the work list
 * and Storage. Every fetch of a signed link is counted here, in Node.
 */
import { test, expect } from '@playwright/test';
import { CID, ALICE, BOB, workSeed, server as standIn } from './work-stand-in.js';
import { appBooted } from './app-booted.js';

test.use({ viewport: { width: 1366, height: 900 } });

const PIECES = 34;
const SEED = workSeed(PIECES);
const server = (page, delay) => standIn(page, SEED, delay);

const workUrl = sid => '/student?id=' + sid + '&course=' + CID + '&tab=work';
const cards = page => page.locator('#stu-panel .sw-card');
const shown = page =>
  page.evaluate(
    () =>
      Array.from(document.querySelectorAll('#stu-panel .sw-card img.ww-img')).filter(
        img => /^blob:/.test(img.getAttribute('src') || '') && img.complete && img.naturalWidth > 0,
      ).length,
  );
const allShown = page => expect.poll(() => shown(page), { timeout: 15000 }).toBe(PIECES);
const repeats = list => list.length - new Set(list.map(f => f.path)).size;

async function openWork(page, sid) {
  await page.goto(workUrl(sid));
  await expect(cards(page)).toHaveCount(PIECES, { timeout: 15000 });
}

// What the tab asked for since `from`, in a line for the pull request.
function report(name, fetched, from) {
  const part = fetched.slice(from);
  console.log('[work-thumbs] ' + name + ': ' + part.length + ' requests, ' + repeats(part) + ' repeats');
  return part;
}

test('a visit asks for each thumbnail once; a redraw and a return visit ask for none', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const fetched = await server(page, 60);

  // The visit: 34 tiles, 34 thumbnails, none twice.
  await openWork(page, ALICE);
  await allShown(page);
  const visit = report('visit', fetched, 0);
  expect(visit).toHaveLength(PIECES);
  expect(repeats(visit)).toBe(0);
  expect(visit.every(f => /-thumb\.jpg$/.test(f.path))).toBe(true);
  // The tiles on screen were asked for first (one request signs them), then the rest.
  const signed = await page.evaluate(() => window.__signed);
  expect(signed).toHaveLength(2);
  const onScreen = await page.evaluate(() =>
    Array.from(document.querySelectorAll('#stu-panel .sw-card'))
      .filter(card => card.getBoundingClientRect().top < window.innerHeight)
      .map(card => card.getAttribute('data-aid')),
  );
  expect(onScreen.length).toBeGreaterThan(5);
  expect(onScreen.length).toBeLessThan(PIECES);
  expect(onScreen.every(aid => signed[0].some(p => p.indexOf('/' + aid + '/') > 0))).toBe(true);
  expect(signed[0].length).toBeLessThan(PIECES);
  expect(signed[0].length + signed[1].length).toBe(PIECES);

  // A filter and back, and the other order: the cards rearrange.
  let from = fetched.length;
  await page.locator('#stu-panel [data-sw="sort"][data-key="old"]').click();
  await page.locator('#stu-panel [data-sw="state"][data-key="returned"]').click();
  await expect(cards(page).filter({ hasNot: page.locator('.is-leaving') })).not.toHaveCount(PIECES);
  await page.locator('#stu-panel [data-sw="state"][data-key="all"]').click();
  await allShown(page);
  expect(report('filter and sort', fetched, from)).toHaveLength(0);

  // Another tab and back: the page draws the Work tab again.
  from = fetched.length;
  await page.locator('#stu-tab-overview').click();
  await expect(cards(page)).toHaveCount(0);
  await page.locator('#stu-tab-work').click();
  await allShown(page);
  expect(report('another tab and back', fetched, from)).toHaveLength(0);

  // The whole page drawn again, as the boot does when the server's class list differs from the saved one.
  from = fetched.length;
  await page.evaluate(() => Router.navigate(location.pathname + location.search, true));
  await allShown(page);
  expect(report('page drawn again', fetched, from)).toHaveLength(0);

  // Another student (their own 34), then back to the first: nothing new for the first.
  from = fetched.length;
  await page.evaluate(url => Router.navigate(url), workUrl(BOB));
  await allShown(page);
  const other = report('another student', fetched, from);
  expect(other).toHaveLength(PIECES);
  expect(other.every(f => f.path.indexOf('/' + BOB + '/') > 0)).toBe(true);
  from = fetched.length;
  await page.evaluate(url => Router.navigate(url), workUrl(ALICE));
  await allShown(page);
  expect(report('return visit', fetched, from)).toHaveLength(0);

  console.log('[work-thumbs] whole walk: ' + fetched.length + ' requests, ' + repeats(fetched) + ' repeats');
  expect(repeats(fetched)).toBe(0);

  // In memory: this student's 34 on screen, the other's 34 kept. Leaving the page (as signing out does) lets
  // go of every one no screen shows.
  const kept = await page.evaluate(() => WorkThumbs.kept());
  expect(kept.pictures).toBe(PIECES * 2);
  expect(kept.idle).toBe(PIECES);
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  expect((await page.evaluate(() => WorkThumbs.kept())).pictures).toBe(0);
  expect(errors).toEqual([]);
});

test('a redraw while the pictures are on their way asks for none of them again', async ({ page }) => {
  // Slow answers, as storage on a school network: the page is drawn again twice before the first one is in.
  const fetched = await server(page, 700);
  await openWork(page, ALICE);
  await expect.poll(() => fetched.length, { timeout: 15000 }).toBe(PIECES);
  await page.evaluate(() => Router.navigate(location.pathname + location.search, true));
  await expect(cards(page)).toHaveCount(PIECES);
  await page.locator('#stu-tab-overview').click();
  await page.locator('#stu-tab-work').click();
  await allShown(page);
  report('redraws while loading', fetched, 0);
  expect(fetched).toHaveLength(PIECES);
  expect(repeats(fetched)).toBe(0);
});

test('Demo Mode: the Work tab shows its sample pictures, and again after another tab', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => {
    var cid = typeof getActiveCourse === 'function' && getActiveCourse();
    return !!cid && !!getStudentSubmission(cid, 'st2', 'sci8a1');
  });
  const cid = await page.evaluate(() => getActiveCourse());
  await page.goto('/student?id=st2&course=' + cid + '&tab=work');
  const pics = page.locator('#stu-panel .sw-card img.ww-img');
  await expect(pics).not.toHaveCount(0);
  // Shipped sample files: nothing is fetched into memory, so the keep holds no bytes.
  const loaded = () =>
    pics.evaluateAll(list =>
      list.every(img => img.complete && img.naturalWidth > 0 && /assets\/sample-work\//.test(img.src)),
    );
  await expect.poll(loaded).toBe(true);
  expect((await page.evaluate(() => WorkThumbs.kept())).bytes).toBe(0);
  await page.locator('#stu-tab-overview').click();
  await page.locator('#stu-tab-work').click();
  await expect(pics).not.toHaveCount(0);
  await expect.poll(loaded).toBe(true);
  expect(errors).toEqual([]);
});

/**
 * What the grader's work pane asks the photo store for, and what shows while
 * it waits (signed-in class, stand-in server; teacher/grader-pages.js).
 *
 * Colin, Dec 10 2026: a piece opened from a student's Work tab sat as a grey
 * sheet. The grader asked for the whole page and showed nothing until it came,
 * on every open and on every step to another student, while the page's
 * thumbnail was already in memory.
 *
 * Now the thumbnail is on the sheet as it opens, the whole page takes its
 * place, the next student's page is fetched while the teacher marks this one,
 * and nothing is asked for twice while the dialog is open.
 */
import { test, expect } from '@playwright/test';
import { id, CID, ALICE, BOB, workSeed, server } from './work-stand-in.js';

test.use({ viewport: { width: 1366, height: 900 } });

const PIECES = 3;
const SEED = workSeed(PIECES);
const PIECE = id(1000);
const THUMB_WIDE = 150; // the stand-in server's thumbnail
const PAGE_WIDE = 900; // and its whole page

const isThumb = f => /-thumb\.jpg$/.test(f.path);
const pages = list => list.filter(f => !isThumb(f));
const sheet = page => page.locator('#grader-overlay .grader-work-surface').first();
// How wide the picture on the sheet is: 0 with none in, 150 for the thumbnail, 900 for the whole page.
const wide = page =>
  page.evaluate(() => {
    const img = document.querySelector('#grader-overlay .grader-work-img');
    return img && img.complete ? img.naturalWidth : 0;
  });
const showing = page => page.evaluate(() => document.querySelector('#grader-overlay .grader-work-scroll').dataset.sid);

async function openWorkTab(page) {
  await page.goto('/student?id=' + ALICE + '&course=' + CID + '&tab=work');
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            Array.from(document.querySelectorAll('#stu-panel .sw-card img.ww-img')).filter(
              img => img.complete && img.naturalWidth > 0,
            ).length,
        ),
      { timeout: 15000 },
    )
    .toBe(PIECES);
}

test('a piece opened from the Work tab shows its thumbnail at once, then the whole page', async ({ page }) => {
  // The whole pages are held back until the test lets them through; thumbnails come at once.
  let letThrough;
  const held = new Promise(r => (letThrough = r));
  const fetched = await server(page, SEED, file => (/-thumb\.jpg$/.test(file) ? 0 : held));
  await openWorkTab(page);
  const from = fetched.length;
  await page
    .locator('#stu-panel .sw-card [data-aid="' + PIECE + '"]')
    .first()
    .click();
  // The page is still on its way, and the sheet is not grey: the thumbnail from the Work tab stands in.
  await expect(sheet(page)).toHaveClass(/is-loaded/);
  expect(await wide(page)).toBe(THUMB_WIDE);
  // One request, for the page: the thumbnail was in memory.
  await expect.poll(() => fetched.length - from).toBe(1);
  expect(fetched.slice(from).filter(isThumb)).toHaveLength(0);
  letThrough();
  await expect.poll(() => wide(page), { timeout: 15000 }).toBe(PAGE_WIDE);
  expect(fetched.length - from).toBe(1);
});

test('the next student’s page is fetched ahead; a step on and a step back ask for nothing', async ({ page }) => {
  const fetched = await server(page, SEED, 60);
  await openWorkTab(page);
  const from = fetched.length;
  await page.evaluate(
    ([cid, aid, sid, ids]) => window.PageAssignments.openGrader(cid, aid, sid, { studentIds: ids }),
    [CID, PIECE, ALICE, [ALICE, BOB]],
  );
  await expect.poll(() => wide(page), { timeout: 15000 }).toBe(PAGE_WIDE);
  // Alice's page, then Bob's while Alice's is on screen.
  await expect.poll(() => pages(fetched.slice(from)).length, { timeout: 15000 }).toBe(2);
  const bob = pages(fetched.slice(from))[1].path;
  expect(bob).toContain(BOB);
  // Bob's page is in before the step (the stand-in server answers in 60 ms).
  await page.waitForTimeout(600);
  await page.locator('#grader-overlay [data-grader="next"]').click();
  await expect.poll(() => showing(page)).toBe(BOB);
  await expect.poll(() => wide(page), { timeout: 15000 }).toBe(PAGE_WIDE);
  await expect(sheet(page)).toHaveClass(/is-loaded/);
  await page.locator('#grader-overlay [data-grader="prev"]').click();
  await expect.poll(() => showing(page)).toBe(ALICE);
  await expect.poll(() => wide(page), { timeout: 15000 }).toBe(PAGE_WIDE);
  await expect(sheet(page)).toHaveClass(/is-loaded/);
  // Two pages for two students, each fetched once.
  await page.waitForTimeout(600);
  const all = pages(fetched.slice(from));
  console.log('[grader-pages] open, next, back: ' + all.length + ' page requests');
  expect(all).toHaveLength(2);
  expect(new Set(all.map(f => f.path)).size).toBe(2);

  // Closed, the whole pages are let go: what stays in memory is thumbnails (9 KB each here; a page is 82 KB).
  await page.evaluate(() => window.PageAssignments.closeGrader());
  const kept = await page.evaluate(() => window.WorkThumbs.kept());
  console.log('[grader-pages] kept after closing: ' + JSON.stringify(kept));
  expect(kept.pictures).toBe(PIECES + 1);
  expect(kept.bytes).toBeLessThan(60000);
});

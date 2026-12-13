/**
 * The Work Wall and the Work tab (S14-F1 to F2). Demo Mode, Science 8, on
 * the sample work of Cell Microscope Lab (shared/seed-data.js), at 1366 x
 * 900. The sample has Send Work off, so each test turns it on; it grades
 * every piece, so a test clears two students' grades to leave work waiting.
 *
 * The plan's done line: the wall for a class loads thumbnails only, until a
 * page is opened. The browser's own requests are counted here.
 */
import { test, expect } from '@playwright/test';
import { demoStudentPageOff } from './demo-student-page-off.js';
import { appBooted } from './app-booted.js';

test.beforeEach(({ page }) => demoStudentPageOff(page));

// The service worker precaches the sample photos: blocked, so every photo the page asks for reaches page.route and the request counts.
test.use({ viewport: { width: 1366, height: 900 }, serviceWorkers: 'block' });

const LAB = 'sci8a1';
const SHOTS = process.env.FV_SHOTS || '';
const shot = (page, name) => (SHOTS ? page.screenshot({ path: SHOTS + '/' + name + '.png' }) : null);

async function openDemo(page, { on = true, clear = [] } = {}) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => {
    var cid = typeof getActiveCourse === 'function' && getActiveCourse();
    return !!cid && getAssessments(cid).some(a => a.id === 'sci8a1');
  });
  return page.evaluate(
    ({ on, clear, LAB }) => {
      const cid = getActiveCourse();
      const a = getAssessments(cid).find(x => x.id === LAB);
      clear.forEach(sid => {
        const keys = [...new Set((getScores(cid)[sid] || []).filter(e => e.assessmentId === LAB).map(e => e.tagId))];
        Grader.setOverallComment(cid, sid, LAB, '');
        getRubricCheckIds(cid, sid, LAB).forEach(id => Grader.setTick(cid, sid, LAB, id, false));
        if (keys.length) Grader.clearScore(cid, getScores(cid), sid, a, keys);
      });
      if (on) {
        setStudentPageSwitch(cid, true, 'on_return');
        const work = getCourseSubmissions(cid);
        work.course.send_work = true;
        saveDemoStudentWork(cid, work);
      }
      const c = GraderWork.workCounts(cid, LAB);
      return { cid, toGrade: c.ids.tograde, notIn: c.ids.notin, all: c.all };
    },
    { on, clear, LAB },
  );
}

function sampleWork(page) {
  const seen = [];
  page.on('request', r => {
    const m = /\/assets\/sample-work\/([^?]+)/.exec(r.url());
    if (m) seen.push(m[1]);
  });
  return seen;
}

test('with Send Work off there is no wall and no Work tab', async ({ page }) => {
  const at = await openDemo(page, { on: false });
  await page.goto('/assignments');
  await page.waitForSelector('#dock-mount nav');
  expect(await page.evaluate(({ cid, LAB }) => WorkWall.open(cid, LAB), { cid: at.cid, LAB })).toBe(false);
  await expect(page.locator('#work-wall-overlay')).toHaveCount(0);
  await page.goto('/student?id=st2&course=' + at.cid + '&tab=work');
  await expect(page.locator('.stu-tabs')).toBeVisible();
  await expect(page.locator('#stu-tab-work')).toHaveCount(0);
});

test('the student page on and Send Work off: work that is in still shows', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const at = await openDemo(page, { on: false });
  await page.evaluate(cid => setStudentPageSwitch(cid, true, 'on_return'), at.cid);
  // Nobody is To Grade or Not In: the piece takes nothing while Send Work is off.
  expect(await page.evaluate(({ cid, LAB }) => GraderWork.workCounts(cid, LAB).notin, { cid: at.cid, LAB })).toBe(0);
  await page.goto('/assignments?open=' + LAB);
  await page.waitForSelector('#dock-mount nav');
  // See the Work (an icon) on a student's row opens the grader on their pages.
  const see = page.locator('#ac-' + LAB + ' .rsg-see-work[data-sid="st2"]');
  await expect(see).toHaveAccessibleName('See the Work');
  await expect(see).toHaveAttribute('title', 'See the Work');
  // Pointing at it shows the pages in a card; moving away takes the card off.
  await see.hover();
  const glance = page.locator('.ww-glance .ww-glance-img');
  await expect(glance).toHaveCount(2);
  await expect.poll(() => glance.first().evaluate(el => el.complete && el.naturalWidth)).toBeGreaterThan(0);
  const box = await page.locator('.ww-glance').boundingBox();
  const view = page.viewportSize();
  expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= view.width && box.y + box.height <= view.height).toBe(true);
  await page.mouse.move(5, 5);
  await expect(page.locator('.ww-glance')).toHaveCount(0);
  await see.click();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await expect(dialog).toHaveClass(/has-work/);
  await expect(dialog.locator('.grader-work-img').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  // The wall opens for the piece.
  expect(await page.evaluate(({ cid, LAB }) => WorkWall.open(cid, LAB), { cid: at.cid, LAB })).toBe(true);
  await expect(page.locator('#work-wall-overlay .ww-title')).toHaveText('Work Wall');
  await page.evaluate(() => WorkWall.close());
  // The student page: the Work tab, and the pages beside the feedback in All Your Work, no click needed.
  await page.goto('/student?id=st2&course=' + at.cid + '&tab=overview');
  await expect(page.locator('#stu-tab-work')).toHaveCount(1);
  const piece = page.locator('.stu-ov-item', { hasText: 'Cell Microscope Lab' }).first();
  await piece.scrollIntoViewIfNeeded();
  const pages = piece.locator('.stu-ov-work .ovw-img');
  await expect(pages).toHaveCount(2);
  await expect.poll(() => pages.first().evaluate(el => el.complete && el.naturalWidth)).toBeGreaterThan(0);
  // A page opens the grader on the piece, with no page view first.
  await piece.locator('.stu-ov-work .ovw-page').nth(1).click();
  await expect(page.locator('#grader-overlay .grader-dialog')).toHaveClass(/has-work/);
  await expect(page.locator('#work-viewer-overlay')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('#grader-overlay')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the + on a row with nothing in: attach a link, and it becomes See the Work', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const at = await openDemo(page);
  expect(
    await page.evaluate(({ cid, LAB }) => getStudentSubmission(cid, 'st11', LAB), { cid: at.cid, LAB }),
  ).toBeNull();
  await page.goto('/assignments?open=' + LAB);
  await page.waitForSelector('#dock-mount nav');
  const card = page.locator('#ac-' + LAB);
  const plus = card.getByRole('button', { name: 'Attach Work for Ines' });
  await expect(plus).toHaveAttribute('title', 'Attach Work for Ines');
  await plus.click();
  await expect(card.getByRole('menuitem', { name: 'Image or PDF…' })).toBeVisible();
  await card.getByRole('menuitem', { name: 'Link…' }).click();
  const form = card.getByRole('dialog', { name: 'Attach a Link for Ines' });
  await form.getByRole('textbox', { name: 'Web Address' }).fill('not a web address');
  await form.getByRole('button', { name: 'Add Link' }).click();
  await expect(form.getByRole('status')).toContainText('isn’t a web address');
  await form.getByRole('textbox', { name: 'Web Address' }).fill('docs.google.com/document/d/abc');
  await form.getByRole('textbox', { name: 'Name (optional)' }).fill('Lab Write-Up');
  await page.keyboard.press('Enter');
  const see = card.getByRole('button', { name: 'See the Work' }).and(card.locator('[data-sid="st11"]'));
  await expect(see).toBeFocused();
  await see.click();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await expect(dialog.locator('.grader-work-what')).toHaveAttribute('title', /1 link/);
  await expect(dialog.getByRole('link', { name: /Lab Write-Up/ })).toHaveAttribute(
    'href',
    'https://docs.google.com/document/d/abc',
  );
  expect(errors).toEqual([]);
});

test('every kind of work has the +: a points quiz and Complete/Incomplete, not only rubrics', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const at = await openDemo(page);
  // Cell Structure Quiz (points) and Lab Safety Contract (Complete/Incomplete) take work.
  await page.evaluate(cid => {
    ['sci8q1', 'sci8q4'].forEach(id =>
      saveAssessmentStudentWork(cid, id, { students_send: 'photos_files', after_due: 'keep', group_work: 'each' }),
    );
  }, at.cid);
  await page.goto('/assignments?open=sci8q4');
  await page.waitForSelector('#dock-mount nav');
  const contract = page.locator('#ac-sci8q4');
  await contract.getByRole('button', { name: 'Attach Work for Ines' }).click();
  await contract.getByRole('menuitem', { name: 'Link…' }).click();
  // Typing in the form is not a C or I answer for the row.
  const before = await page.evaluate(cid => getCompletionMark(cid, 'st11', 'sci8q4'), at.cid);
  await contract.getByRole('textbox', { name: 'Web Address' }).fill('ic');
  expect(await page.evaluate(cid => getCompletionMark(cid, 'st11', 'sci8q4'), at.cid)).toBe(before);
  await contract.getByRole('button', { name: 'Cancel' }).click();

  await page.goto('/assignments?open=sci8q1');
  await page.waitForSelector('#dock-mount nav');
  const quiz = page.locator('#ac-sci8q1');
  await quiz.getByRole('button', { name: 'Attach Work for Ines' }).click();
  await expect(quiz.getByRole('menuitem', { name: 'Image or PDF…' })).toBeVisible();
  await quiz.getByRole('menuitem', { name: 'Link…' }).click();
  const form = quiz.getByRole('dialog', { name: 'Attach a Link for Ines' });
  // The form opens over the card, not off its left edge.
  const box = await form.boundingBox();
  const card = await quiz.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(card.x);
  await form.getByRole('textbox', { name: 'Web Address' }).fill('docs.google.com/document/d/quiz');
  await page.keyboard.press('Enter');
  const see = quiz.getByRole('button', { name: 'See the Work' }).and(quiz.locator('[data-sid="st11"]'));
  await expect(see).toBeFocused();
  await see.click();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await expect(dialog.locator('.grader-work-what')).toHaveAttribute('title', /1 link/);
  await expect(dialog.getByRole('link', { name: /docs\.google\.com/ })).toHaveAttribute(
    'href',
    'https://docs.google.com/document/d/quiz',
  );
  expect(errors).toEqual([]);
});

test('the wall: thumbnails only, sorting, the level filters, a card, the grader', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const at = await openDemo(page, { clear: ['st2', 'st3'] });
  expect(at.toGrade.length).toBe(2);
  await page.goto('/assignments');
  await page.waitForSelector('#dock-mount nav');
  const seen = sampleWork(page);
  await page.evaluate(({ cid, LAB }) => WorkWall.open(cid, LAB), { cid: at.cid, LAB });
  const wall = page.locator('#work-wall-overlay');
  await expect(wall.locator('.ww-title')).toHaveText('Work Wall');
  await expect(wall.locator('.ww-card')).toHaveCount(at.all);
  await expect(wall.locator('.ww-pill[data-filter="tograde"]')).toHaveText('To Grade 2');
  await expect(wall.locator('.ww-seg-btn[data-sort="tograde"]')).toHaveAttribute('aria-pressed', 'true');
  // The two waiting come first.
  const first = await wall.locator('.ww-card').evaluateAll(cs => cs.slice(0, 2).map(c => c.dataset.sid));
  expect(first.sort()).toEqual(at.toGrade.slice().sort());
  // Every picture drawn, and every one a thumbnail.
  const pics = wall.locator('.ww-card img');
  const n = await pics.count();
  expect(n).toBeGreaterThan(5);
  await expect.poll(() => pics.evaluateAll(ims => ims.filter(i => i.complete && i.naturalWidth > 0).length)).toBe(n);
  expect(seen.length).toBe(n);
  expect(seen.every(f => /-thumb\.jpg$/.test(f))).toBe(true);
  await shot(page, 'S14-F1-work-wall-1366');

  // Level: headings by level. A level pill shows only its students.
  await wall.locator('.ww-seg-btn[data-sort="level"]').click();
  await expect(wall.locator('.ww-group-head').first()).toBeVisible();
  const prof = wall.locator('.ww-pill[data-filter="3"]');
  const count = Number((await prof.textContent()).replace(/\D/g, ''));
  await prof.click();
  await expect(prof).toHaveAttribute('aria-pressed', 'true');
  await expect(wall.locator('.ww-card')).toHaveCount(count);
  await expect(wall.locator('.ww-group-head')).toHaveText(new RegExp('^Proficient' + count + ' students?$'));
  await shot(page, 'S14-F1-work-wall-proficient-1366');
  await prof.click();
  await expect(wall.locator('.ww-card')).toHaveCount(at.all);
  // Sorting and filtering asked for nothing new.
  expect(seen.length).toBe(n);

  // A card opens the grader on that student, with no page view first.
  await wall.locator('.ww-pill[data-filter="tograde"]').click();
  const firstSid = await wall.locator('.ww-card').first().getAttribute('data-sid');
  await wall.locator('.ww-card').first().click();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await expect(dialog).toHaveClass(/has-work/);
  await expect(page.locator('#work-viewer-overlay')).toHaveCount(0);
  expect(firstSid).toBeTruthy();
  await page.locator('#grader-overlay [data-grader="close"]').first().click();
  await expect(page.locator('#grader-overlay')).toHaveCount(0);

  // Grade in This Order: the grader on the two waiting, then back to the wall.
  await wall.locator('.ww-grade').click();
  await expect(dialog).toBeVisible();
  await page.locator('#grader-overlay [data-grader="close"]').first().click();
  await expect(page.locator('#grader-overlay')).toHaveCount(0);
  await expect(wall.locator('.ww-title')).toBeVisible();
  await wall.locator('.ww-back').click();
  await expect(wall).toHaveCount(0);
  // The Assignments page still answers.
  await expect(page.locator('#main')).toBeVisible();
  expect(errors).toEqual([]);
});

// The review of #1396: the page under the wall was never drawn again, so a
// level picked in the dialog was missing from the card's grid.
test('a level picked through Grade in This Order is on the page once the wall closes', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await openDemo(page, { clear: ['st2', 'st3'] });
  await page.goto('/assignments');
  await page.waitForSelector('#dock-mount nav');
  const card = page.locator('#ac-' + LAB);
  if (!(await card.evaluate(el => el.classList.contains('open')))) await card.locator('.assess-title').click();
  await expect(card).toHaveClass(/open/);
  // A second card is open too: both are open afterwards.
  const otherId = await page.locator('.assess-card:not(.open)').first().getAttribute('id');
  const other = page.locator('#' + otherId);
  await other.locator('.assess-title').click();
  await expect(other).toHaveClass(/open/);

  await card.locator('.assess-more-btn').click();
  await card.locator('.assess-work-wall-btn').click();
  const wall = page.locator('#work-wall-overlay');
  await wall.locator('.ww-grade').click();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await expect(dialog).toBeVisible();
  const sid = await dialog.locator('[data-action="toggleStudentStatus"]').first().getAttribute('data-sid');
  expect(['st2', 'st3']).toContain(sid);
  const tile = dialog.locator('.grdt-crit').first();
  const crit = await tile.getAttribute('data-critid');
  await tile.locator('[data-action="graderLevel"][data-level="3"]').click();
  // Beside the work a level button holds its whole name and its short one (EMG · DEV · PRF · EXT); it is named by the whole one.
  await expect(tile.locator('.grdl-level.is-on')).toHaveAccessibleName('Proficient');
  await expect(tile.locator('.grdl-level.is-on .lvl-full')).toHaveText('Proficient');
  await page.locator('#grader-overlay [data-grader="close"]').first().click();
  await expect(page.locator('#grader-overlay')).toHaveCount(0);
  await wall.locator('.ww-back').click();
  await expect(wall).toHaveCount(0);

  const row = card.locator('.rsg-criterion-row[data-student="' + sid + '"][data-criterion="' + crit + '"]');
  await expect(row.locator('.rsg-level.active')).toHaveAttribute('data-level', '3');
  await expect(card).toHaveClass(/open/);
  await expect(other).toHaveClass(/open/);
  await expect(card.locator('.assess-more-btn')).toBeFocused();
  // The page is what a whole redraw draws.
  const drawn = () =>
    page.evaluate(() => {
      const now = () =>
        document.getElementById('page-toolbar-mount').innerHTML + document.getElementById('main').innerHTML;
      const kept = now();
      PageAssignments.render();
      return kept === now();
    });
  await expect.poll(drawn).toBe(true);
  expect(errors).toEqual([]);
});

test("the Work tab: one student's work, thumbnails only", async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const at = await openDemo(page, { clear: ['st2'] });
  const seen = sampleWork(page);
  await page.goto('/student?id=st2&course=' + at.cid + '&tab=work');
  const tile = page.locator('#stu-tab-work');
  await expect(tile).toHaveAttribute('aria-selected', 'true');
  // A piece to grade is the tab's blue badge, in place of its count.
  await expect(tile.locator('.stu-tab-badge.todo')).toHaveText('1 to Grade');
  const card = page.locator('.sw-card');
  await expect(card).toHaveCount(1);
  await expect(card.locator('.sw-title')).toHaveText('Cell Microscope Lab');
  await expect(card.locator('.ww-chip')).toHaveText('To Grade');
  await expect(page.locator('.sw-count')).toHaveText('1 Piece');
  await expect.poll(() => card.locator('img').evaluate(i => i.complete && i.naturalWidth)).toBeGreaterThan(0);
  // Show filters the cards in place: the page is not drawn again.
  await page.locator('[data-sw="state"][data-key="returned"]').click();
  await expect(card).toHaveCount(0);
  await expect(page.locator('.sw-none')).toBeVisible();
  await expect(tile).toBeVisible();
  await page.locator('[data-sw="state"][data-key="all"]').click();
  await expect(card).toHaveCount(1);
  await expect.poll(() => card.locator('img').evaluate(i => i.complete && i.naturalWidth)).toBeGreaterThan(0);
  expect(seen.length).toBe(1);
  expect(seen[0]).toMatch(/-thumb\.jpg$/);
  await shot(page, 'S14-F2-work-tab-1366');
  await page.locator('[data-sw="full"]').click();
  const viewer = page.locator('#work-viewer-overlay');
  await expect(viewer.locator('.wv-at')).toHaveText('Page 1 of 2');
  await viewer.locator('[data-wv="grade"]').click();
  await expect(page.locator('#grader-overlay .grader-dialog')).toBeVisible();
  await page.locator('#grader-overlay [data-grader="close"]').first().click();
  await expect(page.locator('#stu-tab-work')).toBeVisible();
  expect(errors).toEqual([]);
});

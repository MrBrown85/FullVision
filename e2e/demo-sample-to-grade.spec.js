/**
 * Demo Mode's sample as it is, with work waiting (ruling 115, "Add one
 * piece"): Light Refraction Lab in Science 8 (shared/seed-data.js). With
 * the build switch and Send Work on, and Demo Mode opened again, Maya's and
 * Liv's work is a draft. Every screen's number is read from GraderWork,
 * the one count, so the screens cannot disagree with it or with each
 * other: the dashboard's cell, the gradebook, the Assignments page, the
 * grader's Show bar, the Work Wall, and the phone's Grade tab. Nothing in
 * the sample is changed by the test before it reads.
 */
import { test, expect } from '@playwright/test';
import { jumpTo } from './phone-jump.js';
import { appBooted } from './app-booted.js';

const LIGHT = 'sci8a21'; // Light Refraction Lab
// Recordings and Keep Pages and .doc are on by default since Dec 1 2026, so Demo Mode also holds three recordings
// waiting on two more pieces (Plate Boundaries Explainer: two; The Conscription Crisis: one group's,
// shared/seed-recordings.js) and an older Word file one student handed in as it is (shared/seed-kept-file.js). The
// three are in the class's To Grade; the sample's 19 sent pieces of work are 23.
const WAITING = 3;
const SENT = 19 + WAITING + 1;
// With the quizCard switch on the desktop counts the sample quizzes still waiting too: Plant Growth's 18 and the Growth
// Journal's 5 (e2e/quiz-demo-to-grade.spec.js). The phone counts no quiz.
// The sample quizzes still waiting: Plant Growth 18 and the Growth Journal 5, and with quizTypes on (Dec 8 2026) the
// three Short Answers on Plant Words Check left To Assess; the other type samples arrive returned (U9).
const quizzes = page =>
  page.evaluate(() => (BuildFlags.on('quizCard') ? 18 + 5 + (BuildFlags.on('quizTypes') ? 3 : 0) : 0));
const SHOTS = process.env.FV_SHOTS || '';
const shot = (page, name) => (SHOTS ? page.screenshot({ path: SHOTS + '/' + name + '.png' }) : null);

// The build switch and Send Work on, as Class Settings › Student Page turns them on.
const turnOn = () => {
  const cid = getActiveCourse();
  setStudentPageSwitch(cid, true, 'on_return');
  const work = getCourseSubmissions(cid);
  work.course.send_work = true;
  saveDemoStudentWork(cid, work);
};

// The one count, for the piece and the class.
const counts = LIGHT => {
  const cid = getActiveCourse();
  const c = GraderWork.workCounts(cid, LIGHT);
  return {
    cid,
    piece: { tograde: c.tograde, toreturn: c.toreturn, returned: c.returned, notin: c.notin, groups: c.groups },
    ids: c.ids,
    classToGrade: GraderWork.classWorkCounts(cid).tograde,
  };
};

// A screen opened from the dock, as a teacher opens it.
const dock = (page, name) =>
  page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name, exact: true }).click();

test.describe('desktop, 1366 wide', () => {
  test.use({ viewport: { width: 1366, height: 900 } });

  test('To Grade and To Return on every screen, from the one count', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/login.html?demo=1');
    await page.waitForURL(/\/dashboard/, { timeout: 15000 });
    await appBooted(page);
    await page.waitForFunction(n => getCourseSubmissions('sci8').submissions.length === n, SENT, {
      timeout: 15000,
    });
    await page.evaluate(turnOn);
    // Demo Mode opened again: the class holds grades now, so the drafts are made.
    await page.goto('/dashboard');
    await page.waitForFunction(() => GradeState.draftsWaiting('sci8') === 2, null, { timeout: 15000 });
    const at = await page.evaluate(counts, LIGHT);
    // The sample: Ines, Sofia, Marcus and Aiden's pair to grade; Maya and Liv drafts; the rest not in.
    // The three groups asking count as one unit each (Not In 20 to 16, two group units), Dec 1 2026.
    expect(at.piece).toEqual({ tograde: 4, toreturn: 2, returned: 0, notin: 16, groups: 2 });
    // The group of five asking (Marcus's page is theirs) puts its members' ids with the work to grade.
    expect(at.ids.tograde).toEqual(['st6', 'st7', 'st27', 'st25', 'st11', 'st12', 'st14', 'st16', 'st17']);
    expect(at.ids.toreturn).toEqual(['st19', 'st20']);
    expect(at.classToGrade).toBe(at.piece.tograde + WAITING + (await quizzes(page)));

    const cell = page.locator('.dash-glance-tograde');
    await expect(cell.locator('.dash-glance-value')).toHaveText(String(at.classToGrade));
    await expect(cell.locator('.dash-glance-sub')).toContainText('Not Returned');

    // From here on the teacher moves by the dock, as in class: a full reload of the app for each screen cost
    // about 2 s apiece on a GitHub runner and ran the test past its 30 s (CI run 46685707275, PR 2156).
    await dock(page, 'Gradebook');
    await expect(page.locator('.atb-show [data-show="tograde"]').locator('.atb-badge')).toHaveText(
      String(at.classToGrade),
    );
    const marked = page.locator('.gb-scores-cell[data-aid="' + LIGHT + '"]:has(.gb-to-grade)');
    // One cell a piece of work: the pair's is on Aiden's row only.
    await expect(marked).toHaveCount(at.piece.tograde);
    expect(await marked.evaluateAll(cs => cs.map(c => c.dataset.sid))).toEqual(['st11', 'st12', 'st14', 'st16']);

    await dock(page, 'Assignments');
    await expect(page.locator('.assess-tograde-n')).toHaveText(String(at.classToGrade));

    // The grader on the first student waiting: the work pane and the Show bar.
    await dock(page, 'Gradebook');
    const first = page.locator('.gb-scores-cell[data-sid="' + at.ids.tograde[0] + '"][data-aid="' + LIGHT + '"]');
    await first.scrollIntoViewIfNeeded();
    await first.click();
    const dialog = page.locator('#grader-overlay .grader-dialog');
    await expect(dialog).toHaveClass(/has-work/);
    await expect(dialog.locator('.grader-show [data-show="tograde"]')).toHaveText(
      new RegExp('To Grade\\s*' + at.piece.tograde),
    );
    await expect(dialog.locator('.grader-show [data-show="toreturn"]')).toHaveText(
      new RegExp('To Return\\s*' + at.piece.toreturn),
    );
    await expect(dialog.locator('.grader-show [data-show="notin"]')).toHaveText(
      new RegExp('Not In\\s*' + at.piece.notin),
    );
    await expect(dialog.locator('img').first()).toHaveAttribute('src', /sample-work\/light-lab-marcus-1\.jpg$/);
    await page.waitForTimeout(400);
    await shot(page, 'Demo-sample-grader-to-grade-1366');
    // Show is a menu on the top bar: its button names the choice.
    await dialog.locator('.grader-show-btn').click();
    await dialog.locator('.grader-show [data-show="toreturn"]').click();
    await expect(dialog.locator('.grader-show [data-show="toreturn"]')).toHaveAttribute('aria-checked', 'true');
    await expect(dialog.locator('.grader-show-btn')).toHaveText(new RegExp('To Return\\s*' + at.piece.toreturn));
    await shot(page, 'Demo-sample-grader-to-return-1366');
    await dialog.locator('[data-grader="close"]').click();

    await dock(page, 'Assignments');
    await expect(page.locator('.assess-tograde-n')).toBeVisible();
    await page.evaluate(aid => WorkWall.open(getActiveCourse(), aid), LIGHT);
    const wall = page.locator('#work-wall-overlay');
    // The pair counts once here too (PR 1097): To Grade is a card a piece
    // of work, the pair's on Aiden's, as the gradebook marks them.
    const pill = wall.locator('.ww-pill[data-filter="tograde"]');
    await expect(pill).toHaveText('To Grade ' + at.piece.tograde);
    await expect(wall.locator('.ww-pill[data-filter="notin"]')).toHaveText('Not In ' + at.piece.notin);
    await pill.click();
    const cards = wall.locator('.ww-card');
    await expect(cards).toHaveCount(at.piece.tograde);
    expect((await cards.evaluateAll(cs => cs.map(c => c.dataset.sid))).sort()).toEqual([
      'st11',
      'st12',
      'st14',
      'st16',
    ]);
    await shot(page, 'Demo-sample-work-wall-1366');
    expect(errors).toEqual([]);
  });
});

test.describe('phone, 375 wide', () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

  test('the Grade tab opens on To Grade, from the one count', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/login.html');
    await page.locator('#demo-mode-btn').click();
    await page.waitForURL(/teacher-mobile\//);
    await page.waitForFunction(n => getCourseSubmissions('sci8').submissions.length === n, SENT, {
      timeout: 15000,
    });
    await page.evaluate(turnOn);
    await page.reload();
    await page.waitForFunction(() => GradeState.draftsWaiting('sci8') === 2, null, { timeout: 15000 });
    const at = await page.evaluate(counts, LIGHT);
    // The phone has not read the groups asking yet, so its first count is the sample's own.
    expect(at.piece).toEqual({ tograde: 4, toreturn: 2, returned: 0, notin: 20, groups: 1 });
    expect(await page.evaluate(() => MGradePhotos.classToGrade('sci8'))).toBe(at.classToGrade);

    await expect(page.locator('.m-card-stack-item').first()).toBeVisible();
    await page.locator('.m-tab-item[data-tab="grade"]').click();
    await expect(page.locator('#m-screen-grade-picker')).toBeVisible();
    const seg = page.locator('.m-seg-btn[data-val="tograde"]');
    await expect(seg).toHaveClass(/m-seg-active/);
    await expect(seg.locator('.m-seg-count')).toHaveText(String(at.classToGrade));
    const row = page.locator('.m-tg-row[data-aid="' + LIGHT + '"]');
    await expect(row.locator('.m-tg-pill')).toHaveText(at.piece.tograde + ' to Grade');
    await expect(row.locator('.m-tg-notin')).toHaveText('16 Not In'); // once the phone has read the groups asking (20 before)
    await expect(page.locator('#m-grade-caught')).toBeHidden();
    await shot(page, 'Demo-sample-phone-to-grade-375');

    // The speed grader on the work waiting.
    await row.locator('[data-action="m-grade-row-menu"]').click();
    await page.locator('#m-sheet-container .m-tg-menu [data-only="tograde"]').click();
    await expect(page.locator('#m-screen-grade-swiper')).toBeVisible();
    // The bar names the card on screen; the progress line has a segment for each piece waiting.
    await expect(page.locator('#m-nav-bar-grade-swiper .m-nav-title-text')).not.toHaveText('');
    await expect(page.locator('#m-grade-progress .m-prog-seg')).toHaveCount(at.piece.tograde);
    // The pair comes first; the next is Ines, with her page.
    await jumpTo(page, 1);
    const card = page.locator('.m-swiper-card[data-sid="st11"]');
    await expect(card.locator('.m-work-page img').first()).toHaveAttribute(
      'src',
      /sample-work\/light-lab-ines-1\.jpg$/,
    );
    await page.waitForTimeout(400);
    await shot(page, 'Demo-sample-phone-speed-grader-375');
  });
});

/* The front page's Try Demo Mode turns the student page and Send Work on as
   it opens. Its first load has Maya's and Liv's drafts already, so the top
   bar, the Inbox and Assignments say 4 to grade and 2 to return from the
   first look (D9; before, the first load said 6 and 0 until the page was
   loaded again). */
test('the front page Demo Mode: the top bar, the Inbox and Assignments agree on the first load', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/login.html?demo=1&student=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.locator('#dash-inbox').waitFor();
  const all = 4 + WAITING + (await quizzes(page));
  const cell = page.locator('.dash-glance-tograde');
  await expect(cell.locator('.dash-glance-value')).toHaveText(String(all));
  await expect(cell.locator('.dash-glance-sub')).toContainText('2 Not Returned');
  const rows = await page.evaluate(() => DashInbox.model().stacks.reduce((n, r) => n + r.tograde, 0));
  expect(rows).toBe(all);
  await expect(
    page.locator(
      '#dash-inbox .dash-inbox-stack[data-dash-inbox="stack-open"][data-aid="' + LIGHT + '"] .dash-inbox-stack-count',
    ),
  ).toHaveText('4');
  await page
    .locator('a, button', { hasText: /^Assignments$/ })
    .first()
    .click();
  await page.waitForURL(/\/assignments/);
  await expect(page.locator('.assess-tograde-n')).toHaveText(String(all));
});

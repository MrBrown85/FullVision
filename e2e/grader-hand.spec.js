/**
 * The Hand in the grader (Colin, Nov 30 2026: "can i have the little hand icon for me to move the
 * 'artboard' of student work around? ... if the rubric covers it, but i want to keep that setting
 * on with the ipad"). teacher/grader-pan.js.
 *
 * - With Mark Up away a mouse drags the work, one to one, and it stays where it is let go.
 * - Mark Up's tools start with the Hand; chosen (or H), a drag moves the work and leaves no mark;
 *   holding Space does the same with the Pen chosen, and letting go gives the Pen back.
 * - Over, past Fit Width, the page can be pulled out from under the rubric.
 * - On an iPad with Over on, a finger with the Hand moves the work and draws nothing.
 * Demo Mode, Science 8's Cell Microscope Lab, which has sample work.
 */
import { test, expect } from '@playwright/test';

const LAB = 'sci8a1';
const IPAD_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';

async function demo(page) {
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.waitForFunction(() => getAssessments(getActiveCourse()).some(a => a.id === 'sci8a1'));
  return page.evaluate(() => {
    const cid = getActiveCourse();
    setStudentPageSwitch(cid, true, 'on_return');
    const work = getCourseSubmissions(cid);
    work.course.send_work = true;
    saveDemoStudentWork(cid, work);
    return { cid, sid: sortStudents(getStudents(cid), 'lastName')[0].id };
  });
}

async function openGrader(page, sid) {
  await page.evaluate(r => window.Router.navigate(r), '/gradebook');
  await page.waitForSelector('#dock-mount nav', { timeout: 10000 });
  const cell = page.locator('.gb-scores-cell[data-sid="' + sid + '"][data-aid="' + LAB + '"]');
  await cell.scrollIntoViewIfNeeded();
  await cell.click();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await expect(dialog).toHaveClass(/has-work/);
  await dialog.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished)));
  return dialog;
}

const scrollOf = dialog => dialog.locator('.grader-work-scroll');
const at = dialog => scrollOf(dialog).evaluate(s => ({ x: s.scrollLeft, y: s.scrollTop }));
const marks = dialog => dialog.locator('.markup-layer [data-mark]').count();

// Zoomed in until the page is bigger than the pane both ways, and settled.
async function zoomIn(dialog) {
  for (let i = 0; i < 3; i++) await dialog.locator('[data-grader="work-zoom"][data-step="1"]').click();
  await expect
    .poll(() => scrollOf(dialog).evaluate(s => s.scrollWidth > s.clientWidth + 100 && s.scrollHeight > s.clientHeight))
    .toBe(true);
  await dialog.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished)));
  // The zoom holds the point under the pane's middle for a moment after it lands (GraderView).
  await dialog.page().waitForTimeout(400);
  await scrollOf(dialog).evaluate(s => {
    s.scrollLeft = (s.scrollWidth - s.clientWidth) / 2;
    s.scrollTop = 200;
  });
}

async function pageMid(dialog) {
  const b = await dialog.locator('.grader-work-surface').first().boundingBox();
  const s = await scrollOf(dialog).boundingBox();
  // The middle of what can be seen of the first page, clear of the floating bars.
  const x = (Math.max(b.x, s.x) + Math.min(b.x + b.width, s.x + s.width * 0.55)) / 2;
  const y = Math.max(b.y, s.y + 140) + 60;
  return { x, y };
}

async function mouseDrag(page, from, dx, dy) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 3 });
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 3 });
  await page.mouse.up();
}

for (const rate of [1, 4]) {
  test(`with Mark Up away a mouse drags the work one to one, and it stays (CPU ${rate}x)`, async ({
    page,
    browserName,
  }) => {
    await page.setViewportSize({ width: 1440, height: 860 });
    const ids = await demo(page);
    const dialog = await openGrader(page, ids.sid);
    await zoomIn(dialog);
    // The slowed CPU is Chromium's (CDP); WebKit runs the drag at its own speed.
    const cdp = browserName === 'chromium' ? await page.context().newCDPSession(page) : null;
    if (!cdp && rate > 1) return;
    if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    const before = await at(dialog);
    const p = await pageMid(dialog);
    await mouseDrag(page, p, -120, -90);
    const after = await at(dialog);
    expect(Math.abs(after.x - before.x - 120)).toBeLessThan(2);
    expect(Math.abs(after.y - before.y - 90)).toBeLessThan(2);
    // Nothing glides on after it is let go.
    await page.waitForTimeout(300);
    expect(await at(dialog)).toEqual(after);
    expect(await marks(dialog)).toBe(0);
    if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  });
}

test('Mark Up: the Hand comes first; H, the Hand or a held Space move the work and leave no mark', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 657 });
  const ids = await demo(page);
  const dialog = await openGrader(page, ids.sid);
  await zoomIn(dialog);
  await dialog.locator('[data-grader="work-markup"]').click();
  const tools = dialog.locator('.grader-markup-tray [data-mk-tool]');
  await expect(tools.first()).toHaveAttribute('data-mk-tool', 'hand');
  await expect(tools.first()).toHaveAccessibleName('Hand');
  await expect(tools.first()).toHaveAttribute('title', /H, or hold Space/);
  // The Pen is chosen as the tools come down; a drag draws.
  await expect(dialog.locator('[data-mk-tool="pen"]')).toHaveAttribute('aria-pressed', 'true');
  let p = await pageMid(dialog);
  let before = await at(dialog);
  await mouseDrag(page, p, 60, 30);
  await expect.poll(() => marks(dialog)).toBeGreaterThan(0);
  expect(await at(dialog)).toEqual(before);
  const drawn = await marks(dialog);

  // Space held: the same drag moves the work and draws nothing; let go, the Pen is back.
  await scrollOf(dialog).focus();
  await page.keyboard.down('Space');
  await expect(scrollOf(dialog)).toHaveClass(/is-hand/);
  before = await at(dialog);
  p = await pageMid(dialog);
  await mouseDrag(page, p, -100, -40);
  await page.keyboard.up('Space');
  await expect(scrollOf(dialog)).not.toHaveClass(/is-hand/);
  let after = await at(dialog);
  expect(Math.abs(after.x - before.x - 100)).toBeLessThan(2);
  expect(Math.abs(after.y - before.y - 40)).toBeLessThan(2);
  expect(await marks(dialog)).toBe(drawn);
  await expect(dialog.locator('[data-mk-tool="pen"]')).toHaveAttribute('aria-pressed', 'true');

  // H chooses the Hand: a drag moves the work, and no mark is made.
  await page.keyboard.press('h');
  await expect(dialog.locator('[data-mk-tool="hand"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(scrollOf(dialog)).toHaveAttribute('data-tool', 'hand');
  before = await at(dialog);
  p = await pageMid(dialog);
  await mouseDrag(page, p, 80, 70);
  after = await at(dialog);
  expect(Math.abs(before.x - after.x - 80)).toBeLessThan(2);
  expect(Math.abs(before.y - after.y - 70)).toBeLessThan(2);
  expect(await marks(dialog)).toBe(drawn);
  // A click with the Hand is not a mark either.
  p = await pageMid(dialog);
  await page.mouse.click(p.x, p.y);
  expect(await marks(dialog)).toBe(drawn);
});

test('Over, past Fit Width, the page can be pulled out from under the rubric', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 657 });
  const ids = await demo(page);
  await page.evaluate(() => localStorage.setItem('fv-grader-rubric-place', 'over'));
  const dialog = await openGrader(page, ids.sid);
  await expect(dialog).toHaveClass(/is-over/);
  await dialog.locator('[data-grader="work-fit"][data-fit="width"]').click();
  await dialog.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished)));
  await page.waitForTimeout(400); // the fit's hold on the pane's middle lets go
  const scroll = scrollOf(dialog);
  // As far right as it goes: the page's right edge reaches the rubric's left edge.
  await scroll.evaluate(s => (s.scrollLeft = s.scrollWidth));
  const m = await dialog.evaluate(d => ({
    page: d.querySelector('.grader-work-sheet').getBoundingClientRect().right,
    rubric: d.querySelector('.grader-panel-col').getBoundingClientRect().left,
  }));
  expect(m.page).toBeLessThanOrEqual(m.rubric + 1);
  expect(m.rubric - m.page).toBeLessThan(40);
  // Beside, Fit Width has no room to move sideways: the page fills the work, as before.
  await dialog.locator('.grader-more-btn').click();
  await dialog.locator('.grader-more-menu [data-place-toggle]').click();
  await expect(dialog).not.toHaveClass(/is-over/);
  await dialog.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished)));
  expect(await scroll.evaluate(s => s.scrollWidth - s.clientWidth)).toBeLessThanOrEqual(1);
});

test('an iPad with Over on: a finger with the Hand moves the work and draws nothing', async ({
  browser,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'touches are sent through Chromium (CDP)');
  const context = await browser.newContext({
    viewport: { width: 1180, height: 820 },
    hasTouch: true,
    userAgent: IPAD_UA,
  });
  await context.addInitScript(() => Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }));
  const page = await context.newPage();
  const ids = await demo(page);
  const dialog = await openGrader(page, ids.sid);
  await expect(dialog).toHaveClass(/is-over/);
  await zoomIn(dialog);
  await dialog.locator('[data-grader="work-markup"]').click();
  await dialog.locator('[data-mk-tool="hand"]').click();
  await expect(scrollOf(dialog)).toHaveAttribute('data-tool', 'hand');
  const before = await at(dialog);
  const p = await pageMid(dialog);
  const cdp = await context.newCDPSession(page);
  const touch = (type, x, y) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', p.x, p.y);
  for (const d of [10, 40, 90]) await touch('touchMove', p.x - d, p.y - d / 2);
  await touch('touchEnd', p.x - 90, p.y - 45);
  const after = await at(dialog);
  expect(Math.abs(after.x - before.x - 90)).toBeLessThan(3);
  expect(Math.abs(after.y - before.y - 45)).toBeLessThan(3);
  expect(await marks(dialog)).toBe(0);
  await context.close();
});

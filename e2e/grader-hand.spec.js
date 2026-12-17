/**
 * The Hand in the grader (Colin, Nov 30 2026: "can i have the little hand icon for me to move the
 * 'artboard' of student work around? ... if the rubric covers it, but i want to keep that setting
 * on with the ipad"). teacher/grader-pan.ts.
 *
 * - With Mark Up away a mouse drags the work, one to one, and it stays where it is let go.
 * - Mark Up's tools start with the Hand; chosen (or H), a drag moves the work and leaves no mark;
 *   holding Space does the same with the Pen chosen, and letting go gives the Pen back.
 * - Over, past Fit Width, the page can be pulled out from under the rubric.
 * - Zoomed in, the work moves every way, as a page on a table does (Colin, Dec 2 2026): part of it
 *   always stays in view, a fit puts it back, and each student's work opens centred.
 * - On an iPad with Over on, a finger with the Hand moves the work and draws nothing.
 * Demo Mode, Science 8's Cell Microscope Lab, which has sample work.
 */
import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

const LAB = 'sci8a1';
const IPAD_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';

async function demo(page) {
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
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

// Where the first page sits in the pane: its box, the pane's, and how much of its width is in view.
const placed = dialog =>
  dialog.evaluate(el => {
    const s = el.querySelector('.grader-work-scroll');
    const b = el.querySelector('.grader-work-sheet').getBoundingClientRect();
    const r = s.getBoundingClientRect();
    const seen = Math.min(b.right, r.right) - Math.max(b.left, r.left);
    return {
      left: b.left,
      top: b.top,
      width: b.width,
      mid: b.left + b.width / 2,
      paneMid: r.left + s.clientLeft + s.clientWidth / 2,
      paneWidth: r.width,
      paneTop: r.top + parseFloat(getComputedStyle(s).paddingTop),
      seen,
      room: s.scrollWidth - s.clientWidth,
      x: s.scrollLeft,
      y: s.scrollTop,
    };
  });

async function settle(dialog) {
  await dialog.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished)));
  await dialog.page().waitForTimeout(400);
}

for (const rate of [1, 4]) {
  test(`zoomed in, the work moves every way; part stays in view, a fit puts it back, the next opens centred (CPU ${rate}x)`, async ({
    page,
    browserName,
  }) => {
    // The slowed CPU is Chromium's (CDP); WebKit runs the drags at its own speed.
    const cdp = browserName === 'chromium' ? await page.context().newCDPSession(page) : null;
    if (!cdp && rate > 1) return;
    const SHOTS = process.env.FV_SHOTS || '';
    await page.setViewportSize({ width: 1440, height: 860 });
    const ids = await demo(page);
    const dialog = await openGrader(page, ids.sid);
    if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    const fit = dialog.locator('[data-grader="work-fit"][data-fit="page"]');
    await fit.click();
    await settle(dialog);
    // Whole Page at 100%: the page is narrower than the pane and there is no room to move sideways.
    let was = await placed(dialog);
    expect(was.width).toBeLessThan(was.paneWidth - 60);
    expect(was.room).toBeLessThanOrEqual(1);
    expect(Math.abs(was.mid - was.paneMid)).toBeLessThan(14);

    // One step in: still narrower than the pane, and now it moves sideways, one to one, and stays.
    await dialog.locator('[data-grader="work-zoom"][data-step="1"]').click();
    await settle(dialog);
    was = await placed(dialog);
    expect(was.width).toBeLessThan(was.paneWidth);
    expect(was.room).toBeGreaterThan(was.paneWidth / 2);
    expect(Math.abs(was.mid - was.paneMid)).toBeLessThan(14);
    let p = await pageMid(dialog);
    await mouseDrag(page, p, 150, 40);
    let now = await placed(dialog);
    expect(Math.abs(now.left - was.left - 150)).toBeLessThan(2);
    expect(Math.abs(now.top - was.top - 40)).toBeLessThan(2);
    await page.waitForTimeout(300);
    expect((await placed(dialog)).left).toBe(now.left);
    if (SHOTS) await page.screenshot({ path: SHOTS + '/grader-free-pan-1440.png' });

    // A drag on the empty room beside the page moves it too.
    const pane = await scrollOf(dialog).boundingBox();
    was = now;
    await mouseDrag(page, { x: pane.x + 40, y: pane.y + pane.height / 2 }, -60, 0);
    now = await placed(dialog);
    expect(Math.abs(now.left - was.left + 60)).toBeLessThan(2);

    // Pulled as far as it goes, either way: half of it, at least, is still in view.
    for (const dx of [900, -900]) {
      for (let i = 0; i < 3; i++) await mouseDrag(page, { x: pane.x + pane.width / 2, y: pane.y + 300 }, dx / 3, 0);
      now = await placed(dialog);
      expect(now.seen).toBeGreaterThan(Math.min(now.width, now.paneWidth) / 2 - 30);
    }

    // The keyboard moves it too: ↑ and ↓, and Shift with ← and → (alone they change student).
    await scrollOf(dialog).focus();
    was = await placed(dialog);
    await page.keyboard.press('Shift+ArrowLeft');
    await page.keyboard.press('ArrowUp');
    await expect.poll(async () => (await placed(dialog)).x).toBeLessThan(was.x);
    await expect.poll(async () => (await placed(dialog)).y).toBeLessThan(was.y);

    // Whole Page puts it back: centred, with nowhere to go.
    await fit.click();
    await settle(dialog);
    now = await placed(dialog);
    expect(now.room).toBeLessThanOrEqual(1);
    expect(Math.abs(now.mid - now.paneMid)).toBeLessThan(14);

    // Zoomed in and pulled aside for this student, the next student's work opens at the top, centred.
    await dialog.locator('[data-grader="work-zoom"][data-step="1"]').click();
    await settle(dialog);
    await mouseDrag(page, await pageMid(dialog), 200, 120);
    const name = await dialog.locator('.grader-student').textContent();
    await dialog.locator('[data-grader="next"]').click();
    await expect(dialog.locator('.grader-student')).not.toHaveText(name);
    await expect(dialog.locator('.grader-work-sheet').first()).toBeVisible();
    await settle(dialog);
    now = await placed(dialog);
    expect(Math.abs(now.mid - now.paneMid)).toBeLessThan(14);
    expect(Math.abs(now.top - now.paneTop)).toBeLessThan(3);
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

/* The iPad, as GoodNotes and Notability work (Colin, Nov 30 2026: "yes, add both"): once an Apple
   Pencil has marked, the Pencil marks and a finger moves the work; two fingers move it together and
   pinch it a step of − or + about the point between them, and a stroke the first finger began is dropped. */
async function ipad(browser, rate = 1) {
  const context = await browser.newContext({
    viewport: { width: 1180, height: 820 },
    hasTouch: true,
    userAgent: IPAD_UA,
  });
  await context.addInitScript(() => Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }));
  const page = await context.newPage();
  const ids = await demo(page);
  const dialog = await openGrader(page, ids.sid);
  await zoomIn(dialog);
  await dialog.locator('[data-grader="work-markup"]').click();
  await expect(dialog.locator('[data-mk-tool="pen"]')).toHaveAttribute('aria-pressed', 'true');
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  const fingers = (type, points) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : points });
  const finger = async (p, dx, dy) => {
    await fingers('touchStart', [{ x: p.x, y: p.y }]);
    for (const f of [0.1, 0.4, 1]) await fingers('touchMove', [{ x: p.x + dx * f, y: p.y + dy * f }]);
    await fingers('touchEnd');
  };
  const pencil = async (p, dx, dy) => {
    const send = (type, x, y) =>
      cdp.send('Input.dispatchMouseEvent', {
        type,
        x,
        y,
        button: 'left',
        buttons: type === 'mouseReleased' ? 0 : 1,
        clickCount: 1,
        pointerType: 'pen',
      });
    await send('mousePressed', p.x, p.y);
    for (const f of [0.2, 0.6, 1]) await send('mouseMoved', p.x + dx * f, p.y + dy * f);
    await send('mouseReleased', p.x + dx, p.y + dy);
  };
  return { context, page, dialog, fingers, finger, pencil };
}

test('an iPad: before a Pencil a finger marks; once a Pencil has marked, a finger moves the work', async ({
  browser,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'touches and the Pencil are sent through Chromium (CDP)');
  const { context, dialog, finger, pencil } = await ipad(browser);
  // No Pencil yet: a finger with the Pen draws, as before.
  let before = await at(dialog);
  await finger(await pageMid(dialog), 60, 30);
  await expect.poll(() => marks(dialog)).toBe(1);
  expect(await at(dialog)).toEqual(before);
  // The Pencil draws.
  await pencil(await pageMid(dialog), 40, 60);
  await expect.poll(() => marks(dialog)).toBe(2);
  // Now a finger moves the work, one to one, and draws nothing.
  before = await at(dialog);
  await finger(await pageMid(dialog), -80, -50);
  const after = await at(dialog);
  expect(Math.abs(after.x - before.x - 80)).toBeLessThan(3);
  expect(Math.abs(after.y - before.y - 50)).toBeLessThan(3);
  expect(await marks(dialog)).toBe(2);
  await context.close();
});

for (const rate of [1, 4]) {
  test(`an iPad: two fingers move the work and drop the first finger’s stroke; a pinch is a step of + or − (CPU ${rate}x)`, async ({
    browser,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'touches are sent through Chromium (CDP)');
    const { context, page, dialog, fingers } = await ipad(browser, rate);
    const p = await pageMid(dialog);
    const a = { x: p.x - 40, y: p.y };
    const b = { x: p.x + 40, y: p.y };
    // The first finger starts a stroke, the second lands: the two move the work together.
    const zoomed = (await dialog.locator('.grader-zoom-btn').textContent()).trim();
    const before = await at(dialog);
    await fingers('touchStart', [a]);
    await fingers('touchMove', [{ x: a.x - 10, y: a.y - 5 }]);
    await fingers('touchStart', [{ x: a.x - 10, y: a.y - 5 }, b]);
    for (const f of [0.25, 0.5, 1])
      await fingers('touchMove', [
        { x: a.x - 10 - 60 * f, y: a.y - 5 - 40 * f },
        { x: b.x - 60 * f, y: b.y - 40 * f },
      ]);
    await fingers('touchEnd');
    const after = await at(dialog);
    // One to one: the point between the fingers moved 60 across and 40 up, and so did the work.
    expect(Math.abs(after.x - before.x - 60)).toBeLessThan(3);
    expect(Math.abs(after.y - before.y - 40)).toBeLessThan(3);
    // Moving together is not a pinch, even with one finger's move landing before the other's.
    expect((await dialog.locator('.grader-zoom-btn').textContent()).trim()).toBe(zoomed);
    // No stroke is kept from the first finger.
    expect(await marks(dialog)).toBe(0);

    // A pinch out: one step of +, about the point between the fingers.
    const zoom = dialog.locator('.grader-zoom-btn');
    const was = (await zoom.textContent()).trim();
    const q = await pageMid(dialog);
    const sheetAt = () =>
      dialog.evaluate((d, q) => {
        const r = d.querySelector('.grader-work-sheet').getBoundingClientRect();
        return { fx: (q.x - r.left) / r.width, fy: (q.y - r.top) / r.height };
      }, q);
    const point = await sheetAt();
    await fingers('touchStart', [
      { x: q.x - 30, y: q.y },
      { x: q.x + 30, y: q.y },
    ]);
    for (const s of [36, 44, 52])
      await fingers('touchMove', [
        { x: q.x - s, y: q.y },
        { x: q.x + s, y: q.y },
      ]);
    await fingers('touchEnd');
    await expect.poll(async () => (await zoom.textContent()).trim()).not.toBe(was);
    await dialog.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(an => an.finished)));
    await page.waitForTimeout(400);
    const now = await sheetAt();
    // The point that was between the fingers is still there, within a few hundredths of the page.
    expect(Math.abs(now.fx - point.fx)).toBeLessThan(0.03);
    expect(Math.abs(now.fy - point.fy)).toBeLessThan(0.03);
    expect(await marks(dialog)).toBe(0);
    await context.close();
  });
}

/* A computer, as One Report works (Colin, Nov 30 2026: "Yes, build it"): a trackpad pinch (sent as the
   wheel with Ctrl) or Ctrl or ⌘ with the wheel zooms the work a step about the pointer, not the page;
   Safari's trackpad pinch comes as gesture events. A plain wheel still scrolls. */
async function wheelAt(page, p, deltaY, ctrl = true) {
  await page.evaluate(
    ({ x, y, deltaY, ctrl }) => {
      const el = document.elementFromPoint(x, y);
      const e = new WheelEvent('wheel', {
        deltaY,
        clientX: x,
        clientY: y,
        ctrlKey: ctrl,
        bubbles: true,
        cancelable: true,
      });
      el.dispatchEvent(e);
      window.__prevented = e.defaultPrevented;
    },
    { x: p.x, y: p.y, deltaY, ctrl },
  );
}

const zoomText = async dialog => (await dialog.locator('.grader-zoom-btn').textContent()).trim();

async function settled(page, dialog) {
  await dialog.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished)));
  await page.waitForTimeout(350);
}

async function pointOn(dialog, p) {
  return dialog.evaluate((d, p) => {
    const r = d.querySelector('.grader-work-sheet').getBoundingClientRect();
    return { fx: (p.x - r.left) / r.width, fy: (p.y - r.top) / r.height };
  }, p);
}

test('a computer: Ctrl with the wheel, or a trackpad pinch, zooms the work a step about the pointer', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 657 });
  const ids = await demo(page);
  const dialog = await openGrader(page, ids.sid);
  await expect.poll(() => zoomText(dialog)).toMatch(/^100%/);
  // A mouse notch with Ctrl: one step in, the point under the pointer held, the page's own zoom left alone.
  let p = await pageMid(dialog);
  let was = await pointOn(dialog, p);
  await wheelAt(page, p, -100);
  expect(await page.evaluate(() => window.__prevented)).toBe(true);
  await expect.poll(() => zoomText(dialog)).toMatch(/^125%/);
  await settled(page, dialog);
  let now = await pointOn(dialog, p);
  expect(Math.abs(now.fx - was.fx)).toBeLessThan(0.03);
  expect(Math.abs(now.fy - was.fy)).toBeLessThan(0.03);
  // A trackpad pinch out: many small deltas make one step, not one each.
  p = await pageMid(dialog);
  for (let i = 0; i < 14; i++) await wheelAt(page, p, -4);
  await expect.poll(() => zoomText(dialog)).toMatch(/^150%/);
  await settled(page, dialog);
  expect(await zoomText(dialog)).toMatch(/^150%/);
  // A notch the other way, as a real wheel with Ctrl held (the browser's own input): one step out.
  await page.mouse.move(p.x, p.y);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, 100);
  await page.keyboard.up('Control');
  await expect.poll(() => zoomText(dialog)).toMatch(/^125%/);
  await settled(page, dialog);
  // A plain wheel scrolls, as always, and does not zoom.
  await wheelAt(page, p, 120, false);
  expect(await page.evaluate(() => window.__prevented)).toBe(false);
  expect(await zoomText(dialog)).toMatch(/^125%/);
  // Over the rubric, Ctrl with the wheel is the browser's own.
  const col = await dialog.locator('.grader-panel-col').boundingBox();
  await wheelAt(page, { x: col.x + col.width / 2, y: col.y + 120 }, -100);
  expect(await page.evaluate(() => window.__prevented)).toBe(false);
  expect(await zoomText(dialog)).toMatch(/^125%/);
});

test('a computer: Safari’s trackpad pinch zooms the work a step about the pointer', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 657 });
  const ids = await demo(page);
  const dialog = await openGrader(page, ids.sid);
  await expect.poll(() => zoomText(dialog)).toMatch(/^100%/);
  const p = await pageMid(dialog);
  const gesture = (type, scale) =>
    page.evaluate(
      ({ type, scale, p }) => {
        const e = new Event(type, { bubbles: true, cancelable: true });
        Object.assign(e, { scale, clientX: p.x, clientY: p.y });
        document.elementFromPoint(p.x, p.y).dispatchEvent(e);
        return e.defaultPrevented;
      },
      { type, scale, p },
    );
  expect(await gesture('gesturestart', 1)).toBe(true);
  expect(await gesture('gesturechange', 1.1)).toBe(true);
  expect(await zoomText(dialog)).toMatch(/^100%/);
  await gesture('gesturechange', 1.3);
  await expect.poll(() => zoomText(dialog)).toMatch(/^125%/);
  await gesture('gestureend', 1.3);
});

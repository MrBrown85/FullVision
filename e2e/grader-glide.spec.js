/**
 * The grader's work pane glides as One Report's zoom does (Colin, Nov 29
 * 2026: "the same kind of resizing-animation style as the OneReport does"):
 * a zoom or fit change, and the rubric handle's narrow or widen, glide for
 * 180 ms; a window resize or the next student does not. The point under the
 * pane's centre stays put through a zoom. Run with Reduce Motion off, once
 * at the Mac's speed and once with the CPU slowed four times (docs/testing.md,
 * "Timing"). Demo Mode, Science 8, Cell Microscope Lab, at 1440 x 860.
 */
import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 860 } });

const LAB = 'sci8a1';

async function openGrader(page) {
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.waitForFunction(() => {
    var cid = typeof getActiveCourse === 'function' && getActiveCourse();
    return !!cid && getAssessments(cid).some(a => a.id === 'sci8a1');
  });
  const sid = await page.evaluate(() => {
    const cid = getActiveCourse();
    setStudentPageSwitch(cid, true, 'on_return');
    const work = getCourseSubmissions(cid);
    work.course.send_work = true;
    saveDemoStudentWork(cid, work);
    return sortStudents(getStudents(cid), 'lastName')[0].id;
  });
  await page.goto('/gradebook');
  await page.waitForSelector('#dock-mount nav', { timeout: 10000 });
  const cell = page.locator('.gb-scores-cell[data-sid="' + sid + '"][data-aid="' + LAB + '"]');
  await cell.scrollIntoViewIfNeeded();
  await cell.click();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await expect(dialog).toHaveClass(/has-work/);
  await expect(dialog.locator('.grader-work-img').first()).toHaveJSProperty('complete', true);
  return dialog;
}

// The page's laid-out width, read each frame for `ms`.
const widths = (sheet, ms) =>
  sheet.evaluate(
    (el, ms) =>
      new Promise(done => {
        const out = [];
        const end = performance.now() + ms;
        const tick = () => {
          out.push(el.getBoundingClientRect().width);
          if (performance.now() < end) requestAnimationFrame(tick);
          else done(out);
        };
        requestAnimationFrame(tick);
      }),
    ms,
  );

for (const rate of [1, 4]) {
  test(`a zoom and the rubric handle glide; a resize does not (CPU ${rate}x)`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const dialog = await openGrader(page);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    const sheet = dialog.locator('.grader-work-sheet').first();
    const scroll = dialog.locator('.grader-work-scroll');
    const laid = () => sheet.evaluate(el => parseFloat(el.style.width));
    const before = await laid();

    // + : the page grows in steps between, not at once, to 125% of the fit.
    // Sampled for 1.5 s from before the click: on GitHub's runners the click alone can take longer than the glide.
    const seen = widths(sheet, 1500);
    await dialog.locator('[data-grader="work-zoom"][data-step="1"]').click();
    const frames = await seen;
    const between = frames.filter(w => w > before * 1.02 && w < before * 1.23);
    expect(between.length, frames.join(', ')).toBeGreaterThan(0);
    await expect(scroll).not.toHaveClass(/zoom-glide/);
    expect(Math.abs((await laid()) - before * 1.25)).toBeLessThan(2);

    // The handle: the rubric column glides from 464 to 320 px, and the page follows it.
    const col = dialog.locator('.grader-panel-col');
    const colWidths = col.evaluate(
      el =>
        new Promise(done => {
          const out = [];
          const end = performance.now() + 1500;
          const tick = () => {
            out.push(el.getBoundingClientRect().width);
            if (performance.now() < end) requestAnimationFrame(tick);
            else done(out);
          };
          requestAnimationFrame(tick);
        }),
    );
    await dialog.locator('.grader-handle').click();
    const cols = await colWidths;
    expect(
      cols.filter(w => w < 462 && w > 322),
      cols.join(', '),
    ).not.toHaveLength(0);
    await expect(col).toHaveCSS('width', '320px');
    await expect(dialog).not.toHaveClass(/rubric-glide/);

    // A window resize sizes the page at once, with no glide.
    await page.setViewportSize({ width: 1366, height: 760 });
    await expect(scroll).not.toHaveClass(/zoom-glide/);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  });
}

test('with Reduce Motion on, a zoom lands at once and the point at the centre holds', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const dialog = await openGrader(page);
  const sheet = dialog.locator('.grader-work-sheet').first();
  const scroll = dialog.locator('.grader-work-scroll');
  const centre = () =>
    scroll.evaluate(el => {
      const r = el.getBoundingClientRect();
      const s = el.querySelector('.grader-work-sheet').getBoundingClientRect();
      return [(r.left + el.clientWidth / 2 - s.left) / s.width, (r.top + el.clientHeight / 2 - s.top) / s.height];
    });
  const before = await sheet.evaluate(el => parseFloat(el.style.width));
  await dialog.locator('[data-grader="work-zoom"][data-step="1"]').click();
  await expect(scroll).not.toHaveClass(/zoom-glide/);
  // On screen at once, though the app's Reduce Motion rule leaves every property a 0.01 ms transition.
  const now = await sheet.evaluate(el => [parseFloat(el.style.width), el.getBoundingClientRect().width]);
  expect(Math.abs(now[0] - before * 1.25)).toBeLessThan(2);
  expect(Math.abs(now[1] - now[0])).toBeLessThan(2);
  // Zoomed in step by step, and to another fit, the point at the pane's centre stays put.
  const was = await centre();
  for (let i = 0; i < 3; i++) await dialog.locator('[data-grader="work-zoom"][data-step="1"]').click();
  await expect(dialog.locator('.grader-zoom-now')).toHaveText('200%');
  let at = await centre();
  expect(Math.abs(at[0] - was[0])).toBeLessThan(0.02);
  expect(Math.abs(at[1] - was[1])).toBeLessThan(0.02);
  await dialog.locator('[data-grader="work-fit"][data-fit="width"]').click();
  at = await centre();
  expect(Math.abs(at[1] - was[1])).toBeLessThan(0.02);
});

/* Side by Side: each page turns by its own Rotate (Noor's two pages). */
test('in Side by Side the second page turns by its own Rotate', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.waitForFunction(() => getAssessments(getActiveCourse()).some(a => a.id === 'sci8a1'));
  await page.evaluate(() => {
    const cid = getActiveCourse();
    setStudentPageSwitch(cid, true, 'on_return');
    const work = getCourseSubmissions(cid);
    work.course.send_work = true;
    saveDemoStudentWork(cid, work);
  });
  await page.goto('/gradebook');
  await page.waitForSelector('#dock-mount nav', { timeout: 10000 });
  await page.locator('.gb-scores-cell[data-sid="st2"][data-aid="' + LAB + '"]').click();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await expect(dialog.locator('.grader-work-sheet')).toHaveCount(2);
  await dialog.locator('[data-grader="work-fit"][data-fit="all"]').click();
  await expect(dialog.locator('.grader-work-bar .grader-work-rotate')).toHaveCount(0);
  const second = dialog.locator('.grader-work-sheet').nth(1);
  await second.hover();
  await second.locator('.grader-work-turn').click();
  await expect(second).toHaveAttribute('data-turn', '90');
  await expect(dialog.locator('.grader-work-sheet').first()).toHaveAttribute('data-turn', '0');
});

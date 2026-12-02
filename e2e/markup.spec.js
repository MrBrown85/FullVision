/**
 * Mark Up on the desktop (S9-F1): from the grader's work pane, draw on a
 * page, erase a mark, write a note, Done, and Return gives the student the
 * marks left. Demo Mode, Science 8, Cell Microscope Lab (Jordan's page 1
 * has the sample's three notes, a tick and a pen line), at 1366 x 900.
 */
import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1366, height: 900 } });

const LAB = 'sci8a1';
const JORDAN = 'st10';
const SHOTS = process.env.FV_SHOTS || '';
const shot = (page, name) => (SHOTS ? page.screenshot({ path: SHOTS + '/' + name + '.png' }) : null);

async function openDemo(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.waitForFunction(() => {
    var cid = typeof getActiveCourse === 'function' && getActiveCourse();
    return !!cid && getAssessments(cid).some(a => a.id === 'sci8a1');
  });
  return page.evaluate(() => {
    const cid = getActiveCourse();
    setStudentPageSwitch(cid, true, 'on_return');
    const work = getCourseSubmissions(cid);
    work.course.send_work = true;
    saveDemoStudentWork(cid, work);
    return cid;
  });
}

// `slow`: the CPU is slowed this many times once the gradebook is loaded, before the grader opens.
async function openGrader(page, sid, slow = 1) {
  await page.goto('/gradebook');
  await page.waitForSelector('#dock-mount nav', { timeout: 10000 });
  if (slow > 1) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
  }
  const cell = page.locator('.gb-scores-cell[data-sid="' + sid + '"][data-aid="' + LAB + '"]');
  await cell.scrollIntoViewIfNeeded();
  await cell.click();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

const givenTypes = (page, cid) =>
  page.evaluate(
    ({ cid, LAB, JORDAN }) =>
      getStudentMarkup(cid, JORDAN, LAB)
        .files.flatMap(f => f.marks.marks)
        .map(m => m.type),
    { cid, LAB, JORDAN },
  );

test('draw, erase and write on a page in place; Return gives the student what is left', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const cid = await openDemo(page);
  const dialog = await openGrader(page, JORDAN);
  // The whole page in view (the grader opens at Fit Width).
  await dialog.locator('[data-grader="work-fit"][data-fit="page"]').click();
  // The sample's marks lie over the page in the work pane, each note's words beside its pin.
  const sheet = dialog.locator('.grader-work-sheet').first();
  await expect(sheet.locator('.markup-pin')).toHaveCount(3);
  await expect(sheet.locator('.markup-callout')).toHaveCount(3);
  const before = await givenTypes(page, cid);
  expect(before.sort()).toEqual(['note', 'note', 'note', 'pen', 'tick']);

  // Mark Up on the floating bar: the tools slide down under it; the page stays where it is.
  const surface = sheet.locator('.grader-work-surface');
  await expect(sheet.locator('.grader-work-img')).toHaveJSProperty('complete', true);
  const at = await surface.boundingBox();
  await dialog.locator('[data-grader="work-markup"]').click();
  const tray = dialog.locator('.grader-markup-tray');
  await expect(tray).toBeVisible();
  await expect(dialog.locator('[data-grader="work-markup"]')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.markup-overlay')).toHaveCount(0);
  await expect(tray.locator('.markup-sees')).toHaveText('Shown on Return');
  await expect(tray.locator('.markup-sees')).toHaveAttribute(
    'title',
    'Jordan sees these marks and notes when you return the work.',
  );
  expect(await surface.boundingBox()).toEqual(at);
  await shot(page, 'S9-F1-mark-up-1366');

  const box = await surface.boundingBox();
  // A pen line across the lower page.
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.9);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.88, { steps: 5 });
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.9, { steps: 5 });
  await page.mouse.up();
  await expect(sheet.locator('.markup-layer .markup-pen')).toHaveCount(2);
  // A cross, then the Eraser takes it out again.
  await tray.locator('[data-mk-tool="cross"]').click();
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.6);
  await expect(sheet.locator('.markup-layer .markup-cross')).toHaveCount(1);
  await tray.locator('[data-mk-tool="eraser"]').click();
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.6);
  await expect(sheet.locator('.markup-layer .markup-cross')).toHaveCount(0);
  // A fourth note, written at its pin.
  await tray.locator('[data-mk-tool="note"]').click();
  await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.3);
  await sheet.locator('.markup-note-input').fill('Label the nucleus.');
  await sheet.locator('[data-mk="note-save"]').click();
  await expect(sheet.locator('.markup-callout')).toHaveCount(4);
  // The rubric is still in use with the tools down, and Return waits for the marks.
  const row = dialog.locator('.grader-return');
  await expect(row.locator('.grader-draft-text')).toHaveText(/Not returned yet\./);
  await shot(page, 'S9-F1-mark-up-drawn-1366');

  // Escape puts the tools away; the marks stay on the page.
  await page.keyboard.press('Escape');
  await expect(tray).toBeHidden();
  await expect(dialog).toBeVisible();
  await expect(sheet.locator('.markup-pin')).toHaveCount(4);
  // The student still has the marks they were given; Return gives the rest.
  expect((await givenTypes(page, cid)).sort()).toEqual(before.sort());
  await shot(page, 'S9-F1-grader-marks-waiting-1366');
  await dialog.locator('.grader-split-more').click();
  await row.locator('[data-grader="return"]').click();
  const after = await givenTypes(page, cid);
  expect(after.filter(t => t === 'pen').length).toBe(2);
  expect(after.filter(t => t === 'note').length).toBe(4);
  expect(after).not.toContain('cross');
  expect(errors).toEqual([]);
});

/* Zoomed in, the teacher marks where they are looking: the zoom glides, the
   point at the pane's centre stays put, and a tick lands under the pointer.
   Also with the CPU slowed five times, as GitHub's runners are: there three
   quick presses drifted the centre 7% (issue #2024, CI run 46331500522). */
for (const slow of [1, 5]) {
  test(`zoom in, then Mark Up lands where the teacher is looking (CPU x${slow})`, async ({ page }) => {
    // Slowed once the gradebook is open: loading Demo Mode at x5 on a runner already 3x slower ran past 30 s
    // (CI run 46371672416), and reloading the gradebook at x5 ran past its 10 s wait (CI run 46685707275, PR 2156;
    // 6.9 s of the 10 on a run that passed). What is tested here is the grader, not the page load.
    test.setTimeout(slow > 1 ? 90000 : 30000);
    await openDemo(page);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const dialog = await openGrader(page, JORDAN, slow);
    const sheet = dialog.locator('.grader-work-sheet').first();
    await expect(sheet.locator('.grader-work-img')).toHaveJSProperty('complete', true);
    const scroll = dialog.locator('.grader-work-scroll');
    // The pane's centre in screen pixels, at whatever scale the dialog's pop-in has it.
    const centre = () =>
      scroll.evaluate(el => {
        const r = el.getBoundingClientRect();
        const k = r.width / el.offsetWidth;
        const s = el.querySelector('.grader-work-sheet').getBoundingClientRect();
        return {
          fx: (r.left + (el.clientLeft + el.clientWidth / 2) * k - s.left) / s.width,
          fy: (r.top + (el.clientTop + el.clientHeight / 2) * k - s.top) / s.height,
        };
      });
    // The pop-in has finished (a slow runner was still at 98% scale here: CI run 46324784926).
    await dialog.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished)));
    const was = await centre();
    // The width the page is laid out at (the dialog's pop-in scales what a bounding box reads).
    const laid = () => sheet.evaluate(el => parseFloat(el.style.width));
    const width = await laid();
    // It glides: the page's width transition starts with the click, read in the same task (a slow runner
    // can draw past the 180 ms glide before a later check: CI run 46333287375).
    // Then two more presses 60 ms apart, each inside the last one's glide, as a teacher pressing quickly.
    expect(
      await dialog.evaluate(async el => {
        const plus = () => el.querySelector('[data-grader="work-zoom"][data-step="1"]'); // a press draws the bar again
        plus().click();
        const glides = el
          .querySelector('.grader-work-sheet')
          .getAnimations()
          .map(a => a.transitionProperty);
        for (let i = 0; i < 2; i++) {
          await new Promise(done => setTimeout(done, 60));
          plus().click();
        }
        return glides;
      }),
    ).toContain('width');
    await expect(dialog.locator('.grader-zoom-now')).toHaveText('175%');
    await expect(scroll).not.toHaveClass(/zoom-glide/);
    expect(Math.abs((await laid()) - width * 1.75)).toBeLessThan(2);
    // The last hold lands just after the glide; then the point under the centre is the one it began on.
    await expect
      .poll(async () => {
        const now = await centre();
        return Math.max(Math.abs(now.fx - was.fx), Math.abs(now.fy - was.fy));
      })
      .toBeLessThan(0.03);
    // Mark Up after zooming: nothing moves, and a tick lands under the pointer.
    const at = await sheet.boundingBox();
    await dialog.locator('[data-grader="work-markup"]').click();
    expect(await sheet.boundingBox()).toEqual(at);
    await dialog.locator('[data-mk-tool="tick"]').click();
    const ticks = sheet.locator('.markup-tick');
    const had = await ticks.count();
    // Near the centre, on the page itself (not on a note's words).
    const r = await scroll.boundingBox();
    const spot = { x: r.x + r.width / 2, y: r.y + r.height / 2 + 120 };
    expect(await page.evaluate(p => document.elementFromPoint(p.x, p.y).className, spot)).toBe('grader-work-img');
    await page.mouse.click(spot.x, spot.y);
    await expect(ticks).toHaveCount(had + 1);
    const tb = await ticks.last().boundingBox();
    expect(Math.abs(tb.x + tb.width / 2 - spot.x)).toBeLessThan(24);
    expect(Math.abs(tb.y + tb.height / 2 - spot.y)).toBeLessThan(24);
  });
}

/* A page that stalls right after the zoom is pressed (a slow laptop decoding a photo): the first frame, and so
   the page's growing, comes hundreds of milliseconds late. The hold of the centre used to end on the clock, before
   the page had begun to grow, and the glide's class came off the same way: the point the teacher was looking at
   ended 4 to 7% of the view away, and Mark Up read a page still growing (issue #2086, CI run 46774263170). */
for (const stall of [400, 1200]) {
  test(`zoom in with the page busy for ${stall} ms, then Mark Up lands where the teacher is looking`, async ({
    page,
  }) => {
    test.setTimeout(60000);
    await openDemo(page);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const dialog = await openGrader(page, JORDAN);
    const sheet = dialog.locator('.grader-work-sheet').first();
    await expect(sheet.locator('.grader-work-img')).toHaveJSProperty('complete', true);
    await dialog.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished)));
    // Zoom three times, the page held busy right after the first press; read the point under the centre and
    // the page's width at the moment the glide's class comes off (the same task, so nothing moves between).
    const out = await dialog.evaluate(async (el, ms) => {
      const scroll = el.querySelector('.grader-work-scroll');
      const pg = () => el.querySelector('.grader-work-sheet');
      const centre = () => {
        const r = scroll.getBoundingClientRect();
        const k = r.width / scroll.offsetWidth;
        const s = pg().getBoundingClientRect();
        return {
          fx: (r.left + (scroll.clientLeft + scroll.clientWidth / 2) * k - s.left) / s.width,
          fy: (r.top + (scroll.clientTop + scroll.clientHeight / 2) * k - s.top) / s.height,
        };
      };
      const was = centre();
      const plus = () => el.querySelector('[data-grader="work-zoom"][data-step="1"]');
      plus().click();
      const t = performance.now();
      while (performance.now() - t < ms);
      for (let i = 0; i < 2; i++) {
        await new Promise(done => setTimeout(done, 60));
        plus().click();
      }
      // The glide ends when the class comes off: the page has stopped growing by then, and the point is held.
      await new Promise(done => {
        const look = () => (scroll.classList.contains('zoom-glide') ? requestAnimationFrame(look) : done(undefined));
        look();
      });
      const w0 = pg().getBoundingClientRect().width;
      const growing = pg().getAnimations().length;
      const c = centre();
      return { w0, growing, drift: Math.max(Math.abs(c.fx - was.fx), Math.abs(c.fy - was.fy)) };
    }, stall);
    expect(out.growing).toBe(0);
    expect(out.drift).toBeLessThan(0.03);
    // Mark Up after zooming: the page does not move.
    const at = await sheet.boundingBox();
    expect(Math.abs(at.width - out.w0)).toBeLessThan(1);
    await dialog.locator('[data-grader="work-markup"]').click();
    expect(await sheet.boundingBox()).toEqual(at);
  });
}

/* Fingers or a drag that move the work while a zoom's glide is still under way win: the hold of the centre gives way
   (GraderPan counts its moves). grader-hand.spec.js, "an iPad: two fingers", failed on this in CI run 46786014589. */
test('a zoom glide still under way gives way to a hand that moves the work', async ({ page }) => {
  await openDemo(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const dialog = await openGrader(page, JORDAN);
  await dialog.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished)));
  const moved = await dialog.evaluate(async el => {
    const scroll = el.querySelector('.grader-work-scroll');
    el.querySelector('[data-grader="work-zoom"][data-step="1"]').click();
    await new Promise(done => requestAnimationFrame(() => done(undefined)));
    // A finger moves the work the way GraderPan does, mid-glide.
    scroll.scrollTop = 40;
    scroll._moves = (scroll._moves || 0) + 1;
    await new Promise(done => setTimeout(done, 400));
    return scroll.scrollTop;
  });
  expect(moved).toBe(40);
});

/* The zoom's menu opens over Mark Up's tools: a fit chosen from it changes the fit, not the tool. */
test('the zoom menu opens over the Mark Up tools', async ({ page }) => {
  await openDemo(page);
  const dialog = await openGrader(page, JORDAN);
  await dialog.locator('[data-grader="work-markup"]').click();
  await expect(dialog.locator('.grader-markup-tray')).toBeVisible();
  await dialog.locator('.grader-zoom-btn').click();
  const item = dialog.locator('.grader-zoom-menu [data-zoom="width"]');
  await expect(item).toBeVisible();
  const box = await item.boundingBox();
  expect(
    await page.evaluate(p => document.elementFromPoint(p.x, p.y).closest('.grader-zoom-menu') !== null, {
      x: box.x + box.width / 2,
      y: box.y + box.height / 2,
    }),
  ).toBe(true);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(dialog.locator('[data-grader="work-fit"][data-fit="width"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.locator('[data-mk-tool="pen"]')).toHaveAttribute('aria-pressed', 'true');
});

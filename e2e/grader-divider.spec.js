/**
 * The grader's rubric edge (Colin, Nov 30 2026): drag it to any width from
 * 400 px to 70% of the grader, with a mouse or a finger; a click still swaps
 * the large and small sizes; Beside | Over puts the rubric beside the work or
 * floating over it, the work keeping its whole width. The drag follows the
 * pointer one to one and stays where it is let go ("no bounce for anything");
 * nothing in the grader eases past its end. And a stress test: long criteria
 * and checklist words, a points piece and a single-point rubric, at four
 * sizes in the page font and a wide one: nothing cut or past its card.
 * Demo Mode, Science 8.
 */
import { test, expect } from '@playwright/test';
import { useFont } from './wide-font.js';

const LAB = 'sci8a1'; // Cell Microscope Lab: an Advanced rubric, with sample work
const IPAD_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';

async function demo(page, { long = false, pieces = [] } = {}) {
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.waitForFunction(() => getAssessments(getActiveCourse()).some(a => a.id === 'sci8a1'));
  return page.evaluate(
    ({ long, pieces }) => {
      const cid = getActiveCourse();
      setStudentPageSwitch(cid, true, 'on_return');
      const work = getCourseSubmissions(cid);
      work.course.send_work = true;
      work.assessments.forEach(e => {
        if (pieces.includes(e.id)) e.students_send = 'photos';
      });
      saveDemoStudentWork(cid, work);
      if (long) {
        // About 50 characters a criterion's name, about 90 a checklist line.
        const a = getAssessments(cid).find(x => x.id === 'sci8a1');
        const rubrics = getRubrics(cid);
        const r = rubrics.find(x => x.id === a.rubricId);
        r.criteria.forEach((c, i) => {
          c.name = 'Planning and Conducting a Fair Investigation ' + (i + 1) + ' of Three';
          (c.checks || []).forEach((k, j) => {
            k.label =
              'Explains in their own words why each variable was kept the same across every trial they ran ' + j;
          });
        });
        saveRubrics(cid, rubrics);
      }
      return { cid, sid: sortStudents(getStudents(cid), 'lastName')[0].id };
    },
    { long, pieces },
  );
}

async function openGrader(page, sid, aid = LAB) {
  await page.evaluate(r => window.Router.navigate(r), '/gradebook');
  await page.waitForSelector('#dock-mount nav', { timeout: 10000 });
  const cell = page.locator('.gb-scores-cell[data-sid="' + sid + '"][data-aid="' + aid + '"]');
  await cell.scrollIntoViewIfNeeded();
  await cell.click();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await expect(dialog).toHaveClass(/has-work/);
  // The dialog settles in from 98% as it opens: measure once it has.
  await dialog.evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished)));
  return dialog;
}

const colWidth = dialog => dialog.locator('.grader-panel-col').evaluate(el => el.getBoundingClientRect().width);

async function handleAt(dialog) {
  const b = await dialog.locator('.grader-handle').boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

for (const rate of [1, 4]) {
  test(`the edge drags one to one and stays where it is let go; a click swaps the sizes (CPU ${rate}x)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 860 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const at = await demo(page);
    const dialog = await openGrader(page, at.sid);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    const before = await colWidth(dialog);
    const h = await handleAt(dialog);
    const work = () => dialog.locator('.grader-work').evaluate(el => el.getBoundingClientRect().width);
    const workBefore = await work();
    await page.mouse.move(h.x, h.y);
    await page.mouse.down();
    // Each step lands exactly under the pointer, with no lag or easing.
    for (const dx of [-40, -120, -200]) {
      await page.mouse.move(h.x + dx, h.y);
      expect(Math.abs((await colWidth(dialog)) - (before - dx))).toBeLessThan(1.5);
    }
    await page.mouse.up();
    // Let go, it stays: no snap back, no settle.
    const kept = before + 200;
    await page.waitForTimeout(300);
    expect(Math.abs((await colWidth(dialog)) - kept)).toBeLessThan(1.5);
    // Beside: the work gave up the room.
    expect(Math.abs((await work()) - (workBefore - 200))).toBeLessThan(2);
    expect(await page.evaluate(() => localStorage.getItem('fv-grader-rubric-w-beside'))).toBe(String(Math.round(kept)));
    // Past the limits it stops at them: 400 px, and 70% of the grader.
    const h2 = await handleAt(dialog);
    await page.mouse.move(h2.x, h2.y);
    await page.mouse.down();
    await page.mouse.move(h2.x + 2000, h2.y, { steps: 4 });
    await page.mouse.up();
    expect(Math.round(await colWidth(dialog))).toBe(400);
    const h3 = await handleAt(dialog);
    await page.mouse.move(h3.x, h3.y);
    await page.mouse.down();
    await page.mouse.move(5, h3.y, { steps: 4 });
    await page.mouse.up();
    const dialogW = (await dialog.boundingBox()).width;
    expect(Math.abs((await colWidth(dialog)) - dialogW * 0.7)).toBeLessThan(2);
    // A click without a drag lets the dragged width go and swaps to the small size.
    await dialog.locator('.grader-handle').click();
    await expect(dialog).toHaveClass(/is-focus/);
    await expect.poll(() => colWidth(dialog)).toBe(464);
    expect(await page.evaluate(() => localStorage.getItem('fv-grader-rubric-w-beside'))).toBe(null);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  });
}

test('Over floats the rubric over the work, which keeps its width; the tools stay centred on what shows', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 860 });
  const at = await demo(page);
  const dialog = await openGrader(page, at.sid);
  await expect(dialog.locator('[data-place="beside"]')).toHaveAttribute('aria-pressed', 'true');
  await dialog.locator('[data-place="over"]').click();
  await expect(dialog).toHaveClass(/is-over/);
  // The work, given its whole width back, refits once (the pane's resize), then holds.
  await page.waitForTimeout(300);
  const split = await dialog.locator('.grader-split').boundingBox();
  const work = await dialog.locator('.grader-work').boundingBox();
  expect(Math.abs(work.width - split.width)).toBeLessThan(1);
  const col = await dialog.locator('.grader-panel-col').boundingBox();
  // The bar is centred on the work left in view, and none of it is under the rubric.
  const bar = await dialog.locator('.grader-work-bar').boundingBox();
  expect(bar.x + bar.width).toBeLessThanOrEqual(col.x);
  expect(Math.abs(bar.x + bar.width / 2 - (work.x + (col.x - work.x) / 2))).toBeLessThan(8);
  // Dragging it wider covers more of the work; the work does not refit.
  const pageW = await dialog
    .locator('.grader-work-sheet')
    .first()
    .evaluate(el => el.style.width);
  const h = await handleAt(dialog);
  await page.mouse.move(h.x, h.y);
  await page.mouse.down();
  await page.mouse.move(h.x - 150, h.y, { steps: 3 });
  await page.mouse.up();
  expect(Math.abs((await colWidth(dialog)) - (col.width + 150))).toBeLessThan(1.5);
  expect(
    await dialog
      .locator('.grader-work-sheet')
      .first()
      .evaluate(el => el.style.width),
  ).toBe(pageW);
  expect(await page.evaluate(() => localStorage.getItem('fv-grader-rubric-place'))).toBe('over');
  // Kept: the next grader opens Over at that width.
  await page.keyboard.press('Escape');
  const again = await openGrader(page, at.sid);
  await expect(again).toHaveClass(/is-over/);
  expect(Math.abs((await colWidth(again)) - (col.width + 150))).toBeLessThan(1.5);
});

test('an iPad on its side opens Over, and a finger drags the edge', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 1180, height: 820 },
    hasTouch: true,
    userAgent: IPAD_UA,
  });
  await context.addInitScript(() => Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }));
  const page = await context.newPage();
  const at = await demo(page);
  expect(await page.evaluate(() => document.documentElement.classList.contains('fv-tablet'))).toBe(true);
  const dialog = await openGrader(page, at.sid);
  await expect(dialog).toHaveClass(/is-over/);
  // A target a finger can find: 44 px across.
  const target = await dialog.locator('.grader-handle').evaluate(el => {
    const r = el.getBoundingClientRect();
    const b = getComputedStyle(el, '::before');
    return r.width - parseFloat(b.left) - parseFloat(b.right);
  });
  expect(target).toBeGreaterThanOrEqual(44);
  const before = await colWidth(dialog);
  const h = await handleAt(dialog);
  const cdp = await context.newCDPSession(page);
  const touch = (type, x) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: h.y }] });
  await touch('touchStart', h.x);
  for (const dx of [-30, -80, -120]) await touch('touchMove', h.x + dx);
  await touch('touchEnd', h.x - 120);
  expect(Math.abs((await colWidth(dialog)) - (before + 120))).toBeLessThan(2);
  await context.close();
});

test('nothing in the open grader eases past its end', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 860 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const at = await demo(page);
  const dialog = await openGrader(page, at.sid);
  await dialog.locator('[data-grader="work-markup"]').click();
  await dialog.locator('.grader-show-btn').click();
  const bad = await page.evaluate(() => {
    const over = [];
    const check = (el, fn) => {
      for (const part of String(fn).split(/,(?![^(]*\))/)) {
        const m = part.match(/cubic-bezier\(([^)]+)\)/);
        if (!m) continue;
        const [, y1, , y2] = m[1].split(',').map(Number);
        if (y1 > 1 || y2 > 1 || y1 < 0 || y2 < 0) over.push((el.className || el.tagName) + ' ' + part.trim());
      }
    };
    const root = document.getElementById('grader-overlay');
    [root, ...root.querySelectorAll('*')].forEach(el => {
      const s = getComputedStyle(el);
      check(el, s.transitionTimingFunction);
      check(el, s.animationTimingFunction);
    });
    // The app's own curves the grader uses.
    const css = getComputedStyle(document.documentElement);
    ['--ease-out', '--motion-ease'].forEach(v => check({ className: v }, css.getPropertyValue(v)));
    return over;
  });
  expect(bad).toEqual([]);
});

/* The stress test: long words in every size, both fonts, both places. */
const SIZES = [
  [1366, 657],
  [1440, 860],
  [1920, 1000],
];
const cutIn = dialog =>
  dialog.evaluate(d => {
    const out = [];
    d.querySelectorAll(
      '.grader-panel-col .grdt-crit, .grader-panel-col .grdl-card, .grader-panel-col .grdp-card',
    ).forEach(card => {
      const edge = card.getBoundingClientRect().right + 1;
      card.querySelectorAll('*').forEach(el => {
        const r = el.getBoundingClientRect();
        if (!r.width || getComputedStyle(el).visibility === 'hidden') return;
        if (r.right > edge) out.push('past: ' + el.className);
        const s = getComputedStyle(el);
        const clips = s.overflow !== 'visible' || s.textOverflow === 'ellipsis';
        if (clips && el.scrollWidth > el.clientWidth + 1 && !el.matches('.grdt-note, textarea'))
          out.push('cut: ' + el.className + ' ' + el.textContent.trim().slice(0, 30));
      });
    });
    return out;
  });

for (const font of ['page', 'wide']) {
  test(`long rubric words, points and single-point fit every size (${font} font)`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1440, height: 860 });
    const at = await demo(page, { long: true, pieces: ['sci8q1', 'sci8a18'] });
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      for (const aid of [LAB, 'sci8q1', 'sci8a18']) {
        for (const place of ['beside', 'over']) {
          for (const size of ['large', 'small']) {
            await page.evaluate(
              ({ place, size }) => {
                localStorage.setItem('fv-grader-rubric-place', place);
                localStorage.removeItem('fv-grader-rubric-w-beside');
                localStorage.removeItem('fv-grader-rubric-w-over');
                if (size === 'small') localStorage.setItem('fv-grader-narrow', '1');
                else localStorage.removeItem('fv-grader-narrow');
              },
              { place, size },
            );
            const dialog = await openGrader(page, at.sid, aid);
            await useFont(page, font);
            await page.evaluate(() => window.PageAssignments.render());
            const where = font + ' ' + width + 'x' + height + ' ' + aid + ' ' + place + ' ' + size;
            expect(await cutIn(dialog), where).toEqual([]);
            if (width === 1440 && aid === LAB)
              await page.screenshot({
                path: 'test-results/grader-drag-' + font + '-' + place + '-' + size + '.png',
              });
            await page.keyboard.press('Escape');
            await expect(page.locator('#grader-overlay')).toHaveCount(0);
          }
        }
      }
    }
  });
}

test('long rubric words fit an iPad on its side, both fonts', async ({ browser }) => {
  test.setTimeout(60_000);
  const context = await browser.newContext({
    viewport: { width: 1180, height: 820 },
    hasTouch: true,
    userAgent: IPAD_UA,
  });
  await context.addInitScript(() => Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }));
  const page = await context.newPage();
  const at = await demo(page, { long: true, pieces: ['sci8q1', 'sci8a18'] });
  for (const font of ['page', 'wide']) {
    for (const aid of [LAB, 'sci8q1', 'sci8a18']) {
      const dialog = await openGrader(page, at.sid, aid);
      await useFont(page, font);
      await page.evaluate(() => window.PageAssignments.render());
      expect(await cutIn(dialog), font + ' ' + aid).toEqual([]);
      await page.keyboard.press('Escape');
    }
  }
  await context.close();
});

test('a chosen level fine-tuned reads its code with its sign: DEV+', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 860 });
  const at = await demo(page);
  const dialog = await openGrader(page, at.sid);
  const crit = dialog.locator('.grdt-crit').first();
  await crit.locator('[data-action="graderLevel"][data-level="2"]').click();
  const chosen = crit.locator('.grdl-level.is-on');
  await expect(chosen).toHaveText(/Developing/);
  await crit.locator('.grdl-pick').hover();
  await crit.locator('.grdl-stepper [data-mod="1"]').click();
  await expect.poll(() => chosen.evaluate(el => el.innerText.trim())).toBe('DEV+');
  // The whole level is its name for a screen reader.
  await expect(chosen).toHaveAccessibleName(/^Developing\s*\+$/);
  await crit.locator('.grdl-stepper [data-mod="1"]').click();
  await expect.poll(() => chosen.evaluate(el => el.innerText.trim())).toBe('Developing');
});

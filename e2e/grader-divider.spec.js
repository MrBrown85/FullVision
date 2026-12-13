/**
 * The grader's rubric edge (Colin, Nov 30 2026): drag it to any width from
 * 400 px to 70% of the grader, with a mouse or a finger; a click still swaps
 * the large and small sizes; ⋯ › Rubric Over the Work puts the rubric beside the work or
 * floating over it, the work keeping its whole width. The drag follows the
 * pointer one to one and stays where it is let go ("no bounce for anything");
 * nothing in the grader eases past its end. And a stress test: long criteria
 * and checklist words with a level at DEV+, a points piece and a single-point
 * rubric, at 1280, 1366, 1440, 1680 and 1920 wide and an iPad on its side, in
 * the page font and a wide one, Beside and Over, large, small, 400 px and its
 * widest: nothing cut or past its card, and the rubric's head, the work's bar
 * and Mark Up's tools fit the room they have. Demo Mode, Science 8.
 */
import { test, expect } from '@playwright/test';
import { useFont } from './wide-font.js';
import { appBooted } from './app-booted.js';

const LAB = 'sci8a1'; // Cell Microscope Lab: an Advanced rubric, with sample work
const IPAD_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';

async function demo(page, { long = false, pieces = [] } = {}) {
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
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
    // The widest Beside: 70% of the grader, but never leaving the work under the 540 px its bar needs.
    const dialogW = (await dialog.boundingBox()).width;
    expect(Math.abs((await colWidth(dialog)) - Math.min(dialogW * 0.7, dialogW - 540))).toBeLessThan(2);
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
  // ⋯ › Rubric Over the Work (Colin, Nov 30 2026: out of the rubric's head, into the menu).
  const item = dialog.locator('.grader-more-menu [data-place-toggle]');
  await expect(item).toHaveAttribute('aria-checked', 'false');
  await expect(
    dialog.locator('.grader-rubric-head [data-place], .grader-rubric-head .seg:not(.grader-status)'),
  ).toHaveCount(0);
  await dialog.locator('.grader-more-btn').click();
  await expect(item).toHaveAccessibleName('Rubric Over the Work');
  await item.click();
  await expect(dialog).toHaveClass(/is-over/);
  await expect(item).toHaveAttribute('aria-checked', 'true');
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

/* The stress test: long words at five sizes, both fonts, Beside and Over, large, small, dragged to 400 px and
   to its widest, with a level fine-tuned (DEV+); the rubric's head, the work's bar and Mark Up's tools must fit
   the room they have. */
const SIZES = [
  [1280, 720],
  [1366, 657],
  [1440, 860],
  [1680, 1050],
  [1920, 1000],
];
const MODES = [];
for (const place of ['beside', 'over'])
  for (const size of ['large', 'small', 'w400', 'widest']) MODES.push({ place, size });

// What is cut, or runs past its card, its head, or the work in view.
const cutIn = dialog =>
  dialog.evaluate(d => {
    const out = [];
    const clipped = el => {
      const s = getComputedStyle(el);
      return (s.overflow !== 'visible' || s.textOverflow === 'ellipsis') && el.scrollWidth > el.clientWidth + 1;
    };
    const inside = (box, sel, what) =>
      box.querySelectorAll(sel).forEach(el => {
        const r = el.getBoundingClientRect();
        const edge = box.getBoundingClientRect();
        if (!r.width || getComputedStyle(el).visibility === 'hidden') return;
        if (r.right > edge.right + 1 || r.left < edge.left - 1) out.push(what + ' past: ' + el.className);
        if (clipped(el) && !el.matches('.grdt-note, textarea, .grader-rubric-name'))
          out.push(what + ' cut: ' + el.className + ' ' + el.textContent.trim().slice(0, 30));
      });
    d.querySelectorAll(
      '.grader-panel-col .grdt-crit, .grader-panel-col .grdl-card, .grader-panel-col .grdp-card',
    ).forEach(card => inside(card, '*', 'card'));
    const head = d.querySelector('.grader-rubric-head');
    if (head) inside(head, ':scope > *', 'head');
    // The bars against the work still in view.
    const work = d.querySelector('.grader-work');
    const col = d.querySelector('.grader-panel-col');
    if (work) {
      const wr = work.getBoundingClientRect();
      const over = d.classList.contains('is-over') && getComputedStyle(col).position === 'absolute';
      const right = over ? col.getBoundingClientRect().left : wr.right;
      d.querySelectorAll('.grader-work-bar, .grader-markup-tray').forEach(bar => {
        if (getComputedStyle(bar).visibility === 'hidden' || bar.hidden) return;
        const r = bar.getBoundingClientRect();
        if (r.left < wr.left || r.right > right + 1) out.push('bar past the work in view: ' + bar.className);
        if (bar.scrollWidth > bar.clientWidth + 1) out.push('bar cut: ' + bar.className);
      });
    }
    return out;
  });

async function setMode(page, { place, size }) {
  await page.evaluate(
    ({ place, size }) => {
      localStorage.setItem('fv-grader-rubric-place', place);
      ['beside', 'over'].forEach(p => localStorage.removeItem('fv-grader-rubric-w-' + p));
      localStorage.removeItem('fv-grader-narrow');
      if (size === 'small') localStorage.setItem('fv-grader-narrow', '1');
      if (size === 'w400') localStorage.setItem('fv-grader-rubric-w-' + place, '400');
      if (size === 'widest') localStorage.setItem('fv-grader-rubric-w-' + place, '4000');
    },
    { place, size },
  );
}

// A level fine-tuned: the first criterion at Developing +, reading Developing where it fits, else DEV; the + pressed.
async function devPlus(dialog) {
  const crit = dialog.locator('.grdt-crit').first();
  if (!(await crit.locator('.grdl-level.is-on[data-level="2"]').count()))
    await crit.locator('[data-action="graderLevel"][data-level="2"]').click();
  const plus = crit.locator('.grdl-stepper [data-mod="1"]');
  if ((await plus.getAttribute('aria-pressed')) !== 'true') await plus.click();
  await expectLabel(crit, 'Developing', 'DEV', 'devPlus');
}

/* The chosen level's label: its name alone, the − or + pressed beside it, as on the Assignments
   page, when that fits the button; its code only when the name would be cut (Colin, Nov 30 2026:
   "leave it just as the proficiency, and allow the user to see that a minus or plus is
   highlighted"); either way nothing is cut and it ends before the − | +. */
async function expectLabel(crit, word, code, where) {
  const label = crit.locator('.grdl-level.is-on .lvl-code');
  await expect(label, where).toHaveText(
    new RegExp('^(' + word.replace('+', '\\+') + '|' + code.replace('+', '\\+') + ')$'),
  );
  const m = await crit.evaluate((c, word) => {
    const b = c.querySelector('.grdl-level.is-on');
    const l = b.querySelector('.lvl-code');
    const shown = l.textContent;
    const box = l.getBoundingClientRect();
    const stepper = c.querySelector('.grdl-stepper').getBoundingClientRect();
    const out = { shown, right: box.right, stepper: stepper.left, sw: b.scrollWidth, cw: b.clientWidth };
    // Would the whole level fit at the row's own share? Measured with the word in, then put back.
    const pick = b.closest('.grdl-pick');
    const grow = pick.style.flexGrow;
    pick.style.removeProperty('flex-grow');
    l.textContent = word;
    out.wordFits = !(b.scrollWidth > b.clientWidth + 1);
    l.textContent = shown;
    pick.style.flexGrow = grow;
    return out;
  }, word);
  expect(m.shown, where + ': the whole level whenever it fits').toBe(m.wordFits ? word : code);
  expect(m.right, where).toBeLessThanOrEqual(m.stepper + 0.5);
  // scrollWidth and clientWidth are whole pixels, rounded apart: within one is not cut (GraderFoot's own test).
  expect(m.sw, where).toBeLessThanOrEqual(m.cw + 1);
}

for (const font of ['page', 'wide']) {
  test(`long rubric words, points and single-point fit every size, place and width (${font} font)`, async ({
    page,
  }) => {
    test.setTimeout(300_000);
    await page.setViewportSize({ width: 1440, height: 860 });
    const at = await demo(page, { long: true, pieces: ['sci8q1', 'sci8a18'] });
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      const runs = MODES.map(m => [LAB, m]).concat(
        ['sci8q1', 'sci8a18'].flatMap(aid => [
          [aid, { place: 'beside', size: 'large' }],
          [aid, { place: 'over', size: 'w400' }],
        ]),
      );
      for (const [aid, mode] of runs) {
        await setMode(page, mode);
        const dialog = await openGrader(page, at.sid, aid);
        await useFont(page, font);
        if (aid === LAB) {
          await devPlus(dialog);
          await dialog.locator('[data-grader="work-markup"]').click();
          await expect(dialog.locator('.grader-markup-tray')).toBeVisible();
        }
        await page.evaluate(() => window.PageAssignments.render());
        await page.waitForTimeout(50);
        const where = [font, width + 'x' + height, aid, mode.place, mode.size].join(' ');
        expect(await cutIn(dialog), where).toEqual([]);
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        await expect(page.locator('#grader-overlay')).toHaveCount(0);
      }
    }
  });
}

test('a chosen level reads its name where it fits, its code (DEV) only where it does not; the + shows pressed', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1000 });
  const at = await demo(page);
  const dialog = await openGrader(page, at.sid);
  const crit = dialog.locator('.grdt-crit').first();
  await crit.locator('[data-action="graderLevel"][data-level="2"]').click();
  const chosen = crit.locator('.grdl-level.is-on');
  // The large rubric on a wide screen: the whole level, beside its − | +, named by it.
  await expect.poll(() => chosen.evaluate(el => el.innerText.trim())).toBe('Developing');
  await expect(chosen).toHaveAccessibleName('Developing');
  await crit.locator('.grdl-stepper [data-mod="1"]').click();
  // Developing alone, as on the Assignments page: the + shows pressed beside it.
  await expect.poll(() => chosen.evaluate(el => el.innerText.trim())).toBe('Developing');
  await expect(crit.locator('.grdl-stepper [data-mod="1"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(chosen).toHaveAccessibleName(/^Developing\s*\+$/);
  // The small rubric on a Dell: too narrow for the whole level, so its code, still named in full.
  await page.setViewportSize({ width: 1366, height: 657 });
  await dialog.locator('.grader-handle').click();
  await expect(dialog).toHaveClass(/is-focus/);
  await expect.poll(() => chosen.evaluate(el => el.innerText.trim())).toBe('DEV');
  await expect(chosen).toHaveAccessibleName(/^Developing\s*\+$/);
  await expectLabel(crit, 'Developing', 'DEV', 'small');
  await crit.locator('.grdl-stepper [data-mod="1"]').click();
  await expectLabel(crit, 'Developing', 'DEV', 'small, no sign');
});

for (const [width, height] of [
  [1180, 820],
  [1366, 1024],
]) {
  test(`long rubric words fit an iPad on its side at ${width}x${height}, Over, both fonts`, async ({ browser }) => {
    test.setTimeout(90_000);
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, userAgent: IPAD_UA });
    await context.addInitScript(() => Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }));
    const page = await context.newPage();
    const at = await demo(page, { long: true, pieces: ['sci8q1', 'sci8a18'] });
    for (const font of ['page', 'wide']) {
      for (const aid of [LAB, 'sci8q1', 'sci8a18']) {
        const dialog = await openGrader(page, at.sid, aid);
        await expect(dialog).toHaveClass(/is-over/);
        await useFont(page, font);
        if (aid === LAB) {
          await devPlus(dialog);
          await dialog.locator('[data-grader="work-markup"]').click();
          await expect(dialog.locator('.grader-markup-tray')).toBeVisible();
        }
        await page.evaluate(() => window.PageAssignments.render());
        await page.waitForTimeout(50);
        expect(await cutIn(dialog), font + ' ' + aid).toEqual([]);
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
      }
    }
    await context.close();
  });
}

test('Escape during a drag puts the width back and keeps the grader open', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 860 });
  const at = await demo(page);
  const dialog = await openGrader(page, at.sid);
  const before = await colWidth(dialog);
  const h = await handleAt(dialog);
  await page.mouse.move(h.x, h.y);
  await page.mouse.down();
  await page.mouse.move(h.x - 150, h.y, { steps: 3 });
  expect(Math.abs((await colWidth(dialog)) - (before + 150))).toBeLessThan(1.5);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.locator('#grader-overlay')).toHaveCount(1);
  expect(Math.abs((await colWidth(dialog)) - before)).toBeLessThan(1.5);
  expect(await page.evaluate(() => localStorage.getItem('fv-grader-rubric-w-beside'))).toBe(null);
  // The handle as a resizer: its name and values, ← → by 16 px, Enter for the other size.
  const handle = dialog.locator('.grader-handle');
  await expect(handle).toHaveAttribute('role', 'separator');
  await expect(handle).toHaveAccessibleName('Rubric Width');
  await handle.focus();
  await page.keyboard.press('ArrowLeft');
  expect(Math.abs((await colWidth(dialog)) - (before + 16))).toBeLessThan(1.5);
  await expect(handle).toHaveAttribute('aria-valuenow', String(Math.round(before + 16)));
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveClass(/is-focus/);
  await expect(handle).toHaveAttribute('aria-valuetext', /^Small, 464 pixels$/);
});

test('a tap after a touch drag swaps the sizes; an upright iPad keeps no width from a sideways drag', async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 1180, height: 820 },
    hasTouch: true,
    userAgent: IPAD_UA,
  });
  await context.addInitScript(() => Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }));
  const page = await context.newPage();
  const at = await demo(page);
  const dialog = await openGrader(page, at.sid);
  const cdp = await context.newCDPSession(page);
  const h = await handleAt(dialog);
  const touch = (type, x, y = h.y) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', h.x);
  await touch('touchMove', h.x - 60);
  await touch('touchEnd', h.x - 60);
  await page.waitForTimeout(50);
  const h2 = await handleAt(dialog);
  await page.touchscreen.tap(h2.x, h2.y);
  await expect.poll(() => dialog.evaluate(d => d.classList.contains('is-focus'))).toBe(true);
  // A press that moves under 8 px is still a tap (once the swap has landed).
  await page.waitForTimeout(300);
  const h3 = await handleAt(dialog);
  await touch('touchStart', h3.x, h3.y);
  await touch('touchMove', h3.x - 5, h3.y);
  await touch('touchEnd', h3.x - 5, h3.y);
  await expect.poll(() => dialog.evaluate(d => d.classList.contains('is-focus'))).toBe(false);
  await page.keyboard.press('Escape');
  // Upright: the work is above the rubric; a sideways drag on the handle saves no width.
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.evaluate(() => ['beside', 'over'].forEach(p => localStorage.removeItem('fv-grader-rubric-w-' + p)));
  const up = await openGrader(page, at.sid);
  const u = await handleAt(up);
  await touch('touchStart', u.x, u.y);
  await touch('touchMove', u.x - 120, u.y);
  await touch('touchEnd', u.x - 120, u.y);
  expect(
    await page.evaluate(() => ['beside', 'over'].map(p => localStorage.getItem('fv-grader-rubric-w-' + p))),
  ).toEqual([null, null]);
  await context.close();
});

/* The chosen level's code shows whole beside its − | +, never under it: at 1280, 1366 and 1440, both fonts,
   with −, nothing and +. */
for (const font of ['page', 'wide']) {
  test(`the chosen level's code stands clear of its − | + (${font} font)`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 1440, height: 860 });
    const at = await demo(page);
    for (const [width, height] of [
      [1280, 720],
      [1366, 657],
      [1440, 860],
    ]) {
      await page.setViewportSize({ width, height });
      const dialog = await openGrader(page, at.sid);
      await useFont(page, font);
      await page.evaluate(() => window.PageAssignments.render());
      const crit = dialog.locator('.grdt-crit').first();
      if (!(await crit.locator('.grdl-level.is-on[data-level="2"]').count()))
        await crit.locator('[data-action="graderLevel"][data-level="2"]').click();
      for (const [mod, code] of [
        ['-1', 'DEV−'],
        [null, 'DEV'],
        ['1', 'DEV+'],
      ]) {
        const pressed = crit.locator('.grdl-stepper [aria-pressed="true"]');
        if (mod === null && (await pressed.count())) await pressed.click();
        if (mod) {
          const b = crit.locator('.grdl-stepper [data-mod="' + mod + '"]');
          if ((await b.getAttribute('aria-pressed')) !== 'true') await b.click();
        }
        const where = font + ' ' + width + 'x' + height + ' ' + code;
        await expectLabel(crit, 'Developing', 'DEV', where);
      }
      await page.keyboard.press('Escape');
    }
  });
}

test('⋯ › Rubric Over the Work switches the layout by keyboard, glides, and keeps a width for each place', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 860 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const at = await demo(page);
  const dialog = await openGrader(page, at.sid);
  // Beside, dragged to 500.
  const drag = async to => {
    const h = await handleAt(dialog);
    const now = await colWidth(dialog);
    await page.mouse.move(h.x, h.y);
    await page.mouse.down();
    await page.mouse.move(h.x - (to - now), h.y, { steps: 3 });
    await page.mouse.up();
  };
  await drag(500);
  expect(Math.round(await colWidth(dialog))).toBe(500);
  // By keyboard: ⋯, the arrows to the item, Enter.
  await dialog.locator('.grader-more-btn').focus();
  await page.keyboard.press('Enter');
  const item = dialog.locator('.grader-more-menu [data-place-toggle]');
  for (let i = 0; i < 4 && !(await item.evaluate(el => el === document.activeElement)); i++)
    await page.keyboard.press('ArrowDown');
  await expect(item).toBeFocused();
  // It glides, as the handle's swap does. GitHub's runners can add and drop the glide class
  // between two polls, so a watcher records it from before the key goes down.
  await dialog.evaluate(d => {
    window.__glided = false;
    new MutationObserver(() => {
      if (d.classList.contains('rubric-glide')) window.__glided = true;
    }).observe(d, { attributes: true, attributeFilter: ['class'] });
  });
  await page.keyboard.press('Enter');
  await expect(dialog).toHaveClass(/is-over/);
  await expect.poll(() => page.evaluate(() => window.__glided)).toBe(true);
  await expect(dialog).not.toHaveClass(/rubric-glide/);
  // Over has its own width: drag it to 700; Beside keeps its 500.
  await drag(700);
  expect(Math.round(await colWidth(dialog))).toBe(700);
  await dialog.locator('.grader-more-btn').click();
  // On, it shows one tick, at its end; its icon keeps its place at the start.
  const marks = await item.evaluate(el =>
    [...el.querySelectorAll('span')].map(s => getComputedStyle(s, '::before').content).filter(c => c.includes('✓')),
  );
  expect(marks).toEqual(['"✓"']);
  await expect(item.locator('.grader-menu-ic svg')).toBeVisible();
  await item.click();
  await expect(dialog).not.toHaveClass(/is-over/);
  await expect.poll(async () => Math.round(await colWidth(dialog))).toBe(500);
  expect(
    await page.evaluate(() => [1, 2].map(i => localStorage.getItem('fv-grader-rubric-w-' + ['', 'beside', 'over'][i]))),
  ).toEqual(['500', '700']);
});

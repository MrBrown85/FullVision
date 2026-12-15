/**
 * The Assignments calendar, slice B2 (docs/plans/assignments-calendar-plan.md, section B): dragging a
 * handle or a whole bar, a click that is not a drag, letting go outside the grid, the rows kept while
 * dragging and packed after, and Undo. Demo Mode, the build flag assignCalendar on, at 1366 × 740, every
 * test with the CPU slowed six times (GitHub's runners are slower than a Mac). Steps wait on the page's
 * frame clock, not on the wall clock. The rules and the keyboard are unit tested
 * (tests/assign-calendar-edit.test.js); the order the server gets the writes in
 * tests/assign-calendar-save-order.test.js.
 */
import { test, expect } from '@playwright/test';
import { openView } from './helpers.js';
import { findLowContrastText } from './contrast-check.js';
import { appBooted } from './app-booted.js';

test.use({ viewport: { width: 1366, height: 740 } });

const frame = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

/* Demo Mode with two pieces of our own in today's week: "E2E Lab" assigned today, due in two days, Late
   Work until two days after that; "E2E Quiz" assigned and due today. Returns the class's today. The clock
   is a Tuesday: on a Friday or Saturday the lab's Due day falls in the next week, and the drags start from
   a handle that is not in today's week. Set before the sample class is seeded (docs/testing.md, Dates). */
async function demo(page) {
  await page.clock.setFixedTime(new Date('2026-12-08T12:00:00'));
  await page.addInitScript(() => localStorage.setItem('fv-build-assignCalendar', '1'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => {
    var cid = typeof getActiveCourse === 'function' && getActiveCourse();
    return !!cid && getAssessments(cid).length > 0;
  });
  const today = await page.evaluate(() => {
    const cid = getActiveCourse();
    const L = AssignCalendarLayout;
    const t = L.dayOf(courseToday(cid));
    const list = getAssessments(cid);
    const add = (id, title, due) => ({
      ...list[0],
      id,
      title,
      date: L.isoOf(t),
      dueDate: L.isoOf(due),
      moduleId: null,
    });
    saveAssessments(cid, list.concat([add('e2e-lab', 'E2E Lab', t + 2), add('e2e-quiz', 'E2E Quiz', t)]));
    saveAssessmentStudentWork(cid, 'e2e-lab', {
      students_send: 'photos',
      after_due: 'until',
      accept_until: L.isoOf(t + 4),
    });
    return t;
  });
  await page.goto('/assignments');
  await openView(page, 'calendar');
  await expect(page.locator('#main .acal-page')).toBeVisible();
  // The sample class fills today's week: open it, so our pieces show.
  const more = page.locator('.acal-week', { has: page.locator('.acal-day.is-today') }).locator('.acal-more');
  if (await more.count()) await more.click();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  return today;
}

const piece = (page, id) =>
  page.evaluate(id => {
    const cid = getActiveCourse();
    const a = getAssessments(cid).find(x => x.id === id);
    const w = getAssessmentStudentWork(cid, id);
    return { date: a.date, due: a.dueDate || null, late: w.after_due, until: w.accept_until || null };
  }, id);
const iso = (page, n) => page.evaluate(n => AssignCalendarLayout.isoOf(n), n);
// The middle of a day's cell.
async function dayPoint(page, n) {
  const box = await page.locator('.acal-day[data-day="' + (await iso(page, n)) + '"]').boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
async function drag(page, from, to) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await frame(page);
  for (const f of [0.25, 0.5, 0.75, 1]) {
    await page.mouse.move(from.x + (to.x - from.x) * f, from.y + (to.y - from.y) * f);
    await frame(page);
  }
}
const center = async loc => {
  const b = await loc.boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

test('the Due handle dragged a day later saves, names it, and Undo puts it back', async ({ page }) => {
  const t = await demo(page);
  await page.locator('.acal-bar[data-aid="e2e-lab"]').first().click();
  const h = page.locator('.acal-hdl[data-acal-hdl="d"]').first();
  await expect(h).toBeVisible();
  const from = await center(h);
  const to = await dayPoint(page, t + 3);
  await drag(page, from, to);
  // While dragging: the label by the pointer, the bar lifted, its old place outlined.
  await expect(page.locator('.acal-pill')).toHaveText(/^Due /);
  await expect(page.locator('.acal-piece.is-lift').first()).toBeVisible();
  await expect(page.locator('.acal-piece.is-ghost').first()).toBeAttached();
  await page.mouse.up();
  // Still selected: the line is the Undo icon's title (its fields take the line's room).
  await expect(page.locator('.acal-top > .acal-undo')).toHaveAttribute('title', /^Set Due for “E2E Lab” to /);
  expect((await piece(page, 'e2e-lab')).due).toBe(await iso(page, t + 3));
  await expect(page.locator('.acal-pill')).toBeHidden();
  await page.locator('[data-acal="undo"]').click();
  expect((await piece(page, 'e2e-lab')).due).toBe(await iso(page, t + 2));
});

test('the Until handle dragged back onto Due makes Late Work No', async ({ page }) => {
  const t = await demo(page);
  await page.locator('.acal-bar[data-aid="e2e-lab"]').first().click();
  // Shut today's week again: the selected piece still shows, and both days are in sight.
  const less = page.locator('.acal-more', { hasText: 'Show Less' });
  if (await less.count()) await less.click();
  const h = page.locator('.acal-hdl[data-acal-hdl="u"]').first();
  await h.scrollIntoViewIfNeeded();
  const from = await center(h);
  // Onto the due date's own day (it can be in the week before the Until day).
  await drag(page, from, await dayPoint(page, t + 2));
  await expect(page.locator('.acal-pill')).toHaveText('Late Work: No');
  await page.mouse.up();
  expect(await piece(page, 'e2e-lab')).toMatchObject({ late: 'stop', until: null });
  await expect(page.locator('.acal-top > .acal-undo')).toHaveAttribute('title', 'Set Late Work for “E2E Lab” to No.');
  // Let go: the line shows in words.
  await page.keyboard.press('Escape');
  await expect(page.locator('.acal-said')).toHaveText('Set Late Work for “E2E Lab” to No.');
});

test('the whole bar moved a week: every date moves; the others keep their rows while it moves', async ({ page }) => {
  const t = await demo(page);
  const bar = page.locator('.acal-bar[data-aid="e2e-quiz"]').first();
  const others = () =>
    page
      .locator('.acal-piece:not(.is-lift):not(.is-ghost)')
      .evaluateAll(els =>
        els
          .filter(el => el.dataset.aid !== 'e2e-quiz')
          .map(el => el.dataset.aid + '@' + /grid-row:(\d+)/.exec(el.getAttribute('style'))[1]),
      );
  const before = await others();
  const from = await center(bar);
  const week = await dayPoint(page, t + 7);
  await drag(page, from, { x: from.x, y: week.y });
  expect(await others()).toEqual(before);
  await page.mouse.up();
  expect(await piece(page, 'e2e-quiz')).toMatchObject({ date: await iso(page, t + 7), due: await iso(page, t + 7) });
  // Packed again: no week starts with an empty row while it has bars.
  const gaps = await page.locator('.acal-week').evaluateAll(
    weeks =>
      weeks.filter(w => {
        const rows = Array.from(w.querySelectorAll('.acal-piece')).map(el =>
          Number(/grid-row:(\d+)/.exec(el.getAttribute('style'))[1]),
        );
        return rows.length && !rows.includes(1);
      }).length,
  );
  expect(gaps).toBe(0);
  await page.locator('[data-acal="undo"]').click();
  expect((await piece(page, 'e2e-quiz')).date).toBe(await iso(page, t));
});

test('a press that moves under 4 px is a click; letting go outside the grid changes nothing', async ({ page }) => {
  const t = await demo(page);
  const was = await piece(page, 'e2e-quiz');
  const bar = page.locator('.acal-bar[data-aid="e2e-quiz"]').first();
  const at = await center(bar);
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + 2, at.y + 1);
  await frame(page);
  await page.mouse.up();
  await expect(page.locator('.acal-bar[data-aid="e2e-quiz"]').first()).toHaveAttribute('aria-pressed', 'true');
  expect(await piece(page, 'e2e-quiz')).toEqual(was);
  // Out past the top bar, and let go.
  await drag(page, at, { x: at.x, y: 20 });
  await expect(page.locator('.acal-pill')).toBeHidden();
  await page.mouse.up();
  expect(await piece(page, 'e2e-quiz')).toEqual(was);
  await expect(page.locator('.acal-said, .acal-undo')).toHaveCount(0);
  // Escape mid-drag: nothing either.
  await drag(page, at, await dayPoint(page, t + 1));
  await page.keyboard.press('Escape');
  await page.mouse.up();
  expect(await piece(page, 'e2e-quiz')).toEqual(was);
});

test('moving within one day draws nothing again; a new day draws only the weeks that change', async ({ page }) => {
  const t = await demo(page);
  const bar = page.locator('.acal-bar[data-aid="e2e-quiz"]').first();
  const at = await center(bar);
  await drag(page, at, { x: at.x + 8, y: at.y });
  // Mark every week as drawn now; a week drawn again loses its mark.
  const marked = () => page.locator('.acal-week').evaluateAll(ws => ws.map(w => (w.dataset.e2e ? 'kept' : 'new')));
  await page.locator('.acal-week').evaluateAll(ws => ws.forEach(w => (w.dataset.e2e = '1')));
  for (const dx of [12, 16, 20]) {
    await page.mouse.move(at.x + dx, at.y);
    await frame(page);
  }
  expect(await marked()).toEqual(['kept', 'kept', 'kept', 'kept', 'kept', 'kept']);
  await page.mouse.move((await dayPoint(page, t + 1)).x, at.y);
  await frame(page);
  const now = await marked();
  expect(now.filter(x => x === 'new').length).toBeGreaterThan(0);
  expect(now.filter(x => x === 'kept').length).toBeGreaterThan(0);
  await page.mouse.up();
});

const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';
for (const [w, h] of [
  [1366, 640],
  [1536, 740],
  [1920, 950],
]) {
  for (const wide of [false, true]) {
    test(`the selection bar fits ${w} × ${h}${wide ? ' in a wide font' : ''}`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await demo(page);
      if (wide) await page.addStyleTag({ content: WIDE });
      await page.locator('.acal-bar[data-aid="e2e-lab"]').first().click();
      await expect(page.locator('.acal-selbar .acal-sel-late')).toBeVisible();
      const fit = await page.evaluate(() => {
        const main = document.getElementById('main');
        const bar = document.querySelector('.acal-selbar').getBoundingClientRect();
        const kids = Array.from(document.querySelectorAll('.acal-selbar > *')).map(el => el.getBoundingClientRect());
        return {
          page: document.scrollingElement.scrollWidth - innerWidth,
          main: main.scrollWidth - main.clientWidth,
          inside: kids.every(r => r.left >= bar.left - 1 && r.right <= bar.right + 1),
        };
      });
      expect(fit).toEqual({ page: 0, main: 0, inside: true });
    });
  }
}

for (const colorScheme of ['light', 'dark']) {
  test(`text contrast with a piece selected and Undo showing, then the line, ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    const t = await demo(page);
    await page.locator('.acal-bar[data-aid="e2e-lab"]').first().click();
    await page.locator('.acal-selbar [data-acal-day="d"]').fill(await iso(page, t + 3));
    await page.locator('.acal-selbar [data-acal-day="d"]').press('Enter');
    await page.locator('.acal-selbar [data-acal-day="d"]').blur();
    await expect(page.locator('.acal-top > .acal-undo')).toBeVisible();
    let failures = await findLowContrastText(page, { skip: ['#sidebar-mount', '.page-toolbar'] });
    expect(failures, JSON.stringify(failures, null, 1)).toEqual([]);
    // Let go: the line in words, beside Undo.
    await page.locator('.acal-bar[data-aid="e2e-lab"]').first().focus();
    await page.keyboard.press('Escape');
    await expect(page.locator('.acal-said')).toBeVisible();
    failures = await findLowContrastText(page, { skip: ['#sidebar-mount', '.page-toolbar'] });
    expect(failures, JSON.stringify(failures, null, 1)).toEqual([]);
  });
}

/* An iPad: a finger on the Due handle drags it (the page does not take the
   touch to scroll). */
test.describe('touch', () => {
  test.use({ hasTouch: true });
  test('a finger drags the Due handle a day later', async ({ page }) => {
    const t = await demo(page);
    await page.locator('.acal-bar[data-aid="e2e-lab"]').first().click();
    const h = await center(page.locator('.acal-hdl[data-acal-hdl="d"]').first());
    const to = await dayPoint(page, t + 3);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, f) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: type === 'touchEnd' ? [] : [{ x: h.x + (to.x - h.x) * f, y: h.y + (to.y - h.y) * f }],
      });
    await touch('touchStart', 0);
    for (const f of [0.25, 0.5, 0.75, 1]) {
      await touch('touchMove', f);
      await frame(page);
    }
    await touch('touchEnd', 1);
    await frame(page);
    expect((await piece(page, 'e2e-lab')).due).toBe(await iso(page, t + 3));
  });
});

for (const how of ['the window losing focus', 'a lost pointer capture'])
  test(`a drag ends on ${how}, and nothing changes`, async ({ page }) => {
    const t = await demo(page);
    const was = await piece(page, 'e2e-quiz');
    const at = await center(page.locator('.acal-bar[data-aid="e2e-quiz"]').first());
    await drag(page, at, await dayPoint(page, t + 1));
    await expect(page.locator('.acal-piece.is-lift').first()).toBeAttached();
    await page.evaluate(
      lost =>
        lost
          ? document.querySelector('.acal').dispatchEvent(new PointerEvent('lostpointercapture'))
          : window.dispatchEvent(new Event('blur')),
      how !== 'the window losing focus',
    );
    await expect(page.locator('.acal-piece.is-lift')).toHaveCount(0);
    await page.mouse.up();
    expect(await piece(page, 'e2e-quiz')).toEqual(was);
  });

/* The selected piece's fields stay in sight: at 1366 × 640 with every week open, the last bar selected
   still shows its dates (the month's bar sticks under the top bar while a bar is selected). They sit in
   the month's own bar: nothing lies over the grid, and neither selecting nor letting go moves it. Light
   and dark. More in e2e/assignments-calendar-selbar.spec.js. */
for (const colorScheme of ['light', 'dark'])
  test(`the selection bar stays in sight when the last bar is selected (${colorScheme})`, async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 640 });
    await page.emulateMedia({ colorScheme });
    await demo(page);
    while (await page.locator('.acal-more[aria-expanded="false"]').count())
      await page.locator('.acal-more[aria-expanded="false"]').first().click();
    await page.evaluate(() => (document.getElementById('main').scrollTop = 0));
    const gridTop = () => page.locator('.acal').evaluate(el => el.getBoundingClientRect().top);
    const before = await gridTop();
    const monthBar = await page.locator('.acal-top').boundingBox();
    // Nothing selected: no fields, and the grid sits right under the month's bar.
    await expect(page.locator('.acal-selbar')).toHaveCount(0);
    expect(before - (monthBar.y + monthBar.height)).toBeLessThanOrEqual(12.5);
    // Select the first bar: its fields are in the month's bar, nothing below it moves.
    await page.locator('.acal-bar').first().click();
    await expect(page.locator('.acal-top > .acal-selbar')).toBeVisible();
    expect(await gridTop()).toBe(before);
    expect(await page.locator('.acal-top').boundingBox()).toEqual(monthBar);
    const bar = await page.locator('.acal-selbar').boundingBox();
    expect(bar.y + bar.height).toBeLessThanOrEqual(before);
    // Let go: the fields go, nothing moves.
    await page.keyboard.press('Escape');
    await expect(page.locator('.acal-selbar')).toHaveCount(0);
    expect(await gridTop()).toBe(before);
    // Nothing lies over the first week's first number.
    const n = page.locator('.acal-week').first().locator('.acal-n').first();
    expect(
      await n.evaluate(el => {
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }),
    ).toBe(true);
    // The last bar, far down the page.
    const last = page.locator('.acal-bar').last();
    await last.scrollIntoViewIfNeeded();
    await last.click();
    const under = await page.locator('#page-toolbar-mount').evaluate(el => el.getBoundingClientRect().bottom);
    for (const field of ['a', 'd']) {
      const box = await page.locator('.acal-selbar [data-acal-day="' + field + '"]').boundingBox();
      expect(box.y).toBeGreaterThanOrEqual(under);
      expect(box.y + box.height).toBeLessThanOrEqual(640);
    }
  });

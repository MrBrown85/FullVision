/**
 * The class picker and the sidebar button in a view that takes the student list's room (the Assignments
 * calendar and Bulk Edit: data-hides-student-list; teacher/student-list-keep.js), and the calendar's
 * selection bar lying over the grid (teacher/assign-calendar-selbar.js). Demo Mode with a second class.
 *
 * - In the calendar and Bulk Edit, with the list saved as shown and as hidden: the toolbar's class picker
 *   shows, and switching class there stays in the view (the calendar on the same month).
 * - The sidebar button there is aria-disabled and named "The Student List Is Hidden Here"; a click or a key
 *   on it changes nothing, the saved preference included, and leaving gives the button and the list back
 *   as the preference says. Under 1024 px its overlay does not open there.
 * - On the Assignments cards the button and the picker work as before.
 * - The calendar keeps no room for the selection bar: selecting and letting go moves nothing, and the
 *   selected bar is never left under the bar (the first bar of the first week; the last bar with every week
 *   open). 1366 × 640 and 1920 × 950, the page's font and a wide one, light and dark.
 * The rules are unit tested in tests/student-list-keep.test.js.
 */
import { test, expect } from '@playwright/test';
import { clickToolbarItem } from './helpers.js';

const SHOTS = process.env.FV_SHOTS || '';
const shot = (page, name) => (SHOTS ? page.screenshot({ path: SHOTS + '/' + name + '.png' }) : null);
const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';
const HERE = 'The Student List Is Hidden Here';

test.use({ viewport: { width: 1366, height: 640 } });

/* Demo Mode, a second class "Block C" with one assessment due today, and the student list saved as
   shown or hidden. Returns the two classes' ids. */
async function demo(page, shown = true) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.waitForFunction(() => {
    var cid = typeof getActiveCourse === 'function' && getActiveCourse();
    return !!cid && getAssessments(cid).length > 0;
  });
  const ids = await page.evaluate(shown => {
    const a = getActiveCourse();
    const b = createCourse({ name: 'Block C', gradeLevel: '8' }).id;
    const today = courseToday(b);
    saveAssessments(b, [
      { ...getAssessments(a)[0], id: 'blockc-1', title: 'Block C Lab', date: today, dueDate: today },
    ]);
    saveViewPref('gb-sidebar-vis', String(shown));
    return { a, b };
  }, shown);
  await page.goto('/assignments');
  await expect(page.locator('#main .assess-card').first()).toBeVisible();
  return ids;
}

const views = {
  calendar: {
    open: page => clickToolbarItem(page, 'more', '[data-acal="open"]'),
    root: '#main .acal-page',
    close: '.atb-end > [data-acal="close"]',
  },
  'Bulk Edit': {
    open: page => clickToolbarItem(page, 'more', '[data-alv-view="list"]'),
    root: '#main .alv-page',
    close: '.atb-end [data-alv-view="cards"]',
  },
};

const button = page => page.locator('#app-dock [data-action="toggleSidebar"]');
const picker = page => page.locator('.assess-toolbar .assess-course-select');
const pref = page => page.evaluate(() => getViewPref('gb-sidebar-vis'));

for (const [name, view] of Object.entries(views)) {
  for (const shown of [true, false]) {
    test(`${name}, the list saved as ${shown ? 'shown' : 'hidden'}: the class picker shows and switches class in the view; the sidebar button does nothing`, async ({
      page,
    }) => {
      const errors = [];
      page.on('pageerror', e => errors.push(String(e)));
      const { a, b } = await demo(page, shown);
      // On the cards, as before: the picker only while the list is hidden.
      await expect(picker(page)).toBeVisible({ visible: !shown });
      await expect(page.locator('#sidebar-mount #gb-sidebar')).toBeVisible({ visible: shown });

      await view.open(page);
      await expect(page.locator(view.root)).toBeVisible();
      await expect(page.locator('#sidebar-mount')).toBeHidden();
      await expect(picker(page)).toBeVisible();
      await expect(button(page)).toHaveAttribute('aria-disabled', 'true');
      await expect(button(page)).toHaveAttribute('title', HERE);
      await expect(button(page)).toHaveAccessibleName(HERE);
      await expect(button(page)).not.toHaveAttribute('disabled', /.*/);
      // Dimmed, in its place.
      const place = await button(page).boundingBox();
      expect(Number(await button(page).evaluate(el => getComputedStyle(el).opacity))).toBeLessThan(0.6);

      // A click, Enter and Space change nothing.
      await button(page).click({ force: true });
      await button(page).focus();
      await page.keyboard.press('Enter');
      await page.keyboard.press('Space');
      await expect(page.locator('#page-layout')).not.toHaveClass(/sidebar-sliding|sidebar-overlay/);
      expect(await page.locator('#page-layout').evaluate(el => el.classList.contains('sidebar-hidden'))).toBe(!shown);
      expect(await pref(page)).toBe(String(shown));
      await expect(picker(page)).toBeVisible();
      expect(await button(page).boundingBox()).toEqual(place);

      // Switching class stays in the view; the calendar on the month it showed, its Undo list cleared.
      let month = null;
      if (name === 'calendar') {
        await page.locator('.acal-week').nth(1).locator('.acal-bar').first().click();
        await page.locator('.acal-hdl[data-acal-hdl="d"]').first().focus();
        await page.keyboard.press('ArrowRight');
        await expect(page.locator('.acal-undo')).toBeVisible();
        await page.locator('[data-acal="next"]').click();
        month = await page.locator('.acal-month').textContent();
        await expect(page.locator('.acal-undo')).toBeVisible();
      }
      await picker(page).selectOption(b);
      await expect(picker(page)).toHaveValue(b);
      await expect(page.locator(view.root)).toBeVisible();
      if (name === 'calendar') {
        await expect(page.locator('.acal-month')).toHaveText(month);
        await expect(page.locator('.acal-undo')).toHaveCount(0);
        expect(await page.evaluate(() => AssignCalendarEdit.history())).toBeFalsy();
      } else await expect(page.locator('.alv tr[data-alv-row]')).toHaveCount(1);
      await expect(picker(page)).toBeVisible();
      await expect(button(page)).toHaveAttribute('aria-disabled', 'true');
      await picker(page).selectOption(a);
      await expect(page.locator(view.root)).toBeVisible();
      if (name === 'calendar') await expect(page.locator('.acal-undo')).toHaveCount(0);
      expect(await page.evaluate(() => getActiveCourse())).toBe(a);

      // Leaving gives the button and the list back as the preference says.
      await page.locator(view.close).click();
      await expect(page.locator(view.root)).toHaveCount(0);
      await expect(button(page)).not.toHaveAttribute('aria-disabled', /.*/);
      await expect(button(page)).toHaveAttribute('title', 'Toggle Sidebar');
      await expect(button(page)).toHaveAccessibleName('Toggle Sidebar');
      await expect(page.locator('#sidebar-mount #gb-sidebar')).toBeVisible({ visible: shown });
      await expect(picker(page)).toBeVisible({ visible: !shown });
      expect(await pref(page)).toBe(String(shown));
      expect(errors).toEqual([]);
    });
  }
}

test('on the cards the sidebar button and the picker work as before', async ({ page }) => {
  await demo(page, true);
  await expect(button(page)).not.toHaveAttribute('aria-disabled', /.*/);
  await expect(picker(page)).toBeHidden();
  await button(page).click();
  await expect.poll(() => pref(page)).toBe('false');
  await expect(page.locator('#page-layout')).toHaveClass(/sidebar-hidden/);
  await expect(picker(page)).toBeVisible();
  await button(page).click();
  await expect.poll(() => pref(page)).toBe('true');
  await expect(page.locator('#sidebar-mount #gb-sidebar')).toBeVisible();
  await expect(picker(page)).toBeHidden();
});

test('a page left from the calendar gets the button back; the calendar loaded fresh has it dimmed', async ({
  page,
}) => {
  await demo(page, true);
  await views.calendar.open(page);
  await expect(button(page)).toHaveAttribute('aria-disabled', 'true');
  await page.locator('.tb-seg a', { hasText: 'Observations' }).click();
  await expect(page).toHaveURL(/observations/);
  await expect(button(page)).not.toHaveAttribute('aria-disabled', /.*/);
  await expect(button(page)).toHaveAccessibleName('Toggle Sidebar');
  await page.goto('/assignments');
  await expect(page.locator('#main .acal-page')).toBeVisible();
  await expect(button(page)).toHaveAttribute('aria-disabled', 'true');
  await expect(picker(page)).toBeVisible();
});

test('under 1024 px the overlay opens on the cards, not in the calendar', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 700 });
  await demo(page, true);
  await button(page).click();
  await expect(page.locator('#page-layout')).toHaveClass(/sidebar-overlay/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#page-layout')).not.toHaveClass(/sidebar-overlay/);
  await views.calendar.open(page);
  await expect(picker(page)).toBeVisible();
  await button(page).click({ force: true });
  await button(page).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#page-layout')).not.toHaveClass(/sidebar-overlay/);
  await expect(page.locator('#sidebar-mount')).toBeHidden();
  expect(await pref(page)).toBe('true');
});

/* ── The selection bar over the grid ─────────────────────── */

async function geometry(page) {
  return page.evaluate(() => {
    const main = document.getElementById('main');
    const r = sel => {
      const el = document.querySelector(sel);
      return el ? el.getBoundingClientRect().toJSON() : null;
    };
    return { scroll: main.scrollTop, grid: r('.acal'), top: r('.acal-top'), sel: r('.acal-selbar') };
  });
}
/* The selected bar's pieces: none under the selection bar, each inside #main's window. */
const hidden = page =>
  page.evaluate(() => {
    const main = document.getElementById('main').getBoundingClientRect();
    const sb = document.querySelector('.acal-selbar');
    const cover = sb ? sb.getBoundingClientRect() : null;
    return Array.from(document.querySelectorAll('.acal-piece.is-sel'))
      .map(el => el.getBoundingClientRect())
      .filter(r => r.top >= main.top && r.bottom <= main.bottom + 1)
      .filter(r => cover && r.top < cover.bottom - 0.5 && r.bottom > cover.top + 0.5).length;
  });
const inView = page =>
  page.evaluate(() => {
    const main = document.getElementById('main').getBoundingClientRect();
    return Array.from(document.querySelectorAll('.acal-piece.is-sel')).some(el => {
      const r = el.getBoundingClientRect();
      return r.top >= main.top && r.bottom <= main.bottom + 1;
    });
  });

/* The selectors whose element is not the one found at its own centre: something lies over it. */
const covered = (page, sel) =>
  page.evaluate(
    sel =>
      Array.from(document.querySelectorAll(sel))
        .filter(el => {
          const r = el.getBoundingClientRect();
          return !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        })
        .map(el => el.textContent.trim() || el.getAttribute('aria-label')),
    sel,
  );
const MONTH_BAR =
  '.acal-top [data-acal="prev"], .acal-top [data-acal="next"], .acal-top [data-acal="today"], .acal-month';
// The first week's day numbers: the week right after the weekday names.
const FIRST_NUMBERS = '.acal-head + .acal-week .acal-n';

for (const [w, h] of [
  [1366, 640],
  [1920, 950],
]) {
  for (const wide of [false, true]) {
    for (const colorScheme of ['light', 'dark']) {
      test(`${w} × ${h}${wide ? ', a wide font' : ''}, ${colorScheme}: no room kept for the selection bar; selecting and letting go move nothing; the selected bar stays in sight`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: w, height: h });
        await page.emulateMedia({ colorScheme });
        await demo(page, true);
        if (wide) await page.addStyleTag({ content: WIDE });
        await views.calendar.open(page);
        await expect(page.locator('#main .acal-page')).toBeVisible();
        await shot(page, `selbar-${w}-${wide ? 'wide' : 'page'}-${colorScheme}-none`);

        // No band: the grid sits the month bar's own gap below it.
        const g0 = await geometry(page);
        expect(g0.sel).toBeNull();
        expect(g0.grid.top - g0.top.bottom).toBeLessThanOrEqual(12.5);

        // A bar in the second week: the grid does not move, and the bar is not under the selection bar.
        const second = page.locator('.acal-week').nth(1).locator('.acal-bar').first();
        await second.click();
        await expect(page.locator('.acal-selbar')).toBeVisible();
        const g1 = await geometry(page);
        expect(g1.grid.top + g1.scroll).toBe(g0.grid.top + g0.scroll);
        expect(await hidden(page)).toBe(0);
        expect(await inView(page)).toBe(true);
        // It lies over the weekday names, under the month bar: the first week's day numbers (today's
        // marker with them) and the month's buttons stay in sight.
        expect(g1.sel.top).toBeGreaterThanOrEqual(g1.top.bottom);
        expect(await covered(page, FIRST_NUMBERS)).toEqual([]);
        expect(await covered(page, '.acal-day.is-today .acal-n')).toEqual([]);
        const numbersTop = await page
          .locator(FIRST_NUMBERS)
          .evaluateAll(els => (els.length === 7 ? Math.min(...els.map(el => el.getBoundingClientRect().top)) : 0));
        expect(g1.sel.bottom).toBeLessThanOrEqual(numbersTop);
        expect(await covered(page, MONTH_BAR)).toEqual([]);
        await page.keyboard.press('Escape');
        await expect(page.locator('.acal-selbar')).toHaveCount(0);
        const g2 = await geometry(page);
        expect(g2.grid.top).toBe(g1.grid.top);
        expect(g2.scroll).toBe(g1.scroll);

        // The first bar of the first week, from the top.
        await page.evaluate(() => (document.getElementById('main').scrollTop = 0));
        await page.locator('.acal-week').first().locator('.acal-bar').first().click();
        await expect(page.locator('.acal-selbar')).toBeVisible();
        await expect.poll(() => hidden(page)).toBe(0);
        expect(await inView(page)).toBe(true);
        const g3 = await geometry(page);
        expect(g3.grid.top + g3.scroll).toBe(g0.grid.top + g0.scroll);
        expect(await covered(page, FIRST_NUMBERS)).toEqual([]);
        expect(await covered(page, MONTH_BAR)).toEqual([]);
        await shot(page, `selbar-${w}-${wide ? 'wide' : 'page'}-${colorScheme}-first`);
        // Let go on an empty day in sight: nothing moves.
        await page
          .locator('.acal-week')
          .nth(1)
          .locator('.acal-day')
          .first()
          .click({ position: { x: 4, y: 4 } });
        await expect(page.locator('.acal-selbar')).toHaveCount(0);
        const g4 = await geometry(page);
        expect(g4.scroll).toBe(g3.scroll);
        expect(g4.grid.top).toBe(g3.grid.top);

        // Every week open, the last bar.
        while (await page.locator('.acal-more[aria-expanded="false"]').count())
          await page.locator('.acal-more[aria-expanded="false"]').first().click();
        const last = page.locator('.acal-bar').last();
        await last.scrollIntoViewIfNeeded();
        await last.click();
        await expect(page.locator('.acal-selbar')).toBeVisible();
        await expect.poll(() => hidden(page)).toBe(0);
        expect(await inView(page)).toBe(true);
        const under = await page.locator('#page-toolbar-mount').evaluate(el => el.getBoundingClientRect().bottom);
        const sb = await page.locator('.acal-selbar').boundingBox();
        expect(sb.y).toBeGreaterThanOrEqual(under);
        expect(sb.y + sb.height).toBeLessThanOrEqual(h);
        const g5 = await geometry(page);
        await page.keyboard.press('Escape');
        await expect(page.locator('.acal-selbar')).toHaveCount(0);
        const g6 = await geometry(page);
        expect(g6.scroll).toBe(g5.scroll);
        expect(g6.grid.top).toBe(g5.grid.top);
      });
    }
  }
}

/* Scrolled down, a bar at the top of the window: the selection bar sticks over it, and the page scrolls up
   until the bar shows below it. Also with motion on (a smooth scroll) and the CPU slowed six times. */
for (const [wide, motion] of [
  [false, false],
  [true, false],
  [false, true],
])
  test(`a bar under the stuck selection bar comes down from under it${wide ? ' (a wide font)' : ''}${motion ? ' (motion on, CPU slowed)' : ''}`, async ({
    page,
  }) => {
    await demo(page, true);
    if (wide) await page.addStyleTag({ content: WIDE });
    await views.calendar.open(page);
    if (motion) {
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    }
    const bar = page.locator('.acal-week').nth(2).locator('.acal-bar').first();
    // Its top 20 px below the top of the window.
    await page.evaluate(() => {
      const main = document.getElementById('main');
      const b = document.querySelectorAll('.acal-week')[2].querySelector('.acal-bar').getBoundingClientRect();
      main.scrollTop += b.top - main.getBoundingClientRect().top - 20;
    });
    const g0 = await geometry(page);
    expect(g0.scroll).toBeGreaterThan(100);
    await bar.click();
    await expect(page.locator('.acal-selbar')).toBeVisible();
    await expect.poll(() => hidden(page)).toBe(0);
    // The scroll has ended: the same over two frames.
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const main = document.getElementById('main');
          const a = main.scrollTop;
          await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
          return main.scrollTop === a;
        }),
      )
      .toBe(true);
    expect(await inView(page)).toBe(true);
    const g1 = await geometry(page);
    expect(g1.scroll).toBeLessThan(g0.scroll);
    // Still stuck where it sticks under the top bar, no higher.
    const top = await page.locator('#main').evaluate(el => el.getBoundingClientRect().top);
    expect(Math.round(g1.sel.top - top)).toBe(8);
    await page.keyboard.press('Escape');
    await expect(page.locator('.acal-selbar')).toHaveCount(0);
    expect((await geometry(page)).scroll).toBe(g1.scroll);
  });

/* A narrow window and a wide font: the selection bar takes two lines and would cover the first week's top
   bar, which no scroll can bring out (the bar is at the very top of the month). It is lifted over the
   month's buttons instead, and nothing below it moves. CPU slowed six times, motion on. */
test('under a CPU slowed six times, two lines: the first bar of the month is not covered; letting go moves nothing', async ({
  page,
}) => {
  await demo(page, true);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addStyleTag({ content: WIDE });
  await page.setViewportSize({ width: 960, height: 640 });
  await views.calendar.open(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  const g0 = await geometry(page);
  await page.locator('.acal-week').first().locator('.acal-bar').first().click();
  await expect(page.locator('.acal-selbar')).toBeVisible();
  await expect.poll(() => hidden(page)).toBe(0);
  expect(await inView(page)).toBe(true);
  const g1 = await geometry(page);
  expect(g1.sel.height).toBeGreaterThan(60);
  await expect(page.locator('.acal-sel-slot')).toHaveClass(/is-lifted/);
  expect(g1.scroll).toBe(g0.scroll);
  expect(g1.grid.top).toBe(g0.grid.top);
  // Never above where it sticks.
  const top = await page.locator('#main').evaluate(el => el.getBoundingClientRect().top);
  expect(g1.sel.top).toBeGreaterThanOrEqual(top + 8);
  await shot(page, 'selbar-960-wide-lifted');
  // Scrolled down it sticks at the same place, with no jump on the way.
  const tops = await page.evaluate(async () => {
    const main = document.getElementById('main');
    const out = [];
    for (let y = 0; y <= 120; y += 10) {
      main.scrollTop = y;
      await new Promise(r => requestAnimationFrame(r));
      out.push(document.querySelector('.acal-selbar').getBoundingClientRect().top);
    }
    main.scrollTop = 0;
    return out;
  });
  for (let i = 1; i < tops.length; i++) {
    expect(tops[i]).toBeLessThanOrEqual(tops[i - 1] + 0.5);
    expect(tops[i - 1] - tops[i]).toBeLessThanOrEqual(10.5);
  }
  await page.keyboard.press('Escape');
  await expect(page.locator('.acal-selbar')).toHaveCount(0);
  const g2 = await geometry(page);
  expect(g2.scroll).toBe(0);
  expect(g2.grid.top).toBe(g1.grid.top);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
});

/* 1024 px, a wide font: the first bar of the month selected lifts the two-line selection bar over the
   month's buttons. Its due date moved a day with the keyboard sorts it lower in the week: the lift is worked
   out again, so Undo, the line naming the change and the month's buttons are in sight and take clicks. */
test('the lift is worked out again after a change: Undo and the month’s buttons come back', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 700 });
  await demo(page, true);
  await page.addStyleTag({ content: WIDE });
  await views.calendar.open(page);
  const first = page.locator('.acal-week').first().locator('.acal-bar').first();
  const aid = await first.getAttribute('data-aid');
  await first.click();
  await expect(page.locator('.acal-sel-slot')).toHaveClass(/is-lifted/);
  await expect.poll(() => hidden(page)).toBe(0);
  expect((await covered(page, MONTH_BAR)).length).toBeGreaterThan(0);
  await page.locator('.acal-piece.is-sel .acal-hdl[data-acal-hdl="d"]').first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.acal-undo')).toBeVisible();
  // Still selected, no longer at the top of the month.
  await expect(page.locator('.acal-piece.is-sel').first()).toBeVisible();
  expect(await page.locator('.acal-week').first().locator('.acal-bar').first().getAttribute('data-aid')).not.toBe(aid);
  await expect.poll(() => hidden(page)).toBe(0);
  // (On two lines it still covers the first week's numbers: only the weekday names' height is free.)
  expect(await covered(page, MONTH_BAR + ', .acal-undo, .acal-said')).toEqual([]);
  // Undo takes a click.
  await page.locator('.acal-undo').click();
  await expect(page.locator('.acal-undo')).toHaveCount(0);
});

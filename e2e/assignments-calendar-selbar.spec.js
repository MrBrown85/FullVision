/**
 * The Assignments calendar's selected piece: its fields (title, Assigned, Due, Late Work, the Until day,
 * Open) sit in the month's own bar, after Today, where the line naming the last change sits with nothing
 * selected (Colin, Dec 2: no clipping, and no grey gap when not in use; teacher/assign-calendar-selbar.js).
 *
 * - 1366 × 640, 1536 × 740 and 1920 × 950, the page's font and a wide one, light and dark: nothing lies
 *   over the grid, nothing is kept for the fields, and in the page's font selecting, a change (Undo then
 *   showing as an icon) and letting go never move the grid or the month's bar. In the wide font, where the
 *   fields do not fit on the row, they take a line of their own lined up with the month's name, and the
 *   grid comes back when let go.
 * - While selected, Undo is an icon named Undo whose title is the line; let go, the line and Undo show.
 * - The keyboard: Tab from Today reaches Undo and the fields; Escape lets go and gives focus to the bar.
 * - Late Work's menu opens from the month's bar over the grid and takes a click.
 * - Selecting and letting go of each bar in Demo Mode leaves every bar's row and week and every
 *   "+ N More" count as they were (rows are packed as if nothing were selected); a short bar's name ends
 *   in an ellipsis, whole in its title and name.
 * - Scrolled down, the month's bar sticks under the top bar while a bar is selected; a bar picked under
 *   it is scrolled out from under it (motion on and the CPU slowed six times too); another part of the
 *   same bar under it, the part clicked in sight, scrolls nothing.
 * - A narrow window in a wide font: the first bar of the month selected, the grid moves down for the
 *   fields' line and the bar is not covered; let go, it moves back (CPU slowed six times).
 */
import { test, expect } from '@playwright/test';
import { openView } from './helpers.js';
import { appBooted } from './app-booted.js';

const SHOTS = process.env.FV_SHOTS || '';
const shot = (page, name) => (SHOTS ? page.screenshot({ path: SHOTS + '/' + name + '.png' }) : null);
const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

/* Demo Mode with "Ecosystems Field Report and Poster" assigned the Saturday of the month's first week,
   due the Monday after, Late Work until 12 days later: the longest set of fields (a long title, Late Work
   and its Until day). */
async function demo(page) {
  // A fixed day, Friday 4 Dec 2026, before the pieces below: Demo Mode's dates and the calendar are built
  // around today, so on other days a piece is past (no handles to drag) or one day wide at the week's edge
  // (a draft's name cut where on other days it is not). The real date never decides this spec.
  await page.clock.setFixedTime(new Date('2026-12-04T12:00:00'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => {
    var cid = typeof getActiveCourse === 'function' && getActiveCourse();
    return !!cid && getAssessments(cid).length > 0;
  });
  await page.evaluate(() => {
    const cid = getActiveCourse();
    const L = AssignCalendarLayout;
    const due = L.monthGrid(courseToday(cid).slice(0, 7)).start + 8;
    const list = getAssessments(cid);
    saveAssessments(
      cid,
      list.concat([
        {
          ...list[0],
          id: 'e2e-long',
          title: 'Ecosystems Field Report and Poster',
          date: L.isoOf(due - 2),
          dueDate: L.isoOf(due),
        },
      ]),
    );
    saveAssessmentStudentWork(cid, 'e2e-long', {
      students_send: 'photos',
      after_due: 'until',
      accept_until: L.isoOf(due + 12),
    });
  });
  await page.goto('/assignments');
  await openView(page, 'calendar');
  await expect(page.locator('#main .acal-page')).toBeVisible();
}

const box = (page, sel) =>
  page.evaluate(sel => {
    const el = document.querySelector(sel);
    return el ? el.getBoundingClientRect().toJSON() : null;
  }, sel);

/* What lies over the grid: points along its top edge, its weekday names and the first week's day
   numbers that are not the grid's own. */
const overGrid = page =>
  page.evaluate(() => {
    const grid = document.querySelector('.acal');
    const g = grid.getBoundingClientRect();
    const main = document.getElementById('main').getBoundingClientRect();
    const out = [];
    const check = (x, y, what) => {
      if (y < main.top || y > main.bottom) return;
      const at = document.elementFromPoint(x, y);
      if (!at || !grid.contains(at)) out.push(what + ' at ' + Math.round(x) + ',' + Math.round(y));
    };
    for (let x = g.left + 24; x < g.right - 24; x += 60) check(x, g.top + 3, 'the top edge');
    document.querySelectorAll('.acal-dn, .acal-head + .acal-week .acal-n').forEach(el => {
      const r = el.getBoundingClientRect();
      check(r.left + r.width / 2, r.top + r.height / 2, el.textContent.trim());
    });
    // Nothing in the month's bar reaches below its own foot.
    const top = document.querySelector('.acal-top').getBoundingClientRect();
    document.querySelectorAll('.acal-top *').forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.width && r.bottom > top.bottom + 0.5 && !el.closest('[hidden]')) out.push('below the bar: ' + el.className);
    });
    return out;
  });

/* The month's bar's controls: each one's row (its top) and left edge. */
const rows = page =>
  page.evaluate(() => {
    const at = sel => {
      const r = document.querySelector(sel).getBoundingClientRect();
      return { top: Math.round(r.top), left: Math.round(r.left), bottom: Math.round(r.bottom) };
    };
    return { month: at('.acal-month'), today: at('[data-acal="today"]'), fields: at('.acal-selbar') };
  });

const dayAfter = (page, iso) =>
  page.evaluate(iso => AssignCalendarLayout.isoOf(AssignCalendarLayout.dayOf(iso) + 1), iso);

const sideways = page =>
  page.evaluate(() => {
    const main = document.getElementById('main');
    return document.scrollingElement.scrollWidth - innerWidth + (main.scrollWidth - main.clientWidth);
  });

for (const [w, h] of [
  [1366, 640],
  [1536, 740],
  [1920, 950],
]) {
  for (const wide of [false, true]) {
    for (const colorScheme of ['light', 'dark']) {
      test(`${w} × ${h}${wide ? ', a wide font' : ''}, ${colorScheme}: the fields sit in the month's bar; nothing lies over the grid${wide ? '' : ' and nothing moves'}`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: w, height: h });
        await page.emulateMedia({ colorScheme });
        await demo(page);
        if (wide) await page.addStyleTag({ content: WIDE });
        // Every week open, so the piece shows wherever the sample class fills a week.
        while (await page.locator('.acal-more[aria-expanded="false"]').count())
          await page.locator('.acal-more[aria-expanded="false"]').first().click();
        await page.evaluate(() => (document.getElementById('main').scrollTop = 0));
        const grid0 = await box(page, '.acal');
        const top0 = await box(page, '.acal-top');
        expect(grid0.top - top0.bottom).toBeLessThanOrEqual(12.5);
        await expect(page.locator('.acal-selbar')).toHaveCount(0);
        expect(await overGrid(page)).toEqual([]);
        await shot(page, `selbar-${w}-${wide ? 'wide' : 'page'}-${colorScheme}-none`);

        const bar = page.locator('.acal-bar[data-aid="e2e-long"]').first();
        await bar.click();
        await expect(page.locator('.acal-top.is-sel > .acal-selbar .acal-sel-late')).toBeVisible();
        expect(await overGrid(page)).toEqual([]);
        expect(await sideways(page)).toBe(0);
        // A change, typed (a handle focused far down the month would scroll it): Undo shows, as an icon.
        const due = page.locator('.acal-selbar [data-acal-day="d"]');
        await due.fill(await dayAfter(page, await due.inputValue()));
        await due.blur();
        await expect(page.locator('.acal-top > .acal-undo')).toHaveAccessibleName('Undo');
        await expect(page.locator('.acal-top > .acal-undo')).toHaveAttribute('title', /^Set Due for “Ecosystems/);
        await expect(page.locator('.acal-said')).toHaveCount(0);
        expect(await overGrid(page)).toEqual([]);
        expect(await sideways(page)).toBe(0);
        const r = await rows(page);
        if (!wide) {
          // One row: the month's bar and the grid where they were.
          expect(await box(page, '.acal-top')).toEqual(top0);
          expect(await box(page, '.acal')).toEqual(grid0);
          expect(Math.abs(r.fields.top - r.today.top)).toBeLessThanOrEqual(1);
        } else if (r.fields.top > r.today.bottom) {
          // Wrapped: the fields on a line of their own, lined up with the month's name.
          expect(Math.abs(r.fields.left - r.month.left)).toBeLessThanOrEqual(1);
          const kids = await page
            .locator('.acal-selbar > *')
            .evaluateAll(els => els.map(el => Math.round(el.getBoundingClientRect().top)));
          expect(Math.max(...kids) - Math.min(...kids)).toBeLessThanOrEqual(8);
        }
        await shot(page, `selbar-${w}-${wide ? 'wide' : 'page'}-${colorScheme}-selected`);

        // Let go: the line and Undo show again, the grid is back where it was, focus on the bar.
        await page.locator('.acal-bar[data-aid="e2e-long"]').first().focus();
        await page.keyboard.press('Escape');
        await expect(page.locator('.acal-selbar')).toHaveCount(0);
        await expect(page.locator('.acal-said')).toHaveText(/^Set Due for “Ecosystems/);
        await expect(page.locator('.acal-top > .acal-undo')).toHaveText('Undo');
        await expect(page.locator('.acal-bar[data-aid="e2e-long"]').first()).toBeFocused();
        expect(await box(page, '.acal')).toEqual(grid0);
        expect(await overGrid(page)).toEqual([]);
      });
    }
  }
}

test('the keyboard: Tab from Today reaches Undo and the fields; Escape lets go and gives focus back to the bar', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 640 });
  await demo(page);
  const bar = page.locator('.acal-bar[data-aid="e2e-long"]').first();
  await bar.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.acal-selbar')).toBeVisible();
  await page.locator('.acal-piece.is-sel .acal-hdl[data-acal-hdl="d"]').first().focus();
  await page.keyboard.press('ArrowRight');
  await page.locator('[data-acal="today"]').focus();
  // (A date field takes a Tab for each of its parts.)
  const order = [];
  for (let i = 0; i < 12 && order.length < 4; i++) {
    await page.keyboard.press('Tab');
    const at = await page.evaluate(() => {
      const a = document.activeElement;
      return a.dataset.acalF || a.getAttribute('aria-label') || a.tagName;
    });
    if (order[order.length - 1] !== at) order.push(at);
  }
  expect(order).toEqual(['undo', 'sel:a', 'sel:d', 'sel:late']);
  // A day typed in Due saves, and the line names it.
  const due = page.locator('.acal-selbar [data-acal-day="d"]');
  const next = await dayAfter(page, await due.inputValue());
  await due.fill(next);
  await due.blur();
  await expect(page.locator('.acal-undo')).toHaveAttribute('title', /^Set Due for/);
  expect(await page.evaluate(() => getAssessments(getActiveCourse()).find(a => a.id === 'e2e-long').dueDate)).toBe(
    next,
  );
  // The live region said it.
  await expect(page.locator('#acal-live')).toHaveText(/Set Due for/);
  // Undo with more to undo keeps focus on Undo; the last one gives it to the bar it changed, not Today.
  await page.locator('.acal-top > .acal-undo').click();
  await expect(page.locator('.acal-top > .acal-undo')).toBeFocused();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.locator('.acal-undo')).toHaveCount(0);
  await expect(page.locator('.acal-bar[data-aid="e2e-long"]').first()).toBeFocused();
  // Escape from a field lets go and gives focus back to the bar.
  await page.locator('.acal-selbar [data-acal-open]').focus();
  await page.keyboard.press('Escape');
  await expect(page.locator('.acal-selbar')).toHaveCount(0);
  await expect(page.locator('.acal-bar[data-aid="e2e-long"]').first()).toBeFocused();
});

test('Late Work’s menu opens from the month’s bar over the grid and takes a click', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 640 });
  await demo(page);
  await page.locator('.acal-bar[data-aid="e2e-long"]').first().click();
  await page.locator('.acal-sel-late').click();
  const menu = page.locator('.acal-sel-menu');
  await expect(menu).toBeVisible();
  const no = menu.locator('[data-acal-late="stop"]');
  const free = await no.evaluate(el => {
    const r = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) && r.bottom <= innerHeight;
  });
  expect(free).toBe(true);
  await no.click();
  await expect(page.locator('.acal-undo')).toHaveAttribute(
    'title',
    'Set Late Work for “Ecosystems Field Report and Poster” to No.',
  );
  expect(await page.evaluate(() => getAssessmentStudentWork(getActiveCourse(), 'e2e-long').after_due)).toBe('stop');
});

/* Scrolled down, a bar 20 px below the top of the window selected: the month's bar sticks under the top
   bar and the page scrolls just enough to bring the bar out from under it. */
for (const [wide, motion] of [
  [false, false],
  [true, false],
  [false, true],
])
  test(`scrolled down, the month's bar sticks while selected and a bar under it comes out${wide ? ' (a wide font)' : ''}${motion ? ' (motion on, CPU slowed)' : ''}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1366, height: 640 });
    await demo(page);
    if (wide) await page.addStyleTag({ content: WIDE });
    if (motion) {
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    }
    await page.evaluate(() => {
      const main = document.getElementById('main');
      const b = document.querySelectorAll('.acal-week')[2].querySelector('.acal-bar').getBoundingClientRect();
      main.scrollTop += b.top - main.getBoundingClientRect().top - 20;
    });
    const scroll0 = await page.locator('#main').evaluate(el => el.scrollTop);
    expect(scroll0).toBeGreaterThan(100);
    await page.locator('.acal-week').nth(2).locator('.acal-bar').first().click();
    await expect(page.locator('.acal-selbar')).toBeVisible();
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
    const got = await page.evaluate(() => {
      const main = document.getElementById('main');
      const m = main.getBoundingClientRect();
      const top = document.querySelector('.acal-top').getBoundingClientRect();
      const under = Array.from(document.querySelectorAll('.acal-piece.is-sel'))
        .map(el => el.getBoundingClientRect())
        .filter(r => r.bottom > m.top && r.top < top.bottom).length;
      const seen = Array.from(document.querySelectorAll('.acal-piece.is-sel')).some(el => {
        const r = el.getBoundingClientRect();
        return r.top >= top.bottom && r.bottom <= m.bottom;
      });
      return { stuck: Math.round(top.top - m.top), under, seen, scroll: main.scrollTop };
    });
    expect(got.stuck).toBe(8);
    expect(got.under).toBe(0);
    expect(got.seen).toBe(true);
    expect(got.scroll).toBeLessThan(scroll0);
    // Let go: the bar no longer sticks, nothing scrolls.
    await page.keyboard.press('Escape');
    await expect(page.locator('.acal-selbar')).toHaveCount(0);
    expect(await page.locator('#main').evaluate(el => el.scrollTop)).toBe(got.scroll);
    expect(await page.locator('.acal-top').evaluate(el => getComputedStyle(el).position)).toBe('static');
  });

/* A narrow window and a wide font, the CPU slowed six times: the fields take a second line, so the grid
   moves down while the first bar of the month is selected; the bar is not covered, and letting go puts
   the grid back. */
test('a narrow window, a wide font: the fields take a line of their own; letting go puts the grid back', async ({
  page,
}) => {
  await page.setViewportSize({ width: 960, height: 640 });
  await demo(page);
  await page.addStyleTag({ content: WIDE });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  const grid0 = await box(page, '.acal');
  await page.locator('.acal-week').first().locator('.acal-bar').first().click();
  await expect(page.locator('.acal-selbar')).toBeVisible();
  const r = await rows(page);
  expect(r.fields.top).toBeGreaterThan(r.today.bottom);
  expect(Math.abs(r.fields.left - r.month.left)).toBeLessThanOrEqual(1);
  expect(await overGrid(page)).toEqual([]);
  expect(await sideways(page)).toBe(0);
  const sel = await box(page, '.acal-piece.is-sel');
  const top = await box(page, '.acal-top');
  expect(sel.top).toBeGreaterThanOrEqual(top.bottom);
  await shot(page, 'selbar-960-wide-two-lines');
  await page.keyboard.press('Escape');
  await expect(page.locator('.acal-selbar')).toHaveCount(0);
  expect(await box(page, '.acal')).toEqual(grid0);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
});

/* Every bar's place in the month as drawn: each week's pieces (id, row and days) and its "+ N More". */
const layout = page =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll('.acal-week')).map(w => ({
      pieces: Array.from(w.querySelectorAll('.acal-piece'))
        .map(p => p.dataset.aid + ' ' + /grid-column:[^;]+;grid-row:\d+/.exec(p.getAttribute('style'))[0])
        .sort(),
      more: (w.querySelector('.acal-more') || {}).textContent || '',
    })),
  );

for (const wide of [false, true])
  test(`selecting and letting go of each bar moves no bar and no + N More${wide ? ' (a wide font)' : ''}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1366, height: 640 });
    await demo(page);
    if (wide) await page.addStyleTag({ content: WIDE });
    const before = await layout(page);
    // A real click on the bar the review named, Plate Boundaries Explainer, where it is drawn: the sample quizzes the
    // quizCard switch adds can fold it into + N More at 640 tall, and then the first bar drawn is clicked.
    const named = page.locator('.acal-bar:visible', { hasText: 'Plate Boundaries Explainer' });
    await ((await named.count()) ? named.first() : page.locator('.acal-bar:visible').first()).click();
    await expect(page.locator('.acal-selbar')).toBeVisible();
    expect(await layout(page)).toEqual(before);
    await page.keyboard.press('Escape');
    // Then every bar drawn, selected and let go in turn.
    const ids = await page.evaluate(() =>
      Array.from(new Set(Array.from(document.querySelectorAll('.acal-bar')).map(b => b.dataset.aid))),
    );
    expect(ids.length).toBeGreaterThan(5);
    const moved = [];
    for (const id of ids) {
      await page.evaluate(id => document.querySelector('.acal-bar[data-aid="' + CSS.escape(id) + '"]').click(), id);
      await expect(page.locator('.acal-top.is-sel')).toHaveCount(1);
      if (JSON.stringify(await layout(page)) !== JSON.stringify(before)) moved.push(id + ' selected');
      await page.keyboard.press('Escape');
      await expect(page.locator('.acal-top.is-sel')).toHaveCount(0);
      if (JSON.stringify(await layout(page)) !== JSON.stringify(before)) moved.push(id + ' let go');
    }
    expect(moved).toEqual([]);
  });

test('a short bar’s name ends in an ellipsis; its title and name say it whole', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 640 });
  await demo(page);
  const cut = await page.evaluate(() =>
    Array.from(document.querySelectorAll('.acal-name'))
      .filter(n => n.scrollWidth > n.clientWidth + 1)
      .map(n => {
        const bar = n.closest('.acal-bar');
        const s = getComputedStyle(n);
        return {
          ellipsis: s.textOverflow === 'ellipsis' && s.overflow === 'hidden' && s.whiteSpace === 'nowrap',
          whole: bar.title.startsWith(n.textContent) && bar.getAttribute('aria-label').startsWith(n.textContent),
        };
      }),
  );
  expect(cut.length).toBeGreaterThan(0);
  expect(cut.every(c => c.ellipsis && c.whole)).toBe(true);
});

/* A bar across two weeks, its first week's part only just in sight at the top of the window: a click on
   its second week's part, in full sight below the month's bar, scrolls nothing. */
test('a click on a part in sight scrolls nothing, though another part of the bar is under the month’s bar', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 640 });
  await demo(page);
  // The pieces with no due date hidden, so the weeks are short and both parts fit the window.
  await page.locator('[data-acal="undated"]').click();
  while (await page.locator('.acal-more[aria-expanded="false"]').count())
    await page.locator('.acal-more[aria-expanded="false"]').first().click();
  const parts = page.locator('.acal-bar[data-aid="e2e-long"]');
  expect(await parts.count()).toBeGreaterThan(1);
  // The first part 6 px below the top of the window, so the stuck month's bar will lie over it.
  await page.evaluate(() => {
    const main = document.getElementById('main');
    const b = document.querySelector('.acal-bar[data-aid="e2e-long"]').getBoundingClientRect();
    main.scrollTop += b.top - main.getBoundingClientRect().top - 6;
  });
  const second = parts.nth(1);
  const top0 = await page.locator('#main').evaluate(el => el.getBoundingClientRect().top);
  const at = await second.boundingBox();
  expect(at.y).toBeGreaterThan(top0 + 80);
  expect(at.y + at.height).toBeLessThan(640);
  const scroll0 = await page.locator('#main').evaluate(el => el.scrollTop);
  await second.click();
  await expect(page.locator('.acal-selbar')).toBeVisible();
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  expect(await page.locator('#main').evaluate(el => el.scrollTop)).toBe(scroll0);
});

/**
 * The Assignments calendar, slice B1 (teacher/assign-calendar*.js;
 * docs/plans/assignments-calendar-plan.md, section B). Demo Mode, the build
 * flag assignCalendar on: the views' Calendar and Assess, the top bar as it
 * was but for Show (Assess's alone), the student list hidden and back where it was, the month's bar, the
 * six weeks and their bars, "+ N More", the foot's modules remembered, and
 * the fit at 1366 × 640, 1536 × 740 and 1920 × 950 in the page's font and a
 * wide one. The rules themselves are unit tested (tests/assign-calendar.test.js).
 */
import { test, expect } from '@playwright/test';
import { openView } from './helpers.js';
import { findLowContrastText } from './contrast-check.js';
import { appBooted } from './app-booted.js';

const SHOTS = process.env.FV_SHOTS || '';
const shot = (page, name) => (SHOTS ? page.screenshot({ path: SHOTS + '/' + name + '.png' }) : null);

const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

async function demo(page, flag = true) {
  await page.addInitScript(on => {
    try {
      if (on) localStorage.setItem('fv-build-assignCalendar', '1');
      else localStorage.removeItem('fv-build-assignCalendar');
    } catch (e) {
      /* storage blocked */
    }
  }, flag);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => {
    var cid = typeof getActiveCourse === 'function' && getActiveCourse();
    return !!cid && getAssessments(cid).length > 0;
  });
}

async function openCalendar(page) {
  await page.goto('/assignments');
  await openView(page, 'calendar');
  await expect(page.locator('#main .acal-page')).toBeVisible();
}

/* The top bar's controls by their words, Show's options left aside: Show is
   Assess's alone (docs/decisions/2026-12-02-assignments-views-switch.md). */
const barWords = page =>
  page.locator('.assess-toolbar').evaluate(bar =>
    Array.from(bar.querySelectorAll('button, input, select'))
      .filter(el => el.offsetParent !== null && !el.matches('[data-show]'))
      .map(el => (el.getAttribute('aria-label') || el.textContent || el.placeholder || '').trim()),
  );
const showOptions = page => page.locator('.assess-toolbar .atb-show [data-show]');

test.use({ viewport: { width: 1366, height: 640 } });

test('in and out: the top bar stays, the student list hides and comes back where it was', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await demo(page);
  await page.goto('/assignments');
  const roster = page.locator('#sidebar-mount');
  await expect(roster).toBeVisible();
  const before = await barWords(page);
  // Scroll the student list so its place can be checked after.
  const scroller = await page.evaluate(() => {
    const all = Array.from(document.querySelectorAll('#sidebar-mount *')).filter(
      el => el.scrollHeight > el.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(el).overflowY),
    );
    const el = all[0];
    if (!el) return null;
    el.scrollTop = 80;
    el.id = el.id || 'e2e-roster-scroller';
    return '#' + el.id;
  });
  expect(scroller).not.toBeNull();

  // ⋯ leads to no view: the switch does.
  await page.locator('.atb-more-wrap [data-atb="more"]').click();
  await expect(page.locator('.atb-more-wrap .assess-menu-item')).toHaveText(['Expand All', 'Rubrics']);
  await page.keyboard.press('Escape');
  const shows = await showOptions(page).count();
  expect(shows).toBeGreaterThan(1);
  await openView(page, 'calendar');
  await expect(page.locator('#main .acal-page')).toBeVisible();
  await expect(roster).toBeHidden();
  // At 1366 the view button shows (Colin, Dec 2 2026: "Plan for two digits"), named for Calendar, with the keyboard.
  const viewBtn = page.locator('.assess-toolbar .atb-view-btn');
  await expect(viewBtn).toHaveAccessibleName('View: Calendar');
  await expect(viewBtn).toBeFocused();
  await expect(page.locator('.assess-toolbar [data-acal], .assess-toolbar [data-alv-view]')).toHaveCount(0);
  await expect(page.locator('.assess-toolbar')).not.toContainText('Back to List');
  // The class picker shows here, the list (which has its own) being hidden; Show does not; the rest as it was.
  expect(before).not.toContain('Select course');
  // The view button is named for the view shown.
  expect(await barWords(page)).toEqual([
    'Select course',
    ...before.map(w => (w === 'View: Assess' ? 'View: Calendar' : w)),
  ]);
  await expect(showOptions(page)).toHaveCount(0);
  await shot(page, 'calendar-1366');

  await openView(page, 'assess');
  await expect(page.locator('#main .acal-page')).toHaveCount(0);
  await expect(page.locator('#main .assess-card').first()).toBeVisible();
  await expect(roster).toBeVisible();
  expect(await page.locator(scroller).evaluate(el => el.scrollTop)).toBe(80);
  expect(await barWords(page)).toEqual(before);
  await expect(showOptions(page)).toHaveCount(shows);
  expect(errors).toEqual([]);
});

test('the month: today’s month and number, the six weeks, the bars and the months either side', async ({ page }) => {
  await demo(page);
  await openCalendar(page);
  const today = await page.evaluate(() => courseToday(getActiveCourse()));
  const name = await page.evaluate(ym => AssignCalendar.monthName(ym), today.slice(0, 7));
  await expect(page.locator('.acal-month')).toHaveText(name);
  await expect(page.locator('.acal-day.is-today')).toHaveAttribute('data-day', today);
  await expect(page.locator('.acal-week')).toHaveCount(6);
  await expect(page.locator('.acal-dn')).toHaveText([
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ]);
  // Saturday and Sunday are narrow and shaded.
  const widths = await page.locator('.acal-head .acal-dn').evaluateAll(els => els.map(el => el.offsetWidth));
  expect(widths[0]).toBeLessThan(widths[1] / 2);
  expect(widths[6]).toBe(widths[0]);
  // Every button with words has an icon before them.
  await expect(page.locator('[data-acal="today"] svg')).toHaveCount(1);
  for (const sel of ['[data-acal="prev"]', '[data-acal="next"]'])
    await expect(page.locator(sel)).toHaveAttribute('aria-label', /^[A-Z][a-z]+ \d{4}$/);

  // The pieces that cross the month, each a button that opens its form.
  const bar = page.locator('.acal-bar').first();
  await expect(bar).toBeVisible();
  const aid = await bar.getAttribute('data-aid');
  // A click selects it; Open in the bar above the grid opens its form.
  await bar.click();
  await page.locator('.acal-selbar [data-acal-open]').click();
  await expect(page.locator('#new-assess-form')).toBeVisible();
  expect(await page.evaluate(() => document.querySelector('#af-title')?.value)).toBe(
    await page.evaluate(id => getAssessments(getActiveCourse()).find(a => a.id === id).title, aid),
  );
  await page.locator('#new-assess-form [data-action="cancelAssessForm"]').first().click();
  await expect(page.locator('#new-assess-form')).toBeHidden();
  await expect(page.locator('.acal-selbar [data-acal-open]')).toBeFocused();

  await page.locator('[data-acal="next"]').click();
  await expect(page.locator('.acal-month')).not.toHaveText(name);
  await page.locator('[data-acal="today"]').click();
  await expect(page.locator('.acal-month')).toHaveText(name);
});

test('late work: striped to its Until day, on past the last day shown for Yes, Marked Late', async ({ page }) => {
  await demo(page);
  // Two pieces of today's week, one until three days after its due date, one Yes, Marked Late.
  const ids = await page.evaluate(() => {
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
      moduleId: list[0].moduleId,
    });
    saveAssessments(cid, list.concat([add('e2e-until', 'E2E Until', t + 1), add('e2e-keep', 'E2E Keep', t + 1)]));
    saveAssessmentStudentWork(cid, 'e2e-until', {
      students_send: 'photos',
      after_due: 'until',
      accept_until: L.isoOf(t + 4),
    });
    saveAssessmentStudentWork(cid, 'e2e-keep', { students_send: 'photos', after_due: 'keep' });
    return { until: L.isoOf(t + 4), fades: L.isoOf(t + 2) };
  });
  await openCalendar(page);
  // Open every week, so no bar waits behind "+ N More".
  while (await page.locator('.acal-more', { hasText: 'More' }).count())
    await page.locator('.acal-more', { hasText: 'More' }).first().click();
  const until = page.locator('.acal-bar[data-aid="e2e-until"]');
  await expect(until.locator('.acal-late').first()).toBeVisible();
  // Its stripe ends on the Until day: the bar's right edge is that day's.
  const ends = await page.evaluate(day => {
    const bars = Array.from(document.querySelectorAll('.acal-bar[data-aid="e2e-until"]'));
    const last = bars[bars.length - 1].getBoundingClientRect();
    const cell = document.querySelector('.acal-day[data-day="' + day + '"]').getBoundingClientRect();
    return Math.abs(last.right - cell.right);
  }, ids.until);
  expect(ends).toBeLessThan(4);
  await expect(page.locator('.acal-bar[data-aid="e2e-until"].is-end')).toHaveCount(1);
  // Yes, Marked Late: one day of stripe, fading (e2e/assignments-calendar-fade.spec.js);
  // selected, a dashed track on to the last day shown.
  if (await page.locator('.acal-day[data-day="' + ids.fades + '"]').count())
    await expect(page.locator('.acal-bar[data-aid="e2e-keep"] .acal-late.is-fade').first()).toBeAttached();
  await page.locator('.acal-bar[data-aid="e2e-keep"]').first().click();
  // Its late work runs on as a dashed track to the last day shown (its bars and rows as they were).
  const reach = await page.evaluate(() => {
    const tracks = document.querySelectorAll('.acal-track[data-aid="e2e-keep"]');
    const days = document.querySelectorAll('.acal-day');
    return tracks.length
      ? Math.abs(
          tracks[tracks.length - 1].getBoundingClientRect().right - days[days.length - 1].getBoundingClientRect().right,
        )
      : null;
  });
  expect(reach).not.toBeNull();
  expect(reach).toBeLessThan(4);
});

test('the foot: a module hides its bars and is remembered for the class; the key', async ({ page }) => {
  await demo(page);
  await openCalendar(page);
  await expect(page.locator('.acal-key-item')).toHaveText(['No Module', 'Assigned to Due', 'Late Work']);
  const mod = page.locator('.acal-mod').first();
  const mid = await mod.getAttribute('data-acal-mod');
  const inMod = await page.evaluate(
    id =>
      getAssessments(getActiveCourse())
        .filter(a => a.moduleId === id)
        .map(a => a.id),
    mid,
  );
  await mod.click();
  await expect(page.locator('.acal-mod').first()).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.acal-mod').first()).toHaveCSS('text-decoration-line', 'line-through');
  for (const id of inMod) await expect(page.locator('.acal-bar[data-aid="' + id + '"]')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#main .acal-page')).toBeVisible();
  await expect(page.locator('.acal-mod').first()).toHaveAttribute('aria-pressed', 'false');
  await page.locator('.acal-mod').first().click();
  await expect(page.locator('.acal-mod').first()).toHaveAttribute('aria-pressed', 'true');
});

test('"+ N More" opens a week and Show Less closes it', async ({ page }) => {
  await demo(page);
  await openCalendar(page);
  const more = page.locator('.acal-more').first();
  await expect(more).toHaveText(/^\+ \d+ More$/);
  const week = page
    .locator('.acal-week')
    .filter({ has: page.locator('.acal-more') })
    .first();
  const shut = await week.locator('.acal-bar').count();
  await more.click();
  await expect(page.locator('.acal-more').first()).toHaveText('Show Less');
  expect(await week.locator('.acal-bar').count()).toBeGreaterThan(shut);
  await page.locator('.acal-more').first().click();
  await expect(page.locator('.acal-more').first()).toHaveText(/More$/);
});

for (const [w, h] of [
  [1366, 640],
  [1536, 740],
  [1920, 950],
]) {
  for (const wide of [false, true]) {
    test(`fits ${w} × ${h}${wide ? ' in a wide font' : ''}: no sideways scroll, the month bar and the foot on one line`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: w, height: h });
      await demo(page);
      await page.goto('/assignments');
      if (wide) await page.addStyleTag({ content: WIDE });
      await openView(page, 'calendar');
      await expect(page.locator('#main .acal-page')).toBeVisible();
      if (wide)
        expect(
          await page
            .locator('.acal-dn')
            .first()
            .evaluate(el => getComputedStyle(el).fontFamily),
        ).toMatch(/Verdana/);
      const fit = await page.evaluate(() => {
        const main = document.getElementById('main');
        const cal = document.querySelector('.acal').getBoundingClientRect();
        const top = Array.from(document.querySelectorAll('.acal-top > *')).map(el => el.getBoundingClientRect());
        // Words in a fixed box fit it: the day names, the term's end, the module buttons.
        const clipped = Array.from(document.querySelectorAll('.acal-dn, .acal-mod, .acal-key-item, .acal-more'))
          .filter(el => el.scrollWidth > el.clientWidth + 1)
          .map(el => el.textContent);
        return {
          page: document.scrollingElement.scrollWidth - innerWidth,
          main: main.scrollWidth - main.clientWidth,
          right: cal.right <= innerWidth,
          oneLine: top.every(r => Math.abs(r.top + r.height / 2 - (top[0].top + top[0].height / 2)) < 2),
          clipped,
        };
      });
      expect(fit).toEqual({ page: 0, main: 0, right: true, oneLine: true, clipped: [] });
      await shot(page, 'calendar-' + w + (wide ? '-wide' : ''));
    });
  }
}

/* Small text is readable: days outside the month, the bars' titles, the
   foot (e2e/contrast.spec.js's rule), in light and dark mode. */
for (const colorScheme of ['light', 'dark']) {
  test(`text contrast, ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await demo(page);
    await openCalendar(page);
    const failures = await findLowContrastText(page, { skip: ['#sidebar-mount', '.page-toolbar'] });
    expect(failures, JSON.stringify(failures, null, 1)).toEqual([]);
    // The days outside the month are in the secondary colour.
    const out = page.locator('.acal-day.is-out').first();
    expect(await out.evaluate(el => getComputedStyle(el).color)).toBe(
      await page.evaluate(() => {
        const p = document.createElement('span');
        p.style.color = 'var(--text-2)';
        document.body.appendChild(p);
        const c = getComputedStyle(p).color;
        p.remove();
        return c;
      }),
    );
  });
}

/* GitHub's runners are several times slower than a Mac: in and out, a
   month on, a week opened and a module hidden, with the CPU slowed five
   times, land as they do at full speed. */
test('under a CPU slowed five times: in, a month on, + N More, a module, and back', async ({ page }) => {
  await demo(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 5 });
  await openCalendar(page);
  const name = await page.locator('.acal-month').textContent();
  await page.locator('[data-acal="next"]').click();
  await expect(page.locator('.acal-month')).not.toHaveText(name);
  await page.locator('[data-acal="today"]').click();
  await expect(page.locator('.acal-month')).toHaveText(name);
  await page.locator('.acal-more').first().click();
  await expect(page.locator('.acal-more').first()).toHaveText('Show Less');
  await page.locator('.acal-mod').first().click();
  await expect(page.locator('.acal-mod').first()).toHaveAttribute('aria-pressed', 'false');
  await openView(page, 'assess');
  await expect(page.locator('#main .acal-page')).toHaveCount(0);
  await expect(page.locator('#sidebar-mount')).toBeVisible();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
});

/* A bar far down the month, selected, opens its form (Open) in view, under
   the top bar, with the keyboard in its title; Cancel and Save Changes hand
   the keyboard back to Open. */
test('a bar’s form opens in view with the keyboard in it, and the keyboard comes back to Open', async ({ page }) => {
  await demo(page);
  await openCalendar(page);
  while (await page.locator('.acal-more[aria-expanded="false"]').count())
    await page.locator('.acal-more[aria-expanded="false"]').first().click();
  const inView = () =>
    page.evaluate(() => {
      const f = document.getElementById('new-assess-form').getBoundingClientRect();
      const t = document.querySelector('#af-title').getBoundingClientRect();
      const under = document.getElementById('page-toolbar-mount').getBoundingClientRect().bottom;
      return f.top >= under && t.bottom <= innerHeight;
    });
  for (const how of ['cancelAssessForm', 'saveEditAssess']) {
    const last = page.locator('.acal-bar').last();
    await last.scrollIntoViewIfNeeded();
    await last.click();
    await page.locator('.acal-selbar [data-acal-open]').click();
    await expect(page.locator('#af-title')).toBeFocused();
    expect(await inView()).toBe(true);
    await page
      .locator('#new-assess-form [data-action="' + how + '"]')
      .first()
      .click();
    await expect(page.locator('#new-assess-form')).toBeHidden();
    await expect(page.locator('.acal-selbar [data-acal-open]')).toBeFocused();
  }
});

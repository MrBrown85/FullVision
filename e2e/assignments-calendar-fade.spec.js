/**
 * The Assignments calendar: long late work fades (Colin, Dec 2: "it can have a bar that fades in a
 * gradient to indicate it's very long"; teacher/assign-calendar-layout.js). Late work within 7 days of
 * the due date is striped to its last day; longer is striped 7 days, fading over the last 2, and leaves
 * the weeks after. Selected, a bar shows its whole length with its Until handle; let go, it fades again.
 * Checked at 1366 × 640 and 1920 × 950, in the page's font and a wide one, with no two bars in a row
 * overlapping; the stripe's line keeps 3:1 against the day in light and dark mode. The rules themselves
 * are unit tested (tests/assign-calendar.test.js, "long late work fades").
 *
 * The pieces are dated from the month shown (its second and third weeks), so the test does not depend
 * on the day it runs.
 */
import { test, expect } from '@playwright/test';
import { clickToolbarItem } from './helpers.js';

const SHOTS = process.env.FV_SHOTS || '';
const shot = (page, name) => (SHOTS ? page.screenshot({ path: SHOTS + '/' + name + '.png' }) : null);

const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

/* Demo Mode with three pieces of our own, due on the Monday of the month's second week: "E2E Short"
   with late work until 4 days after, "E2E Long" until 12 days after, "E2E Keep" Yes, Marked Late. */
async function demo(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.waitForFunction(() => {
    var cid = typeof getActiveCourse === 'function' && getActiveCourse();
    return !!cid && getAssessments(cid).length > 0;
  });
  const d = await page.evaluate(() => {
    const cid = getActiveCourse();
    const L = AssignCalendarLayout;
    const due = L.monthGrid(courseToday(cid).slice(0, 7)).start + 8;
    const list = getAssessments(cid);
    const add = (id, title) => ({ ...list[0], id, title, date: L.isoOf(due - 2), dueDate: L.isoOf(due) });
    saveAssessments(
      cid,
      list.concat([add('e2e-short', 'E2E Short'), add('e2e-long', 'E2E Long'), add('e2e-keep', 'E2E Keep')]),
    );
    const until = n => ({ students_send: 'photos', after_due: 'until', accept_until: L.isoOf(due + n) });
    saveAssessmentStudentWork(cid, 'e2e-short', until(4));
    saveAssessmentStudentWork(cid, 'e2e-long', until(12));
    saveAssessmentStudentWork(cid, 'e2e-keep', { students_send: 'photos', after_due: 'keep' });
    return { due, iso: [0, 4, 6, 7, 8, 12].map(n => L.isoOf(due + n)) };
  });
  const [, short, tail, cut, after, until] = d.iso;
  return { short, tail, cut, after, until };
}

async function openCalendar(page) {
  await page.goto('/assignments');
  await clickToolbarItem(page, 'more', '[data-acal="open"]');
  await expect(page.locator('#main .acal-page')).toBeVisible();
  // Every week open, so no bar waits behind "+ N More".
  while (await page.locator('.acal-more[aria-expanded="false"]').count())
    await page.locator('.acal-more[aria-expanded="false"]').first().click();
}

/* A piece's bars: the days each covers, and whether its late part fades. */
const barsOf = (page, id) =>
  page.evaluate(
    id =>
      Array.from(document.querySelectorAll('.acal-bar[data-aid="' + id + '"]')).map(b => {
        const r = b.getBoundingClientRect();
        const days = Array.from(b.closest('.acal-week').querySelectorAll('.acal-day')).filter(c => {
          const x = c.getBoundingClientRect();
          return x.right > r.left + 4 && x.left < r.right - 4;
        });
        const late = b.querySelector('.acal-late.is-fade');
        return {
          from: days[0].dataset.day,
          to: days[days.length - 1].dataset.day,
          fade: !!late && /gradient/.test(getComputedStyle(late).maskImage || getComputedStyle(late).webkitMaskImage),
        };
      }),
    id,
  );

/* No two bars in a week's row cover the same pixels. */
const overlaps = page =>
  page.evaluate(() => {
    const out = [];
    document.querySelectorAll('.acal-week').forEach(w => {
      const rs = Array.from(w.querySelectorAll('.acal-piece:not(.is-ghost)')).map(el => ({
        id: el.dataset.aid,
        r: el.getBoundingClientRect(),
      }));
      rs.forEach((a, i) =>
        rs.slice(i + 1).forEach(b => {
          const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
          const y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
          if (x > 0.5 && y > 0.5) out.push(a.id + ' / ' + b.id);
        }),
      );
    });
    return out;
  });

for (const [w, h] of [
  [1366, 640],
  [1920, 950],
]) {
  for (const wide of [false, true]) {
    test(`${w} × ${h}${wide ? ' in a wide font' : ''}: long late work fades; selected, it shows in full with its handle`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: w, height: h });
      const d = await demo(page);
      await openCalendar(page);
      if (wide) await page.addStyleTag({ content: WIDE });

      // Within a week: striped to its day, nothing faded.
      const short = await barsOf(page, 'e2e-short');
      expect(short[short.length - 1].to).toBe(d.short);
      expect(short.some(b => b.fade)).toBe(false);
      // Longer: drawn to 7 days after the due date and faded there; not in the weeks after.
      for (const id of ['e2e-long', 'e2e-keep']) {
        const bars = await barsOf(page, id);
        expect(bars[bars.length - 1].to, id).toBe(d.cut);
        expect(bars[bars.length - 1].fade, id).toBe(true);
        await expect(page.locator('.acal-bar[data-aid="' + id + '"]').first()).toHaveAttribute(
          'aria-label',
          id === 'e2e-keep' ? /late work, no last day$/ : /late work until [A-Z][a-z]{2} \d+$/,
        );
      }
      expect(await overlaps(page)).toEqual([]);
      await shot(page, 'fade-' + w + (wide ? '-wide' : ''));

      // Selected: in full to its Until day, round there, with its Until handle; nothing faded.
      await page.locator('.acal-bar[data-aid="e2e-long"]').first().click();
      const full = await barsOf(page, 'e2e-long');
      expect(full[full.length - 1].to).toBe(d.until);
      expect(full.some(b => b.fade)).toBe(false);
      const handle = page.locator('.acal-hdl-u[data-aid="e2e-long"]');
      await expect(handle).toHaveCount(1);
      const fit = await page.evaluate(day => {
        const h = document.querySelector('.acal-hdl-u[data-aid="e2e-long"]').getBoundingClientRect();
        const c = document.querySelector('.acal-day[data-day="' + day + '"]').getBoundingClientRect();
        return { inDay: h.left + h.width / 2 >= c.left - 14 && h.left + h.width / 2 <= c.right + 14 };
      }, d.until);
      expect(fit).toEqual({ inDay: true });
      expect(await overlaps(page)).toEqual([]);
      await shot(page, 'fade-selected-' + w + (wide ? '-wide' : ''));

      // Let go: it fades again.
      await page.keyboard.press('Escape');
      await expect(handle).toHaveCount(0);
      const again = await barsOf(page, 'e2e-long');
      expect(again[again.length - 1]).toEqual({ from: expect.any(String), to: d.cut, fade: true });
    });
  }
}

/* The Until handle dragged out past 7 days, with the CPU slowed six times: drawn in full while it
   moves and once let go (still selected); let go of the selection, it fades. */
test('the Until handle dragged past a week keeps the bar in full, then it fades when let go', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 950 });
  const d = await demo(page);
  await page.goto('/assignments');
  await clickToolbarItem(page, 'more', '[data-acal="open"]');
  // The pieces with no due date hidden, so the handle and its new day are both in sight.
  await page.locator('[data-acal="undated"]').click();
  while (await page.locator('.acal-more[aria-expanded="false"]').count())
    await page.locator('.acal-more[aria-expanded="false"]').first().click();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  const frame = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.locator('.acal-bar[data-aid="e2e-short"]').last().click();
  await page.locator('.acal-hdl-u[data-aid="e2e-short"]').scrollIntoViewIfNeeded();
  const h = await page.locator('.acal-hdl-u[data-aid="e2e-short"]').boundingBox();
  const box = await page.locator('.acal-day[data-day="' + d.until + '"]').boundingBox();
  const from = { x: h.x + h.width / 2, y: h.y + h.height / 2 };
  const to = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await frame();
  for (const f of [0.25, 0.5, 0.75, 1]) {
    await page.mouse.move(from.x + (to.x - from.x) * f, from.y + (to.y - from.y) * f);
    await frame();
  }
  await expect(page.locator('.acal-pill')).toHaveText(/^Until /);
  const moving = await barsOf(page, 'e2e-short');
  expect(moving[moving.length - 1].to).toBe(d.until);
  expect(moving.some(b => b.fade)).toBe(false);
  await page.mouse.up();
  await expect(page.locator('.acal-said')).toBeVisible();
  const kept = await barsOf(page, 'e2e-short');
  expect(kept[kept.length - 1].to).toBe(d.until);
  expect(kept.some(b => b.fade)).toBe(false);
  await page.keyboard.press('Escape');
  await expect(page.locator('.acal-hdl-u[data-aid="e2e-short"]')).toHaveCount(0);
  const faded = await barsOf(page, 'e2e-short');
  expect(faded[faded.length - 1]).toEqual({ from: expect.any(String), to: d.cut, fade: true });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
});

/* The stripe's line, where it shows in full, has 3:1 against the day under it (WCAG 1.4.11), in
   light and dark mode. */
for (const colorScheme of ['light', 'dark']) {
  test(`the stripe keeps 3:1 against the day, ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await demo(page);
    await openCalendar(page);
    const got = await page.evaluate(() => {
      const rgb = s => (/rgba?\(([^)]+)\)/.exec(s) || [, '0,0,0,0'])[1].split(',').map(Number);
      const lum = c =>
        c
          .slice(0, 3)
          .map(x => x / 255)
          .map(s => (s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)))
          .reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
      // A day's colour: its own, else the month's card under it.
      const bg = el => {
        const own = rgb(getComputedStyle(el).backgroundColor);
        return own[3] === 0 ? rgb(getComputedStyle(document.querySelector('.acal')).backgroundColor) : own;
      };
      return Array.from(document.querySelectorAll('.acal-late')).map(el => {
        const r = el.getBoundingClientRect();
        const day = Array.from(el.closest('.acal-week').querySelectorAll('.acal-day')).find(c => {
          const x = c.getBoundingClientRect();
          return x.left <= r.left + 2 && x.right > r.left + 2;
        });
        // The line along the stripe's foot: a box shadow, opaque (none drawn is a failure).
        const shadow = getComputedStyle(el).boxShadow;
        const line = rgb(shadow);
        if (shadow === 'none' || (line.length > 3 && line[3] < 1))
          return { id: el.closest('.acal-bar').dataset.aid, ratio: 0 };
        const [a, b] = [lum(line), lum(bg(day))].sort((m, n) => n - m);
        return { id: el.closest('.acal-bar').dataset.aid, ratio: Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100 };
      });
    });
    expect(got.length).toBeGreaterThan(2);
    const low = got.filter(x => x.ratio < 3);
    expect(low, JSON.stringify(low)).toEqual([]);
  });
}

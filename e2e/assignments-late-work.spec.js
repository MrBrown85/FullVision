/**
 * Bulk Edit's Late Work column, the Closed note, the Closed filter and Reopen
 * (teacher/assign-list-work.js, shared/late-work.js; docs/plans/assignments-calendar-plan.md,
 * slice A1). Demo Mode, Science 8 with Send Work on, dated from the class's own
 * today so the closed pieces stay closed whatever day it runs.
 */
import { test, expect } from '@playwright/test';
import { clickToolbarItem } from './helpers.js';
import { findLowContrastText } from './contrast-check.js';

const SHOTS = process.env.FV_SHOTS || '';
const shot = (page, name) => (SHOTS ? page.screenshot({ path: SHOTS + '/' + name + '.png' }) : null);

const WIDE_FONT =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

// The three pieces that take photos in the sample class, an undated one, and one that takes nothing.
const NO = 'sci8a21'; // due ten days ago, No: closed
const UNTIL = 'sci8a22'; // due ten days ago, Until three days ago: closed
const OPEN = 'sci8a23'; // due in five days, Yes, Marked Late
const UNDATED = 'sci8a4'; // takes work, no due date
const NOTHING = 'sci8-quiz-data-patterns'; // has a due date, takes nothing

/* Demo Mode, the pieces set up as above, then Bulk Edit. Returns the class's dates. */
async function openBulkEdit(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.waitForFunction(() => {
    const cid = typeof getActiveCourse === 'function' && getActiveCourse();
    return !!cid && getAssessments(cid).length > 0 && CmStudentPage.workSettings(cid).send_work === true;
  });
  const dates = await page.evaluate(
    ({ NO, UNTIL, OPEN, UNDATED }) => {
      const cid = getActiveCourse();
      const today = courseToday(cid);
      const day = n => {
        const d = new Date(today + 'T00:00:00Z');
        d.setUTCDate(d.getUTCDate() + n);
        return d.toISOString().slice(0, 10);
      };
      // Nothing else in the class is closed, so the filter shows only these two.
      getAssessments(cid).forEach(a => {
        if (LateWork.closedNow(cid, a)) LateWork.set(cid, [a.id], 'keep');
      });
      const list = getAssessments(cid);
      const due = { [NO]: day(-10), [UNTIL]: day(-10), [OPEN]: day(5), [UNDATED]: undefined };
      list.forEach(a => {
        if (!(a.id in due)) return;
        a.dueDate = due[a.id];
        a.date = a.dateAssigned = day(-20);
      });
      saveAssessments(cid, list);
      const work = (id, patch) =>
        saveAssessmentStudentWork(cid, id, Object.assign({}, getAssessmentStudentWork(cid, id), patch));
      work(NO, { students_send: 'photos', after_due: 'stop', accept_until: null });
      work(UNTIL, { students_send: 'photos', after_due: 'until', accept_until: day(-3) });
      work(OPEN, { students_send: 'photos', after_due: 'keep', accept_until: null });
      work(UNDATED, { students_send: 'photos', after_due: 'keep', accept_until: null });
      return { today, past: day(-3), openDue: day(5), week: day(12), later: day(15) };
    },
    { NO, UNTIL, OPEN, UNDATED },
  );
  await page.goto('/assignments');
  await clickToolbarItem(page, 'more', '[data-alv-view="list"]');
  await expect(page.locator('tr[data-alv-row]').first()).toBeVisible();
  return dates;
}

const row = (page, id) => page.locator('tr[data-alv-row="' + id + '"]');
const lateBtn = (page, id) => page.locator('[data-alv-f="' + id + ':late"]');
const lateCell = (page, id) => row(page, id).locator('[data-alv-late-cell]');
const setting = (page, id) =>
  page.evaluate(id => {
    const w = getAssessmentStudentWork(getActiveCourse(), id);
    return [w.after_due, w.accept_until];
  }, id);
const focusedKey = page => page.evaluate(() => document.activeElement && document.activeElement.dataset.alvF);
/* A day typed into the focused date field key by key, as a teacher types it, in the order the
   browser lays the field out: year first on a Mac in Canada, month first on GitHub's Linux runners
   and on many teachers' computers (en-US). The order is the browser's, not the page's locale, so
   it is found by typing a probe day into a field of the same kind. Two digits fill a month or a
   day and move on by themselves; a year takes → to move on. */
const ORDERS = { ymd: ['y', 'm', 'd'], mdy: ['m', 'd', 'y'], dmy: ['d', 'm', 'y'] };
async function typeInOrder(page, iso, order) {
  const [y, m, d] = iso.split('-');
  const parts = { y, m, d };
  for (let i = 0; i < 3; i++) {
    const k = ORDERS[order][i];
    await page.keyboard.type(parts[k], { delay: 30 });
    if (k === 'y' && i < 2) await page.keyboard.press('ArrowRight');
  }
}
let fieldOrder = null;
async function dateOrder(page) {
  if (fieldOrder) return fieldOrder;
  for (const order of Object.keys(ORDERS)) {
    await page.evaluate(() => {
      const probe = document.createElement('input');
      probe.type = 'date';
      probe.id = 'e2e-date-probe';
      document.body.appendChild(probe);
      probe.focus();
    });
    await typeInOrder(page, '2033-11-22', order);
    const got = await page.evaluate(() => {
      const probe = document.getElementById('e2e-date-probe');
      const v = probe.value;
      probe.remove();
      return v;
    });
    if (got === '2033-11-22') {
      fieldOrder = order;
      break;
    }
  }
  if (!fieldOrder) throw new Error('could not find the order of a date field');
  return fieldOrder;
}
async function typeDay(page, iso) {
  await typeInOrder(page, iso, await dateOrder(page));
}
const short = (page, day) => page.evaluate(d => formatShortDate(d, courseToday(getActiveCourse())), day);

// Again with the CPU slowed six times, as GitHub's runners are slower than a Mac.
for (const rate of [1, 6])
  test(`Late Work: the cell, its menu by mouse and keyboard, Until a Day, Closed, the filter and Reopen with Undo${rate > 1 ? ', CPU slowed' : ''}`, async ({
    page,
  }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.setViewportSize({ width: 1366, height: 900 });
    const d = await openBulkEdit(page);
    // The order this browser lays a date field out in, found before any field is open.
    await dateOrder(page);
    if (rate > 1) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate });

    // The column follows Students Send.
    const heads = await page.locator('.alv-table th').allTextContents();
    expect(heads.indexOf('Late Work')).toBe(heads.indexOf('Students Send') + 1);

    // Each piece's setting, "Closed" only under the two students cannot send to now.
    await expect(lateBtn(page, NO)).toHaveText('No');
    await expect(lateBtn(page, UNTIL)).toHaveText('Until ' + (await short(page, d.past)));
    await expect(lateBtn(page, OPEN)).toHaveText('Yes, Marked Late');
    await expect(lateCell(page, NO).locator('.alv-sub.alv-warn')).toHaveText('Closed');
    await expect(lateCell(page, UNTIL).locator('.alv-sub.alv-warn')).toHaveText('Closed');
    await expect(lateCell(page, OPEN).locator('.alv-sub')).toHaveCount(0);
    // Empty for a piece with no due date, and for one that takes nothing.
    await expect(lateCell(page, UNDATED)).toBeEmpty();
    await expect(lateCell(page, NOTHING)).toBeEmpty();
    // A menu button, never a native select.
    await expect(lateCell(page, OPEN).locator('select')).toHaveCount(0);
    await expect(lateBtn(page, OPEN)).toHaveAttribute('aria-haspopup', 'menu');
    await row(page, OPEN).scrollIntoViewIfNeeded();
    await shot(page, 'late-rows-1366');

    // The menu: every item with its icon, the setting checked, all of it on screen and not cut off by the table.
    await lateBtn(page, OPEN).click();
    const menu = row(page, OPEN).locator('.alv-late-menu');
    await expect(menu).toBeVisible();
    await expect(lateBtn(page, OPEN)).toHaveAttribute('aria-expanded', 'true');
    const items = menu.locator('[role="menuitemradio"]');
    await expect(items).toHaveText(['Yes, Marked Late', 'Until a Day…', 'No']);
    for (let i = 0; i < 3; i++) await expect(items.nth(i).locator('svg')).toHaveCount(1);
    await expect(items.nth(0)).toHaveAttribute('aria-checked', 'true');
    // (Reduce Motion's 0.01 ms transitions settle first.)
    const onScreen = await menu.evaluate(async m => {
      await Promise.all(m.getAnimations().map(a => a.finished.catch(() => {})));
      const r = m.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.bottom - 8);
      return [r.top >= 0, r.bottom <= innerHeight, r.left >= 0, r.right <= innerWidth, m.contains(hit)];
    });
    expect(onScreen).toEqual([true, true, true, true, true]);
    await shot(page, 'late-menu');

    // No, by mouse: saved, the cell says so, focus back on its button. Due in five days, so not closed.
    await items.nth(2).click();
    await expect(lateBtn(page, OPEN)).toHaveText('No');
    expect(await setting(page, OPEN)).toEqual(['stop', null]);
    expect(await focusedKey(page)).toBe(OPEN + ':late');
    await expect(lateCell(page, OPEN).locator('.alv-sub')).toHaveCount(0);

    // By keyboard: Enter opens the menu on its first item, Escape shuts it and goes back to the button.
    await page.keyboard.press('Enter');
    await expect(menu).toBeVisible();
    expect(await focusedKey(page)).toBe(OPEN + ':late-keep');
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    expect(await focusedKey(page)).toBe(OPEN + ':late');

    // Until a Day…: an empty date field from the due date, and nothing saved.
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowDown');
    expect(await focusedKey(page)).toBe(OPEN + ':late-until');
    await expect(page.locator('[data-alv-f="' + OPEN + ':late-until"]')).toHaveText('Until a Day…');
    await page.keyboard.press('Enter');
    const day = page.locator('[data-alv-f="' + OPEN + ':until"]');
    await expect(day).toBeFocused();
    await expect(day).toHaveAttribute('type', 'date');
    await expect(day).toHaveAttribute('min', d.openDue);
    await expect(day).toHaveValue('');
    expect(await setting(page, OPEN)).toEqual(['stop', null]);
    // Escape puts the setting back untouched.
    await page.keyboard.press('Escape');
    await expect(lateBtn(page, OPEN)).toHaveText('No');
    await expect(lateBtn(page, OPEN)).toBeFocused();
    expect(await setting(page, OPEN)).toEqual(['stop', null]);
    // Typed key by key, year, month and day, as a teacher types: the field keeps every digit,
    // nothing is saved while typing, and Enter saves the whole day with the bar's Undo.
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(day).toBeFocused();
    await typeDay(page, d.later);
    await expect(day).toHaveValue(d.later);
    await expect(day).toBeFocused();
    expect(await setting(page, OPEN)).toEqual(['stop', null]);
    await shot(page, 'late-until-field');
    await page.keyboard.press('Enter');
    const laterWords = 'Until ' + (await short(page, d.later));
    await expect(lateBtn(page, OPEN)).toHaveText(laterWords);
    await expect(lateBtn(page, OPEN)).toBeFocused();
    expect(await setting(page, OPEN)).toEqual(['until', d.later]);
    await expect(page.locator('.alv-undo-bar')).toContainText('to ' + laterWords + '.');
    // The menu names the day; the field opens on it. A day typed before the due date is not saved.
    await lateBtn(page, OPEN).click();
    await expect(menu.locator('[data-alv-late-pick="until"]')).toHaveText(laterWords);
    await menu.locator('[data-alv-late-pick="until"]').click();
    await expect(day).toHaveValue(d.later);
    await typeDay(page, d.today);
    await page.keyboard.press('Enter');
    expect(await setting(page, OPEN)).toEqual(['until', d.later]);
    // Leaving the field with a new day saves it; focus goes where the teacher clicked.
    await lateBtn(page, OPEN).click();
    await menu.locator('[data-alv-late-pick="until"]').click();
    await typeDay(page, d.week);
    await row(page, OPEN).locator('.alv-title').click();
    await expect(lateBtn(page, OPEN)).toHaveText('Until ' + (await short(page, d.week)));
    expect(await setting(page, OPEN)).toEqual(['until', d.week]);
    await expect(row(page, OPEN).locator('.alv-title')).toBeFocused();

    // The Closed filter: only the two closed pieces, and Reopen above them.
    const chip = page.locator('.alv-fchip:has([data-alv-filter="closed"])');
    await expect(chip).toHaveText('Closed');
    await chip.click();
    await expect(page.locator('tr[data-alv-row]')).toHaveCount(2);
    expect(await page.locator('tr[data-alv-row]').evaluateAll(els => els.map(el => el.dataset.alvRow).sort())).toEqual(
      [NO, UNTIL].sort(),
    );
    await expect(page.locator('.alv-count')).toContainText('2 of');
    const reopen = page.locator('[data-alv-late-reopen]');
    await expect(reopen).toHaveText('Reopen These 2, Marked Late');
    await expect(reopen.locator('svg')).toHaveCount(1);
    await expect(reopen).toHaveClass(/btn-primary/);
    await shot(page, 'late-closed-filter');

    // Reopen: both Yes, Marked Late, nothing closed, and the bar's Undo.
    await reopen.click();
    expect(await setting(page, NO)).toEqual(['keep', null]);
    expect(await setting(page, UNTIL)).toEqual(['keep', null]);
    await expect(page.locator('.alv-undo-bar')).toContainText('Reopened 2 assessments, Marked Late.');
    await expect(page.locator('tr[data-alv-row]')).toHaveCount(0);
    expect(await focusedKey(page)).toBe('bulk:undo');
    await page.locator('.alv-undo-bar [data-alv-act="undo"]').click();
    expect(await setting(page, NO)).toEqual(['stop', null]);
    expect(await setting(page, UNTIL)).toEqual(['until', d.past]);
    await expect(page.locator('tr[data-alv-row]')).toHaveCount(2);

    // Off again: every row.
    await chip.click();
    await expect(page.locator('tr[data-alv-row="' + OPEN + '"]')).toHaveCount(1);
    expect(errors).toEqual([]);
  });

test('Late Work at 1920 wide', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 950 });
  await openBulkEdit(page);
  await row(page, OPEN).scrollIntoViewIfNeeded();
  await expect(lateBtn(page, NO)).toHaveText('No');
  await shot(page, 'late-rows-1920');
});

for (const wide of [false, true])
  test(`every setting's words fit their button${wide ? ', in the wide font' : ''}`, async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 900 });
    if (wide)
      await page.addInitScript(css => {
        document.addEventListener('DOMContentLoaded', () => {
          const s = document.createElement('style');
          s.textContent = css;
          document.head.appendChild(s);
        });
      }, WIDE_FONT);
    await openBulkEdit(page);
    // The longest words a cell holds: Yes, Marked Late, and Until Sep 30 in the school year.
    await page.evaluate(
      ([id, keep]) => {
        const cid = getActiveCourse();
        const today = courseToday(cid);
        const sy = Number(today.slice(5, 7)) >= 8 ? Number(today.slice(0, 4)) : Number(today.slice(0, 4)) - 1;
        const list = getAssessments(cid);
        list.find(a => a.id === id).dueDate = sy + '-09-01';
        saveAssessments(cid, list);
        LateWork.set(cid, [id], 'until', sy + '-09-30');
        LateWork.set(cid, [keep], 'keep');
        AssignList.redraw(false, null);
      },
      [OPEN, NO],
    );
    await expect(lateBtn(page, NO)).toHaveText('Yes, Marked Late');
    await expect(lateBtn(page, OPEN)).toHaveText('Until Sep 30');
    const fits = await page.locator('.alv-late-btn').evaluateAll(btns =>
      btns.map(b => {
        const words = b.querySelector('.alv-late-words');
        const chevron = b.querySelector('svg').getBoundingClientRect();
        const inside =
          words.scrollWidth <= words.clientWidth + 0.5 &&
          b.scrollWidth <= b.clientWidth + 0.5 &&
          words.getBoundingClientRect().right <= chevron.left + 0.5;
        return [words.textContent, inside];
      }),
    );
    expect(fits.length).toBeGreaterThanOrEqual(3);
    expect(fits.filter(([, ok]) => !ok)).toEqual([]);
    if (wide) await shot(page, 'late-rows-wide-font');
  });

for (const colorScheme of ['light', 'dark'])
  test(`the Closed chip, Closed and the cells are readable, ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 1366, height: 900 });
    await openBulkEdit(page);
    await page.locator('.alv-fchip:has([data-alv-filter="closed"])').click();
    await expect(page.locator('tr[data-alv-row]')).toHaveCount(2);
    const failures = await findLowContrastText(page, { skip: ['#sidebar-mount', '.assess-toolbar', '.atb'] });
    expect(failures, JSON.stringify(failures, null, 1)).toEqual([]);
  });

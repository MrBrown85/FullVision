/**
 * The class picker and the sidebar button in a view that takes the student list's room (the Assignments
 * calendar and Bulk Edit: data-hides-student-list; teacher/student-list-keep.ts). Demo Mode with a second
 * class.
 *
 * - In the calendar and Bulk Edit, with the list saved as shown and as hidden: the toolbar's class picker
 *   shows, and switching class there stays in the view (the calendar on the same month).
 * - The sidebar button there is aria-disabled and named "The Student List Is Hidden Here"; a click or a key
 *   on it changes nothing, the saved preference included, and leaving gives the button and the list back
 *   as the preference says. Under 1024 px its overlay does not open there.
 * - On the Assignments cards the button and the picker work as before.
 * The rules are unit tested in tests/student-list-keep.test.js.
 */
import { test, expect } from '@playwright/test';
import { openView } from './helpers.js';
import { appBooted } from './app-booted.js';

const HERE = 'The Student List Is Hidden Here';

test.use({ viewport: { width: 1366, height: 640 } });

/* Demo Mode on a fixed day, a second class "Block C" with one assessment due today, a piece in the
   first class due in two days (so the calendar always has a Due handle to move), and the student list
   saved as shown or hidden. Returns the two classes' ids. The sample class's dates follow today, so
   without the fixed day the calendar's first pieces change from one day to the next. */
async function demo(page, shown = true) {
  await page.clock.setFixedTime(new Date('2026-12-08T12:00:00'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => {
    var cid = typeof getActiveCourse === 'function' && getActiveCourse();
    return !!cid && getAssessments(cid).length > 0;
  });
  const ids = await page.evaluate(shown => {
    const a = getActiveCourse();
    const b = createCourse({ name: 'Block C', gradeLevel: '8' }).id;
    const today = courseToday(b);
    const L = AssignCalendarLayout;
    const t = L.dayOf(courseToday(a));
    const list = getAssessments(a);
    saveAssessments(
      a,
      list.concat([
        { ...list[0], id: 'pick-lab', title: 'Pick Lab', date: L.isoOf(t), dueDate: L.isoOf(t + 2), moduleId: null },
      ]),
    );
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
  calendar: { open: page => openView(page, 'calendar'), root: '#main .acal-page' },
  'Bulk Edit': { open: page => openView(page, 'bulk'), root: '#main .alv-page' },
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
        // The sample class fills today's week: open it, so our piece shows.
        const more = page.locator('.acal-week', { has: page.locator('.acal-day.is-today') }).locator('.acal-more');
        if (await more.count()) await more.click();
        await page.locator('.acal-bar[data-aid="pick-lab"]').first().click();
        await page.locator('.acal-piece.is-sel .acal-hdl[data-acal-hdl="d"]').first().focus();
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
      await openView(page, 'assess');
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

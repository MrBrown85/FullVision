/**
 * The teacher's App Icon Count on the phone (docs/plans/badge-push-plan.md, PR 1): To Grade over every class on the
 * home-screen icon, and its switch in Settings, in Demo Mode against the built site.
 *
 * The switch is drawn only in the installed app (e2e/installed-app.js makes the page one), asks the notifications
 * question only when tapped, and then puts the number on the icon: GraderWork.classWorkCounts(cid).tograde added up over
 * the classes. Demo Mode's sample is opened with its student page and Send Work on, so Light Refraction Lab has work
 * waiting (e2e/demo-sample-to-grade-phone.spec.js pins those numbers).
 */
import { test, expect } from '@playwright/test';
import { installedApp, lastOnIcon, WIDE_FONT } from './installed-app.js';

// The build switch and Send Work on, as Class Settings › Student Page turns them on.
const sendWorkOn = () => {
  const cid = getActiveCourse();
  setStudentPageSwitch(cid, true, 'on_return');
  const work = getCourseSubmissions(cid);
  work.course.send_work = true;
  saveDemoStudentWork(cid, work);
};

// To Grade over every class that is not archived: the one count, added up.
const toGradeEverywhere = () =>
  Object.keys(COURSES)
    .filter(cid => !isCourseArchived(cid))
    .reduce((n, cid) => n + GraderWork.classWorkCounts(cid).tograde, 0);

async function demoPhone(page) {
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await expect(page.locator('#m-loading')).toBeHidden();
  await page.evaluate(sendWorkOn);
  await page.reload();
  await expect(page.locator('#m-loading')).toBeHidden();
}

// The row's words and its switch side by side inside `box`, none of it cut off or overlapping.
async function rowFits(page, row, box) {
  const r = await page.evaluate(
    ([rowSel, boxSel]) => {
      const row = document.querySelector(rowSel);
      const rect = el => el.getBoundingClientRect();
      const words = rect(row.querySelector('.fv-badge-words'));
      const input = rect(row.querySelector('input'));
      const outer = rect(document.querySelector(boxSel));
      const name = row.querySelector('.fv-badge-words');
      return {
        apart: words.right <= input.left + 0.5,
        inside: input.right <= outer.right + 0.5 && words.left >= outer.left - 0.5,
        whole: name.scrollWidth <= name.clientWidth + 1,
      };
    },
    [row, box],
  );
  expect(r).toEqual({ apart: true, inside: true, whole: true });
}

test.describe('the phone, 375 wide', () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

  test('in a browser tab Settings has no App Icon Count', async ({ page }) => {
    await page.addInitScript(installedApp, { standalone: false });
    await demoPhone(page);
    await page.locator('[data-action="m-settings"]').first().click();
    const sheet = page.locator('#m-sheet-container .m-sheet.m-sheet-visible');
    await expect(sheet).toContainText('Sign Out');
    await expect(sheet.locator('.m-badge-row')).toHaveCount(0);
  });

  for (const wide of [false, true]) {
    test(
      'installed: the switch in Settings asks, then puts To Grade on the icon' + (wide ? ' (wide font)' : ''),
      async ({ page }) => {
        const errors = [];
        page.on('pageerror', e => errors.push(String(e)));
        await page.addInitScript(installedApp, { answer: 'granted' });
        await demoPhone(page);
        if (wide) await page.addStyleTag({ content: WIDE_FONT });
        await page.locator('[data-action="m-settings"]').first().click();
        const sheet = page.locator('#m-sheet-container .m-sheet.m-sheet-visible');
        const row = sheet.locator('.m-badge-row');
        await expect(row).toBeVisible();
        await expect(row).toContainText('App Icon Count');
        await rowFits(page, '#m-sheet-container .m-badge-row', '#m-sheet-container .m-set-list');
        const sw = row.getByRole('switch');
        await expect(sw).not.toBeChecked();
        await sw.tap();
        await expect(sw).toBeChecked();
        await expect(sheet).toBeVisible();
        const want = await page.evaluate(toGradeEverywhere);
        expect(want).toBeGreaterThan(0);
        await expect.poll(() => lastOnIcon(page)).toBe(want);
        // The phone's Grade tab says the open class's number; the icon says every class's.
        expect(errors).toEqual([]);
      },
    );
  }
});

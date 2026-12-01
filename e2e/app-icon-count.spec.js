/**
 * The teacher's App Icon Count (docs/plans/badge-push-plan.md, PR 1): To
 * Grade over every class on the home-screen icon, and the App Icon Count
 * switch in the desktop's account menu and the phone's Settings, in Demo
 * Mode against the built site.
 *
 * The switch is drawn only in the installed app (e2e/installed-app.js makes
 * the page one), asks the notifications question only when tapped, and then
 * puts the number on the icon: GraderWork.classWorkCounts(cid).tograde
 * added up over the classes. Demo Mode's sample is opened with its student
 * page and Send Work on, so Light Refraction Lab has work waiting
 * (e2e/demo-sample-to-grade.spec.js pins those numbers).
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

async function demoDesktop(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.waitForFunction(() => getCourseSubmissions('sci8').submissions.length === 19, null, { timeout: 15000 });
  await page.evaluate(sendWorkOn);
  await page.goto('/dashboard');
  await page.waitForFunction(() => GradeState.draftsWaiting('sci8') === 2, null, { timeout: 15000 });
}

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
      const small = row.querySelector('small');
      return {
        apart: words.right <= input.left + 0.5,
        inside: input.right <= outer.right + 0.5 && words.left >= outer.left - 0.5,
        wraps: small.scrollWidth <= small.clientWidth + 1,
      };
    },
    [row, box],
  );
  expect(r).toEqual({ apart: true, inside: true, wraps: true });
}

test.describe('the desktop, 1366 wide', () => {
  test.use({ viewport: { width: 1366, height: 900 } });

  test('in a browser tab the account menu has no App Icon Count, and nothing is asked', async ({ page }) => {
    await page.addInitScript(installedApp, { standalone: false });
    await demoDesktop(page);
    await page.locator('.tb-user-btn').click();
    await expect(page.locator('.tb-user-dropdown')).toBeVisible();
    await expect(page.locator('.tb-badge-row')).toHaveCount(0);
    expect(await page.evaluate(() => window.__asked)).toBe(0);
  });

  for (const wide of [false, true]) {
    test(
      'installed: the switch asks, then To Grade over every class is on the icon' + (wide ? ' (wide font)' : ''),
      async ({ page }) => {
        const errors = [];
        page.on('pageerror', e => errors.push(String(e)));
        await page.addInitScript(installedApp, { answer: 'granted' });
        await demoDesktop(page);
        if (wide) await page.addStyleTag({ content: WIDE_FONT });
        await page.locator('.tb-user-btn').click();
        const row = page.locator('.tb-badge-row');
        await expect(row).toBeVisible();
        await expect(row).toContainText('App Icon Count');
        await expect(row.locator('small')).toHaveText('Shows how much is waiting to grade on your home-screen icon.');
        const sw = row.getByRole('switch');
        await expect(sw).not.toBeChecked();
        await expect(page.locator('.tb-user-dropdown [data-app-badge-line]')).toHaveText(
          'Updates while FullVision is closed need a signed-in account.',
        );
        await rowFits(page, '.tb-badge-row', '.tb-user-dropdown');
        // Nothing asked until the tap.
        expect(await page.evaluate(() => window.__asked)).toBe(0);
        await sw.click();
        await expect(sw).toBeChecked();
        expect(await page.evaluate(() => window.__asked)).toBe(1);
        // The menu stays open on the switch.
        await expect(page.locator('.tb-user-dropdown')).toBeVisible();
        const want = await page.evaluate(toGradeEverywhere);
        expect(want).toBeGreaterThan(0);
        await expect.poll(() => lastOnIcon(page)).toBe(want);
        expect(errors).toEqual([]);
      },
    );
  }

  test('refused: the switch goes back off and says where notifications are turned on', async ({ page }) => {
    await page.addInitScript(installedApp, { answer: 'denied' });
    await demoDesktop(page);
    await page.locator('.tb-user-btn').click();
    const sw = page.locator('.tb-badge-row').getByRole('switch');
    await sw.click();
    await expect(sw).not.toBeChecked();
    await expect(page.locator('.tb-user-dropdown [data-app-badge-line]')).toHaveText(
      "Notifications are off for FullVision in your browser's settings.",
    );
    expect(await page.evaluate(() => window.__icon.filter(n => n !== 'clear'))).toEqual([]);
  });

  test('a grade given drops the number on the icon', async ({ page }) => {
    await page.addInitScript(installedApp, { answer: 'granted' });
    await demoDesktop(page);
    await page.locator('.tb-user-btn').click();
    await page.locator('.tb-badge-row').getByRole('switch').click();
    const before = await page.evaluate(toGradeEverywhere);
    await expect.poll(() => lastOnIcon(page)).toBe(before);
    // One waiting piece graded (as the grader does), then the teacher's next tap.
    await page.evaluate(() => {
      const cid = 'sci8';
      const sid = GraderWork.workCounts(cid, 'sci8a21').ids.tograde[0];
      const tag = getAssessments(cid).find(a => a.id === 'sci8a21').tagIds[0];
      Grader.setLevel(cid, sid, 'sci8a21', tag, 3, 0);
    });
    const after = await page.evaluate(toGradeEverywhere);
    expect(after).toBe(before - 1);
    // Counted once things settle after the tap: on a slow machine too (GitHub's runners).
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    await page.mouse.click(5, 300);
    await expect.poll(() => lastOnIcon(page), { timeout: 10000 }).toBe(after);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  });
});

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

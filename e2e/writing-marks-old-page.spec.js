import { test, expect } from '@playwright/test';
import { cancelledSwLoad } from './webkit-sw-cancel.js';
import { appBooted } from './app-booted.js';

/* The old computer app's part of e2e/writing-marks.spec.js: its grader shows what a student marked. It goes with
   teacher/. */

const SHOTS = process.env.FV_SHOTS || '';

/* FV_SLOW=4 runs the whole spec with the CPU slowed four times (Chromium), as GitHub's runners are. */
test.beforeEach(async ({ page, browserName }) => {
  if (!process.env.FV_SLOW || browserName !== 'chromium') return;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_SLOW) });
});

test.describe('the teacher’s grader', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('shows the student’s highlight and raised text, and its comments as outlines, never a fill', async ({
    page,
  }) => {
    const errors = [];
    page.on('pageerror', e => cancelledSwLoad(e) || errors.push(String(e)));
    await page.addInitScript(() => {
      localStorage.setItem('fv-build-studentWriting', '1');
      localStorage.setItem('fv-build-writingMarks', '1');
    });
    await page.goto('/login.html?demo=1');
    await page.waitForURL(/\/dashboard/, { timeout: 15000 });
    await appBooted(page);
    await page.waitForFunction(() => getAssessments(getActiveCourse()).some(a => a.id === 'sci8a4'));
    // Fatima's report: its question highlighted green, and the ° of °C raised, as a student could.
    await page.evaluate(() => {
      const cid = getActiveCourse();
      const work = getCourseSubmissions(cid);
      const sub = work.submissions.find(s => s.id === 'demo-sub-st8-sci8a4');
      const body = sub.writing.body;
      body.blocks[2].c = [
        { x: 'What happens to the temperature of water ', h: 'g' },
        { x: 'while it melts and boils?' },
      ];
      // The words stay the same, so the sample's comments stay on theirs.
      body.blocks[4].rows[0][1].c = [
        { x: 'Temperature (', b: true },
        { x: '°', b: true, sup: true },
        { x: 'C)', b: true },
      ];
      saveDemoStudentWork(cid, work);
    });
    await page.evaluate(r => window.Router.navigate(r), '/gradebook');
    await page.waitForSelector('#dock-mount nav', { timeout: 10000 });
    const cell = page.locator('.gb-scores-cell[data-sid="st8"][data-aid="sci8a4"]');
    await cell.scrollIntoViewIfNeeded();
    await cell.click();
    const box = page.locator('#grader-overlay .grader-work-writing');
    await expect(box.locator('td sup')).toHaveText('°');
    await expect(box.locator('mark.wm-hl-g')).toContainText('What happens to the temperature of water');
    const marks = await box.locator('.wc-mark').evaluateAll(ms =>
      ms.map(m => {
        const c = getComputedStyle(m);
        return [c.backgroundColor, /rgb\(138, 75, 0\) 0px 2px 0px 0px inset/.test(c.boxShadow)];
      }),
    );
    expect(marks.length).toBeGreaterThan(0);
    for (const m of marks) expect(m).toEqual(['rgba(0, 0, 0, 0)', true]);
    if (SHOTS) {
      await page
        .locator('#grader-overlay .grader-dialog')
        .evaluate(el => Promise.all(el.getAnimations({ subtree: true }).map(a => a.finished)));
      await page.screenshot({ path: `${SHOTS}/74-grader-1440.png` });
    }
    expect(errors).toEqual([]);
  });
});

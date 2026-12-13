/**
 * Demo Mode with recordings waiting (docs/plans/audio-submissions-plan.md, slice D1). With the recordings flag on, Science 8
 * has two pieces that are not graded and take work: Plate Boundaries Explainer (Amara and Tyler each sent a recording) and
 * The Conscription Crisis (a group of eight with an eleven-part recording; Fatima recorded no part). Their numbers are
 * stated here; with the flag off Demo Mode is exactly as it was (e2e/demo-sample-to-grade.spec.js).
 */
import { test, expect } from '@playwright/test';
import { dropSampleQuizzes } from './demo-quizzes.js';
import { appBooted } from './app-booted.js';

const SOLO = 'sci8a22';
const GROUP = 'sci8a23';
const LIGHT = 'sci8a21';

// The work pieces alone, as stated here: the sample quizzes the quizCard switch counts have their own specs.
async function recordingsOnly(page) {
  await dropSampleQuizzes(page);
  await page.evaluate(() => PageDashboard.render());
  await page.locator('#dash-inbox').waitFor();
}

async function open(page, flag, url = '/login.html?demo=1&student=1') {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(on => localStorage.setItem('fv-build-recordings', on ? '1' : '0'), flag);
  await page.goto(url);
}

test.describe('desktop, flag on', () => {
  test.use({ viewport: { width: 1366, height: 900 } });

  test('the Inbox, the Dashboard cell and the Assignments cards say what waits', async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    await open(page, true);
    await page.waitForURL(/\/dashboard/, { timeout: 15000 });
    await page.locator('#dash-inbox').waitFor();
    await recordingsOnly(page);
    const cell = page.locator('.dash-glance-tograde');
    await expect(cell.locator('.dash-glance-value')).toHaveText('7');
    expect(await page.evaluate(() => DashInbox.model().stacks.map(s => [s.aid, s.tograde]))).toEqual([
      [GROUP, 1],
      [SOLO, 2],
      [LIGHT, 4],
    ]);
    const stack = aid =>
      page.locator('#dash-inbox .dash-inbox-stack-group', { has: page.locator(`[data-aid="${aid}"]`) });
    await expect(stack(SOLO).locator('.aa-sheet')).toHaveCount(1);
    await expect(stack(SOLO).locator('.aa-min')).toHaveText('About 10 Min');
    await expect(stack(GROUP).locator('.aa-min')).toHaveText('About 19 Min');
    await expect(stack(LIGHT).locator('.aa-sheet')).toHaveCount(0);

    await page.goto('/assignments');
    await page.locator('#ac-' + SOLO).waitFor();
    await expect(page.locator('#ac-' + SOLO + ' .assess-grade-work-btn.aa-grade')).toHaveText(
      'Grade Submissions · 10 Min',
    );
    await expect(page.locator('#ac-' + GROUP + ' .assess-grade-work-btn.aa-grade')).toHaveText(
      'Grade Submissions · 19 Min',
    );
    await expect(page.locator('#ac-' + LIGHT + ' [data-action="gradeSubmissions"]')).toHaveText('Grade Submissions');
    await expect(page.locator('.assess-tograde-n')).toHaveText('7');
    // The group's card opens the grader on the group's recording, all eight named.
    await page.locator('#ac-' + GROUP + ' .assess-title').click();
    await page.locator('#ac-' + GROUP + ' .assess-grade-work-btn.aa-grade').click();
    const dialog = page.locator('.grader-dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Fatima Hassan');
    await expect(dialog).toContainText('18:20');
    expect(errors).toEqual([]);
  });

  test('the group of eight: eleven parts, 18:20, and one member with no part', async ({ page }) => {
    await open(page, true);
    await page.waitForURL(/\/dashboard/, { timeout: 15000 });
    await appBooted(page);
    await page.waitForFunction(() => !!window.RecordingData && RecordingData._has('sci8'));
    const got = await page.evaluate(() => {
      const rec = RecordingData.of('sci8', 'sci8a23', 'st9');
      const time = RecordingModel.talkTime(rec.parts, rec.members);
      const c = GraderWork.workCounts('sci8', 'sci8a23');
      return {
        parts: rec.parts.length,
        total: RecordingModel.fmt(RecordingModel.total(rec.parts)),
        members: rec.members.map((m, i) => m.name + ' ' + RecordingModel.fmt(time[i].ms)),
        units: [c.tograde, c.groups, c.ids.tograde.length],
        mine: RecordingData.of('sci8', 'sci8a23', 'st8'),
      };
    });
    expect(got.parts).toBe(11);
    expect(got.total).toBe('18:20');
    expect(got.members).toHaveLength(8);
    expect(got.members[7]).toBe('Fatima Hassan 0:00');
    expect(got.members.filter(m => !m.endsWith(' 0:00'))).toHaveLength(7);
    // One group to grade, however many members.
    expect(got.units).toEqual([1, 1, 8]);
    // Fatima holds none of her own: the recording is the group's, found through the group (AssignAudio.recFor).
    expect(got.mine).toBeNull();
  });
});

test('desktop, flag off: Demo Mode has none of it', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  // Keep Pages and .doc adds one older Word file a student handed in as it is (shared/seed-kept-file.js), so it is off
  // on this device too: 19 sent pieces of work are the sample as it was.
  await page.addInitScript(() => localStorage.setItem('fv-build-keepFile', '0'));
  await open(page, false);
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.locator('#dash-inbox').waitFor();
  await recordingsOnly(page);
  await expect(page.locator('.dash-glance-tograde .dash-glance-value')).toHaveText('4');
  const got = await page.evaluate(() => ({
    subs: getCourseSubmissions('sci8').submissions.length,
    pieces: getAssessments('sci8').filter(a => a.id === 'sci8a22' || a.id === 'sci8a23').length,
    stacks: DashInbox.model().stacks.map(s => s.aid),
  }));
  expect(got).toEqual({ subs: 19, pieces: 0, stacks: [LIGHT] });
  await expect(page.locator('.aa-sheet, .aa-min')).toHaveCount(0);
});

test.describe('phone', () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

  test('the Grade tab says what waits', async ({ page }) => {
    await open(page, true, '/login.html');
    await page.locator('#demo-mode-btn').click();
    await page.waitForURL(/teacher-mobile\//);
    await page.waitForFunction(() => getCourseSubmissions('sci8').submissions.length === 23, null, { timeout: 15000 });
    // The phone counts the sample quizzes too since G8 (teacher-mobile/grade-quiz.js): the work pieces alone, as here.
    await dropSampleQuizzes(page);
    await page.reload();
    await page.waitForFunction(() => getAssessments('sci8').length > 0);
    await page.locator('.m-tab-item[data-tab="grade"]').click();
    await expect(page.locator('#m-screen-grade-picker')).toBeVisible();
    await expect(page.locator('.m-seg-btn[data-val="tograde"] .m-seg-count')).toHaveText('7');
    await expect(page.locator('.m-tg-row[data-aid="' + SOLO + '"] .m-tg-pill')).toHaveText('2 to Grade');
    await expect(page.locator('.m-tg-row[data-aid="' + GROUP + '"] .m-tg-pill')).toHaveText('1 to Grade');
    await expect(page.locator('.m-tg-row[data-aid="' + LIGHT + '"] .m-tg-pill')).toHaveText('4 to Grade');
  });
});

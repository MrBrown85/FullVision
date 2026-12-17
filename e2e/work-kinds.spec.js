/**
 * The five kinds of work a piece takes, in the app itself in Demo Mode (shared/data-work-kinds.ts; docs/plans/
 * student-work-card-plan.md, "Data"; migrations/2026120205_work_kinds.sql). No screen changes with this slice: the
 * form's ticks and the student page's buttons are later slices. What is checked here is that both pages load the
 * rule, that Demo Mode keeps the two new answers and gives them back after a reload, that a save leaving no kind on
 * is refused, and that the form as it stands today still saves a piece's Student Work without touching them.
 */
import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

const CID = 'sci8';
const LAB = 'sci8a1'; // Cell Microscope Lab: Students Send Photos

async function demo(page) {
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => typeof getAssessments === 'function' && getAssessments('sci8').length > 0);
}

test('the desktop app: Photos and Text Editor are kept, read back after a reload, and the last kind cannot go', async ({
  page,
}) => {
  await demo(page);
  const first = await page.evaluate(
    ({ CID, LAB }) => {
      const w = getAssessmentStudentWork(CID, LAB);
      return { known: WorkKinds.known(CID), w, kinds: WorkKinds.of(w), names: WorkKinds.KINDS };
    },
    { CID, LAB },
  );
  expect(first.names).toEqual(['photos', 'files', 'writing', 'recording', 'link']);
  expect(first.known).toBe(true);
  expect(first.w).toMatchObject({ students_send: 'photos', takes_photos: true, takes_writing: true });
  expect(first.kinds).toEqual({ photos: true, files: false, writing: true, recording: false, link: false });

  const saved = await page.evaluate(
    ({ CID, LAB }) => {
      const form = Object.assign({}, getAssessmentStudentWork(CID, LAB), {
        students_send: 'photos_files',
        takes_photos: false,
        takes_link: true,
      });
      const ok = saveAssessmentStudentWork(CID, LAB, form);
      const none = Object.assign({}, form, { students_send: 'photos', takes_writing: false, takes_link: false });
      return { ok, none: saveAssessmentStudentWork(CID, LAB, none) };
    },
    { CID, LAB },
  );
  expect(saved.ok).toEqual({ ok: true });
  expect(saved.none).toEqual({ ok: false });

  await page.reload();
  await page.waitForFunction(() => typeof getAssessments === 'function' && getAssessments('sci8').length > 0);
  const after = await page.evaluate(
    ({ CID, LAB }) => {
      const sid = getStudents(CID)[0].id;
      const work = getCourseSubmissions(CID);
      work.course.send_work = true;
      saveDemoStudentWork(CID, work);
      return {
        w: getAssessmentStudentWork(CID, LAB),
        kinds: WorkKinds.of(getAssessmentStudentWork(CID, LAB)),
        piece: getStudentWork(CID, sid).assessments.filter(a => a.id === LAB)[0],
      };
    },
    { CID, LAB },
  );
  expect(after.w).toMatchObject({ students_send: 'photos_files', takes_photos: false, takes_writing: true });
  expect(after.kinds).toEqual({ photos: false, files: true, writing: true, recording: false, link: true });
  // The student page's read says the same, beside students_send.
  expect(after.piece.students_send).toBe('photos_files');
  expect(after.piece.takes).toEqual(after.kinds);
});

test('the form saves the Files tick and leaves the two new answers as stored', async ({ page }) => {
  await demo(page);
  await page.evaluate(
    ({ CID, LAB }) => {
      saveAssessmentStudentWork(
        CID,
        LAB,
        Object.assign({}, getAssessmentStudentWork(CID, LAB), { takes_writing: false }),
      );
    },
    { CID, LAB },
  );
  // The card shows with the student page's switch and Send Work on.
  await page.evaluate(CID => {
    setStudentPageSwitch(CID, true);
    const work = getCourseSubmissions(CID);
    work.course.send_work = true;
    saveDemoStudentWork(CID, work);
  }, CID);
  await page.goto('/assignments?course=' + CID);
  await page.waitForSelector('#ac-' + LAB);
  await page.evaluate(id => document.querySelector(`[data-action="editAssess"][data-aid="${id}"]`).click(), LAB);
  const card = page.locator('.af-card-work');
  await expect(card).toBeVisible();
  // The Files tick (docs/plans/student-work-card-plan.md): Text Editor, turned off above, stays as stored.
  await expect(card.locator('.af-sw-kind[data-value="writing"]')).toHaveAttribute('aria-checked', 'false');
  await card.locator('.af-sw-kind[data-value="files"]').click();
  await page.locator('[data-action="saveEditAssess"]').click();
  await expect
    .poll(() => page.evaluate(({ CID, LAB }) => getAssessmentStudentWork(CID, LAB).students_send, { CID, LAB }))
    .toBe('photos_files');
  const w = await page.evaluate(({ CID, LAB }) => getAssessmentStudentWork(CID, LAB), { CID, LAB });
  expect(w).toMatchObject({ students_send: 'photos_files', takes_photos: true, takes_writing: false });
});

test.describe('the phone', () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

  test('loads the rule too, and reads a piece the same way', async ({ page }) => {
    await page.goto('/login.html');
    await page.locator('#demo-mode-btn').click();
    await page.waitForURL(/teacher-mobile\//);
    await page.waitForFunction(() => typeof getAssessments === 'function' && getAssessments('sci8').length > 0);
    const got = await page.evaluate(
      ({ CID, LAB }) => ({
        kinds: WorkKinds.of(getAssessmentStudentWork(CID, LAB)),
        any: WorkKinds.anyOn(WorkKinds.of(getAssessmentStudentWork(CID, LAB))),
      }),
      { CID, LAB },
    );
    expect(got.kinds).toEqual({ photos: true, files: false, writing: true, recording: false, link: false });
    expect(got.any).toBe(true);
  });
});

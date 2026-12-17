/**
 * A teacher's Add Work with a Word file (docs/plans/word-files-plan.md, slice 2; Colin, Dec 1 2026: "keep the
 * original word file as a download for teachers"). Demo Mode, Science 8's Cell Microscope Lab, at 1366 x 900, with
 * the live site's CSP: the grader's Add Work for a student with nothing in takes a real Mac Word file, turns it
 * into writing in the browser (mammoth.js, fetched only then), hands it in with its picture as a photo, and offers
 * Download the Word File, which saves the very file chosen. An older .doc is refused with its steps.
 */
import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { demoStudentPageOff } from './demo-student-page-off.js';
import { appBooted } from './app-booted.js';

test.beforeEach(({ page }) => demoStudentPageOff(page));
test.use({ viewport: { width: 1366, height: 900 } });

const LAB = 'sci8a1';
const LETTER = readFileSync('tests/fixtures/docx/mac-word-letter.docx');
const docx = (name, buffer) => ({
  name,
  mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  buffer,
});

async function openForNotIn(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => {
    var cid = typeof getActiveCourse === 'function' && getActiveCourse();
    return !!cid && getAssessments(cid).some(a => a.id === 'sci8a1');
  });
  const sid = await page.evaluate(LAB => {
    const cid = getActiveCourse();
    const a = getAssessments(cid).find(x => x.id === LAB);
    const sid = sortStudents(getStudents(cid), 'lastName')
      .map(s => s.id)
      .find(id => !getStudentSubmission(cid, id, LAB) && getAssignmentStatus(cid, id, LAB) !== 'EXC');
    const keys = [...new Set((getScores(cid)[sid] || []).filter(e => e.assessmentId === LAB).map(e => e.tagId))];
    Grader.setOverallComment(cid, sid, LAB, '');
    getRubricCheckIds(cid, sid, LAB).forEach(id => Grader.setTick(cid, sid, LAB, id, false));
    if (keys.length) Grader.clearScore(cid, getScores(cid), sid, a, keys);
    setStudentPageSwitch(cid, true, 'on_return');
    const work = getCourseSubmissions(cid);
    work.course.send_work = true;
    saveDemoStudentWork(cid, work);
    return sid;
  }, LAB);
  await page.goto('/gradebook');
  await page.waitForSelector('#dock-mount nav', { timeout: 10000 });
  const cell = page.locator('.gb-scores-cell[data-sid="' + sid + '"][data-aid="' + LAB + '"]');
  await cell.scrollIntoViewIfNeeded();
  await cell.click();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await expect(dialog).toBeVisible();
  return { sid, dialog };
}

test("a Word file becomes the student's writing, its picture a photo, and the Word file itself downloads", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const { dialog } = await openForNotIn(page);
  const pane = dialog.locator('.grader-addwork');
  await expect(pane).toBeVisible();
  expect(await page.evaluate(() => typeof window.mammoth)).toBe('undefined');
  await pane.locator('.grader-work-files').setInputFiles(docx('My Letter Final.docx', LETTER));

  // The writing is the work's first page, its picture a photo after it.
  const sheet = dialog.locator('.grader-work-writing');
  await expect(sheet.locator('h1')).toHaveText('A Letter From the Home Front', { timeout: 20000 });
  await expect(sheet.locator('ul ul li')).toHaveText('We burn the fence');
  expect(await sheet.innerHTML()).not.toMatch(/style=|font-family|<img/i);
  await expect(dialog.locator('.grader-work-what')).toHaveAttribute('title', /Writing · 1 photo/);

  // Download the Word File saves the very file chosen.
  const button = dialog.getByRole('button', { name: 'Download the Word File' });
  await expect(button).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
  expect(download.suggestedFilename()).toBe('My Letter Final.docx');
  const saved = readFileSync(await download.path());
  expect(Buffer.compare(saved, LETTER)).toBe(0);
  expect(errors).toEqual([]);
});

test('an older .doc is refused with its steps, and nothing is added', async ({ page }) => {
  const { sid, dialog } = await openForNotIn(page);
  const pane = dialog.locator('.grader-addwork');
  const ole = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0]);
  await pane
    .locator('.grader-work-files')
    .setInputFiles({ name: 'letter old.doc', mimeType: 'application/msword', buffer: ole });
  await expect(
    dialog.getByText('That is an older Word file (.doc). Save it as a Word Document (.docx), then add it.'),
  ).toBeVisible({
    timeout: 15000,
  });
  expect(
    await page.evaluate(({ sid, LAB }) => getStudentSubmission(getActiveCourse(), sid, LAB), { sid, LAB }),
  ).toBeNull();
});

/* Keep Pages and .doc (shared/kept-file.ts, behind the build flag keepFile; Colin, Dec 1 2026): Demo Mode's sample
   class has one older Word file a student handed in as it is (shared/seed-kept-file.ts). The grader shows it as a
   download named for what it is, with a plain line that it can't be marked up, and its line says what came in.
   The flag gates only what students are offered: with it off, a kept file that exists shows the same way. */
async function openKept(page, flag) {
  await page.addInitScript(on => localStorage.setItem('fv-build-keepFile', on ? '1' : '0'), flag);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => {
    var cid = typeof getActiveCourse === 'function' && getActiveCourse();
    return !!cid && getAssessments(cid).some(a => a.id === 'sci8a4');
  });
  await page.evaluate(flag => {
    const cid = getActiveCourse();
    setStudentPageSwitch(cid, true, 'on_return');
    const work = getCourseSubmissions(cid);
    work.course.send_work = true;
    if (!flag) {
      // The flag is off, so nothing is seeded: the same submission put in by hand, as a server would list it.
      const at = new Date().toISOString();
      work.submissions.push({
        id: 'demo-sub-st12-kept',
        assessment_id: 'sci8a4',
        enrollment_id: 'st12',
        version: 1,
        state: 'sent',
        sent_by: 'student',
        on_paper: false,
        is_late: false,
        note: null,
        created_at: at,
        sent_at: at,
        files: [],
        writing: null,
        kept: { kind: 'doc', bytes: 19456 },
      });
    }
    saveDemoStudentWork(cid, work);
  }, flag);
  await page.goto('/gradebook');
  await page.waitForSelector('#dock-mount nav', { timeout: 10000 });
  const cell = page.locator('.gb-scores-cell[data-sid="st12"][data-aid="sci8a4"]');
  await cell.scrollIntoViewIfNeeded();
  await cell.click();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

test('a kept .doc: the grader names it, says it cannot be marked up, and downloads it named for what it is', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const dialog = await openKept(page, true);
  const kept = dialog.getByRole('region', { name: 'Older Word File' });
  await expect(kept.getByRole('heading', { name: 'Older Word File' })).toBeVisible();
  await expect(kept.locator('.kept-file-line')).toHaveText(
    'It can’t be marked up in FullVision. Download it to read it in Word.',
  );
  await expect(dialog.locator('.grader-work-what')).toHaveAttribute('title', /Older Word File/);
  const button = kept.getByRole('button', { name: 'Download the Word File' });
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
  expect(download.suggestedFilename()).toMatch(/^KMT .* - .+\.doc$/);
  const saved = readFileSync(await download.path());
  expect(Buffer.compare(saved, readFileSync('assets/sample-files/home-front-letter.doc'))).toBe(0);
  expect(errors).toEqual([]);
});

test('flag off: a kept file still shows to the teacher, named, and downloads (the flag gates only what students are offered)', async ({
  page,
}) => {
  const dialog = await openKept(page, false);
  const kept = dialog.getByRole('region', { name: 'Older Word File' });
  await expect(kept.locator('.kept-file-line')).toHaveText(
    'It can’t be marked up in FullVision. Download it to read it in Word.',
  );
  await expect(dialog.locator('.grader-work-what')).toHaveAttribute('title', /Older Word File/);
  await expect(dialog.getByText('Handed in on paper. Grade it from the paper.')).toHaveCount(0);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    kept.getByRole('button', { name: 'Download the Word File' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.doc$/);
});

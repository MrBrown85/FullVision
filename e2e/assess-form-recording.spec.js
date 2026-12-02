import { test, expect } from '@playwright/test';
import { demoStudentPageOff } from './demo-student-page-off.js';

/* A7 (docs/plans/audio-submissions-plan.md): New Assessment's Student Work card gains the recording rows (behind
   `recordings`) and the group rows (behind `workTogether`), and the "<First> Sees" preview gains what the student
   will see. Boards 50 and 68. Demo Mode. */

const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';
const SHOTS = process.env.A7_SHOTS || '';

test.beforeEach(({ page }) => demoStudentPageOff(page));

const flagsOn = page =>
  page.addInitScript(() => {
    localStorage.setItem('fv-build-recordings', '1');
    localStorage.setItem('fv-build-workTogether', '1');
  });

async function openForm(page, width = 1366) {
  await page.setViewportSize({ width, height: 1000 });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.waitForFunction(() => getAssessments('sci8').length > 0);
  const aid = await page.evaluate(() => {
    setStudentPageSwitch('sci8', true);
    setCourseSendWork('sci8', { send_work: true });
    return getAssessments('sci8').find(a => a.title === 'Science Fair Proposal').id;
  });
  await editForm(page, aid);
  return aid;
}

async function editForm(page, aid) {
  await page.goto('/assignments?course=sci8');
  await page.waitForSelector('#ac-' + aid);
  await page.evaluate(id => document.querySelector(`[data-action="editAssess"][data-aid="${id}"]`).click(), aid);
  await expect(page.locator('#af-title')).toBeVisible();
}

const card = page => page.locator('.af-card-work');
const press = (page, field, value) => card(page).locator(`[data-field="${field}"][data-value="${value}"]`).click();
const chosen = (page, field) => card(page).locator(`[data-field="${field}"][aria-checked="true"]`);

// Every row and every control sits inside the list: nothing runs out of the fixed-width panel.
async function expectFits(page) {
  const out = await page.evaluate(() => {
    const list = document.querySelector('.af-work-list').getBoundingClientRect();
    const peek = document.querySelector('.af-work-peek').getBoundingClientRect();
    const bad = [];
    document
      .querySelectorAll('.af-work-list .seg-btn, .af-work-list .af-rec-num, .af-work-list .af-rec-q')
      .forEach(el => {
        const r = el.getBoundingClientRect();
        if (r.width && (r.left < list.left - 0.5 || r.right > list.right + 0.5)) bad.push(el.textContent || el.id);
      });
    document.querySelectorAll('.af-peek-btn').forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.left < peek.left - 0.5 || r.right > peek.right + 0.5) bad.push('peek ' + el.textContent);
      if (el.scrollWidth > el.clientWidth + 1) bad.push('clipped ' + el.textContent);
    });
    const body = document.querySelector('.af-work-body');
    return { bad, over: body.scrollWidth - body.clientWidth };
  });
  expect(out.bad).toEqual([]);
  expect(out.over).toBeLessThanOrEqual(0);
}

test('with both flags off the card has no new rows and the preview is as it was', async ({ page }) => {
  // On by default since Dec 1 2026: this is the device that turned both off (?fv-build-off=recordings,workTogether).
  await page.addInitScript(() => {
    localStorage.setItem('fv-build-recordings', '0');
    localStorage.setItem('fv-build-workTogether', '0');
  });
  await openForm(page);
  await expect(card(page).locator('.af-rec-block')).toHaveCount(0);
  await expect(card(page).locator('.af-work-q')).toHaveText(['Do Students Send You Their Work?']);
  await press(page, 'students_send', 'photos_files');
  await expect(card(page).locator('.af-work-peek')).not.toContainText('Record Here');
  await expect(card(page).locator('.af-work-peek')).not.toContainText('Work Together');
});

for (const width of [1366, 1536, 1920]) {
  for (const wide of [false, true]) {
    test(`the recording rows, the group rows and the preview fit at ${width} wide${wide ? ' in a wide font' : ''}`, async ({
      page,
    }) => {
      await flagsOn(page);
      await openForm(page, width);
      if (wide) await page.addStyleTag({ content: WIDE });
      // Board 68: the group row shows on an Individual piece with the first row still No.
      await expect(chosen(page, 'students_send')).toHaveText('No');
      await expect(card(page).locator('[data-work-row="takes_recording"] .af-rec-new')).toHaveText('New');
      await expect(card(page).locator('[data-work-row="self_groups"] .af-rec-new')).toHaveText('New');
      await expect(card(page).locator('[data-work-row="takes_recording"]')).not.toContainText('About How Long?');
      await expect(card(page).locator('[data-work-row="self_groups"]')).not.toContainText('How Many in a Group?');
      await expectFits(page);

      // Yes to a recording turns the first row to Yes, Photos or PDFs (plan, call 2).
      await press(page, 'takes_recording', 'yes');
      await expect(chosen(page, 'students_send')).toHaveText('Yes, Photos or PDFs');
      await expect(card(page).locator('[data-rec-sub]')).toHaveText([
        /About How Long\?/,
        /Can They Paste a Link Instead\?/,
      ]);
      await expect(chosen(page, 'takes_link')).toHaveText('Yes');
      // Individual: no Each Student.
      await expect(card(page).locator('[data-field="rec_target"]')).toHaveText(['In All', 'No Target']);
      await expect(chosen(page, 'rec_target')).toHaveText('No Target');
      await expect(card(page).locator('#af-rec-minutes')).toBeDisabled();
      await press(page, 'rec_target', 'all');
      await expect(card(page).locator('#af-rec-minutes')).toHaveValue('8');
      await card(page).locator('#af-rec-minutes').fill('12');

      await press(page, 'self_groups', 'ok');
      await expect(card(page).locator('[data-field="group_cap"]')).toHaveText(['Any Number', 'Up To']);
      await expect(card(page).locator('#af-rec-max')).toBeDisabled();
      await press(page, 'group_cap', 'upto');
      await expect(card(page).locator('#af-rec-max')).toHaveValue('3');
      await expectFits(page);

      const peek = card(page).locator('.af-work-peek');
      for (const t of [
        'Record Here',
        'Choose a File',
        'Use the Camera',
        'Paste a Link',
        'Work Together',
        'Start or Join a Group',
      ])
        await expect(peek).toContainText(t);
      await press(page, 'takes_link', 'no');
      await expect(peek).not.toContainText('Paste a Link');
      await press(page, 'takes_link', 'yes');
      await expectFits(page);

      // Pair: Each Student appears.
      await page.locator('.af-collab-btn[data-collab="pair"]').click();
      await expect(card(page).locator('[data-field="rec_target"]')).toHaveText(['In All', 'Each Student', 'No Target']);
      await press(page, 'rec_target', 'each');
      await expectFits(page);
      if (SHOTS && !wide) {
        await card(page).scrollIntoViewIfNeeded();
        await card(page).screenshot({ path: `${SHOTS}/50-student-work-${width}.png` });
      }
    });
  }
}

test('the answers are kept and shown again when the piece is edited', async ({ page }) => {
  await flagsOn(page);
  const aid = await openForm(page);
  await press(page, 'takes_recording', 'yes');
  await press(page, 'rec_target', 'all');
  await card(page).locator('#af-rec-minutes').fill('10');
  await press(page, 'takes_link', 'no');
  await press(page, 'self_groups', 'yes');
  await press(page, 'group_cap', 'upto');
  await card(page).locator('#af-rec-max').fill('4');
  await page.locator('[data-action="saveEditAssess"]').click();
  await expect(page.locator('#af-title')).toHaveCount(0);

  const kept = await page.evaluate(a => getAssessmentStudentWork('sci8', a), aid);
  expect(kept).toMatchObject({
    students_send: 'photos_files',
    takes_recording: true,
    recording_minutes: 10,
    recording_minutes_per: 'all',
    takes_link: false,
    self_groups: 'yes',
    self_group_max: 4,
  });

  await editForm(page, aid);
  await expect(chosen(page, 'takes_recording')).toHaveText('Yes');
  await expect(card(page).locator('#af-rec-minutes')).toHaveValue('10');
  await expect(chosen(page, 'takes_link')).toHaveText('No');
  await expect(chosen(page, 'self_groups')).toHaveText('Yes');
  await expect(chosen(page, 'group_cap')).toHaveText('Up To');
  await expect(card(page).locator('#af-rec-max')).toHaveValue('4');
});

test('a quiz hides the recording rows, the group rows and what the student sees of them', async ({ page }) => {
  await flagsOn(page);
  await openForm(page);
  await page.evaluate(() =>
    document.querySelector('[data-action="hideNewForm"], [data-action="cancelEditAssess"]')?.click(),
  );
  await page.goto('/assignments?course=sci8');
  await page.waitForSelector('[data-action="showNewForm"]');
  await page.locator('[data-action="showNewForm"]').first().click();
  await expect(card(page)).toBeVisible();
  await press(page, 'takes_recording', 'yes');
  await press(page, 'self_groups', 'yes');
  await expect(card(page).locator('.af-work-peek')).toContainText('Work Together');
  await press(page, 'students_send', 'quiz');
  await expect(card(page).locator('.af-rec-block')).toHaveCount(0);
  await expect(card(page).locator('.af-work-peek')).not.toContainText('Work Together');
  await expect(card(page).locator('.af-work-peek')).not.toContainText('Record Here');
  // Back to a piece that takes work: the recording is not still on.
  await press(page, 'students_send', 'photos');
  await expect(chosen(page, 'takes_recording')).toHaveText('No');
});

test('turning the first row back to No takes the recording back', async ({ page }) => {
  await flagsOn(page);
  await openForm(page);
  await press(page, 'takes_recording', 'yes');
  await press(page, 'students_send', 'nothing');
  await expect(chosen(page, 'takes_recording')).toHaveText('No');
  await expect(card(page).locator('.af-work-peek')).not.toContainText('Record Here');
});

test('a piece saved with both flags off keeps what it held', async ({ page }) => {
  await flagsOn(page);
  const aid = await openForm(page);
  await press(page, 'takes_recording', 'yes');
  await page.locator('[data-action="saveEditAssess"]').click();
  await expect(page.locator('#af-title')).toHaveCount(0);
  await page.evaluate(() => {
    localStorage.setItem('fv-build-recordings', '0');
    localStorage.setItem('fv-build-workTogether', '0');
  });
  await page.reload();
  await editForm(page, aid);
  await press(page, 'students_send', 'photos');
  await page.locator('[data-action="saveEditAssess"]').click();
  await expect(page.locator('#af-title')).toHaveCount(0);
  expect(await page.evaluate(a => getAssessmentStudentWork('sci8', a).takes_recording, aid)).toBe(true);
});

// Board 68: groups on an Individual piece that sends photos, no recording. Pictures for a reviewer (A7_SHOTS=<folder>).
test('board 68: the group row alone', async ({ page }) => {
  test.skip(!SHOTS, 'pictures only');
  await flagsOn(page);
  await openForm(page, 1366);
  await press(page, 'students_send', 'photos_files');
  await press(page, 'self_groups', 'ok');
  await card(page).scrollIntoViewIfNeeded();
  await card(page).screenshot({ path: `${SHOTS}/68-student-work-1366.png` });
});

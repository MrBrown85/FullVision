import { test, expect } from '@playwright/test';
import { demoStudentPageOff } from './demo-student-page-off.js';
import { appBooted } from './app-booted.js';

/* The Student Work card on New / Edit Assessment, redrawn (docs/plans/student-work-card-plan.md, F1 and F2; board
   "Student Work on the Assessment Form"). Demo Mode. Ported from the card's earlier specs (assess-form-recording,
   the recording and group rows; assessment-student-work, the card's answers kept). */

const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';
const SHOTS = process.env.SW_SHOTS || '';

test.beforeEach(({ page }) => demoStudentPageOff(page));

async function openForm(page, { width = 1366, height = 900, title = 'Science Fair Proposal' } = {}) {
  await page.setViewportSize({ width, height });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => getAssessments('sci8').length > 0);
  const aid = await page.evaluate(t => {
    setStudentPageSwitch('sci8', true);
    setCourseSendWork('sci8', { send_work: true });
    return getAssessments('sci8').find(a => a.title === t).id;
  }, title);
  await editForm(page, aid);
  return aid;
}

async function editForm(page, aid) {
  await page.goto('/assignments?course=sci8');
  await page.waitForSelector('#ac-' + aid);
  await page.evaluate(id => document.querySelector(`[data-action="editAssess"][data-aid="${id}"]`).click(), aid);
  await expect(page.locator('#af-title')).toBeVisible();
}

async function setDue(page, day) {
  await page.locator('#af-due').fill(day);
  await page.locator('#af-due').dispatchEvent('change');
  await page.evaluate(() => AssignFormWork._refreshFormWorkCard());
}

async function save(page) {
  await page.locator('[data-action="saveEditAssess"]').click();
  await expect(page.locator('#af-title')).toHaveCount(0);
}

const card = page => page.locator('.af-card-work');
const qs = page => card(page).locator('.af-sw-q');
const press = (page, field, value) => card(page).locator(`[data-field="${field}"][data-value="${value}"]`).click();
const chosen = (page, field) => card(page).locator(`[data-field="${field}"][aria-checked="true"]`);
const tick = (page, kind) => card(page).locator(`.af-sw-kind[data-value="${kind}"]`);
const peek = page => card(page).locator('.af-work-peek');
const kept = (page, aid) => page.evaluate(a => getAssessmentStudentWork('sci8', a), aid);

// Every control sits in the list, the answers share one left edge and one width, and nothing is clipped.
async function expectAnswerColumn(page) {
  const out = await page.evaluate(() => {
    const list = document.querySelector('.af-sw-list').getBoundingClientRect();
    const bad = [];
    const answers = [...document.querySelectorAll('.af-sw-answer')].map(a => a.getBoundingClientRect());
    answers.forEach(r => {
      if (Math.abs(r.left - answers[0].left) > 0.5) bad.push('left ' + r.left + ' vs ' + answers[0].left);
      if (Math.abs(r.width - answers[0].width) > 0.5) bad.push('width ' + r.width + ' vs ' + answers[0].width);
      if (r.right > list.right + 0.5) bad.push('out of the list');
    });
    document.querySelectorAll('.af-sw-list .seg, .af-card-work .af-sw-kind, .af-sw-step, .af-sw-date').forEach(el => {
      const r = el.getBoundingClientRect();
      if (Math.abs(r.height - 32) > 0.5) bad.push('height ' + r.height + ' ' + el.className);
    });
    document.querySelectorAll('.af-sw-list .seg-btn, .af-card-work .af-sw-kind-name, .af-peek-btn').forEach(el => {
      if (el.scrollWidth > el.clientWidth + 1) bad.push('clipped ' + el.textContent);
    });
    const body = document.querySelector('.af-work-body');
    if (body.scrollWidth > body.clientWidth) bad.push('the card scrolls sideways');
    return bad;
  });
  expect(out).toEqual([]);
}

test('at rest one row; on Yes the five ticks, the late row and the feedback row, and the answers are kept', async ({
  page,
}) => {
  const aid = await openForm(page);
  await expect(card(page).locator('.af-card-title')).toHaveText('Student Work');
  await expect(qs(page)).toHaveText(['Do Students Send You Their Work?']);
  await expect(card(page).locator('[data-field="students_send"]')).toHaveText(['No', 'Yes']);
  await expect(chosen(page, 'students_send')).toHaveText('No');
  // No group switch while nothing is sent.
  await expect(page.locator('#af-own-groups')).toHaveCount(0);

  await setDue(page, '2026-11-20');
  await press(page, 'students_send', 'yes');
  await expect(qs(page)).toHaveText([
    'Do Students Send You Their Work?',
    'What Can They Send?',
    'Can Students Send It Late?',
    'Assignment Close Date (optional)',
    'Can Students Read Your Feedback?',
  ]);
  await expect(card(page).locator('.af-sw-kind')).toHaveText(['Photos', 'Files', 'Text Editor', 'Recording', 'Link']);
  // Yes starts at Photos, Files and Text Editor, as the piece has always taken.
  await expect(card(page).locator('.af-sw-kind[aria-checked="true"]')).toHaveText(['Photos', 'Files', 'Text Editor']);
  await expect(chosen(page, 'late')).toHaveText('Yes');
  await expect(card(page).locator('#af-accept-until')).toHaveValue('');
  await expect(chosen(page, 'students_see_markup')).toHaveText('Yes');
  await expect(card(page).locator('text=New')).toHaveCount(0);
  await expect(card(page)).not.toContainText('Who Sends');
  await expect(card(page)).not.toContainText('Quiz');

  await card(page).locator('#af-accept-until').fill('2026-12-04');
  await card(page).locator('#af-accept-until').dispatchEvent('change');
  await press(page, 'students_see_markup', 'no');
  await save(page);
  expect(await kept(page, aid)).toMatchObject({
    students_send: 'photos_files',
    after_due: 'until',
    accept_until: '2026-12-04',
    group_work: 'each',
    students_see_markup: false,
  });

  // Back in: the box shows the day; emptying it keeps the piece open (Yes, Marked Late); No closes it at the due date.
  await editForm(page, aid);
  await expect(card(page).locator('#af-accept-until')).toHaveValue('2026-12-04');
  await card(page).locator('#af-accept-until').fill('');
  await card(page).locator('#af-accept-until').dispatchEvent('change');
  await save(page);
  expect(await kept(page, aid)).toMatchObject({ after_due: 'keep', accept_until: null });
  await editForm(page, aid);
  await press(page, 'late', 'no');
  await expect(qs(page)).not.toContainText(['Assignment Close Date (optional)']);
  await save(page);
  expect((await kept(page, aid)).after_due).toBe('stop');
});

test('a close date before the due date is refused, said in the field, and holds the Save', async ({ page }) => {
  const aid = await openForm(page);
  await setDue(page, '2026-11-20');
  await press(page, 'students_send', 'yes');
  const box = card(page).locator('#af-accept-until');
  await box.fill('2026-11-10');
  await box.dispatchEvent('change');
  await expect(box).toHaveAttribute('aria-invalid', 'true');
  await expect(card(page).locator('#af-accept-until-hint')).toHaveText('Choose the due date or a later day.');
  await page.locator('[data-action="saveEditAssess"]').click();
  // Not saved: the form stays, the keyboard is on the box.
  await expect(page.locator('#af-title')).toBeVisible();
  await expect(box).toBeFocused();
  await box.fill('2026-11-27');
  await box.dispatchEvent('change');
  await expect(box).not.toHaveAttribute('aria-invalid', 'true');
  await save(page);
  expect(await kept(page, aid)).toMatchObject({ after_due: 'until', accept_until: '2026-11-27' });
  // A day refused, then the due date moved earlier: the day is taken as typed, and Save goes ahead.
  await editForm(page, aid);
  await box.fill('2026-11-18');
  await box.dispatchEvent('change');
  await expect(box).toHaveAttribute('aria-invalid', 'true');
  await setDue(page, '2026-11-15');
  await expect(box).not.toHaveAttribute('aria-invalid', 'true');
  await expect(box).toHaveValue('2026-11-18');
  await save(page);
  expect(await kept(page, aid)).toMatchObject({ after_due: 'until', accept_until: '2026-11-18' });
  // The due date moved past it in the top card: the card says so before Save.
  await editForm(page, aid);
  await setDue(page, '2026-12-01');
  await expect(card(page).locator('#af-accept-until')).toHaveAttribute('aria-invalid', 'true');
  await page.locator('[data-action="saveEditAssess"]').click();
  await expect(page.locator('#af-title')).toBeVisible();
});

test('No keeps the ticks: Yes again brings a recording-only piece back as it was', async ({ page }) => {
  const aid = await openForm(page);
  await press(page, 'students_send', 'yes');
  await tick(page, 'recording').click();
  await tick(page, 'photos').click();
  await tick(page, 'files').click();
  await tick(page, 'writing').click();
  await expect(card(page).locator('.af-sw-kind[aria-checked="true"]')).toHaveText(['Recording']);
  await press(page, 'students_send', 'nothing');
  await press(page, 'students_send', 'yes');
  await expect(card(page).locator('.af-sw-kind[aria-checked="true"]')).toHaveText(['Recording']);
  await press(page, 'students_send', 'nothing');
  await save(page);
  expect(await kept(page, aid)).toMatchObject({ students_send: 'nothing', takes_recording: true, takes_photos: false });
  // A No piece is not shown as taking a recording.
  await expect(page.locator('#ac-' + aid + ' .aa-chip')).toHaveCount(0);
});

test('with both flags off: no Recording or Link tick, no group switch, and a saved recording is kept', async ({
  page,
}) => {
  const aid = await openForm(page);
  await press(page, 'students_send', 'yes');
  await tick(page, 'recording').click();
  await save(page);
  // The device that turned both off (?fv-build-off=recordings,workTogether).
  await page.evaluate(() => {
    localStorage.setItem('fv-build-recordings', '0');
    localStorage.setItem('fv-build-workTogether', '0');
  });
  await page.reload();
  await editForm(page, aid);
  await expect(card(page).locator('.af-sw-kind')).toHaveText(['Photos', 'Files', 'Text Editor']);
  await expect(page.locator('#af-own-groups')).toHaveCount(0);
  await expect(peek(page)).not.toContainText('Record Here');
  await expect(peek(page)).not.toContainText('Work Together');
  await tick(page, 'files').click();
  await save(page);
  expect(await kept(page, aid)).toMatchObject({ students_send: 'photos', takes_recording: true });
});

test('the late row needs a due date, and a late value it does not offer is kept until the row is pressed', async ({
  page,
}) => {
  const aid = await openForm(page);
  await page.evaluate(a => {
    const w = getCourseSubmissions('sci8');
    w.assessments = (w.assessments || []).filter(x => x.id !== a);
    w.assessments.push({ id: a, students_send: 'photos', after_due: 'term', accept_until: null });
    saveDemoStudentWork('sci8', w);
  }, aid);
  await editForm(page, aid);
  await setDue(page, '');
  await expect(qs(page)).not.toContainText(['Can Students Send It Late?']);
  await setDue(page, '2026-11-20');
  await expect(chosen(page, 'late')).toHaveText('Yes');
  await save(page);
  expect((await kept(page, aid)).after_due).toBe('term');
  // No, then Yes again, gives back what it held.
  await editForm(page, aid);
  await press(page, 'late', 'no');
  await press(page, 'late', 'yes');
  await save(page);
  expect((await kept(page, aid)).after_due).toBe('term');
});

test('the ticks: the last one on stays on, and "<First> Sees" follows them and lights the one pointed at', async ({
  page,
}) => {
  const aid = await openForm(page);
  await press(page, 'students_send', 'yes');
  const buttons = peek(page).locator('.af-peek-btn');
  await expect(buttons).toHaveText(['Use the Camera', 'Choose a File', 'Write It Here']);

  await tick(page, 'photos').click();
  await tick(page, 'writing').click();
  await expect(buttons).toHaveText(['Choose a File']);
  await expect(tick(page, 'files')).toHaveAttribute('aria-disabled', 'true');
  await tick(page, 'files').click({ force: true });
  await expect(tick(page, 'files')).toHaveAttribute('aria-checked', 'true');

  await tick(page, 'link').click();
  await tick(page, 'files').click();
  await expect(card(page).locator('.af-sw-kind[aria-checked="true"]')).toHaveText(['Link']);
  await expect(buttons).toHaveText(['Paste a Link']);

  await tick(page, 'recording').click();
  await tick(page, 'photos').click();
  await expect(buttons).toHaveText(['Record Here', 'Choose a File', 'Use the Camera', 'Paste a Link']);
  await tick(page, 'photos').hover();
  await expect(peek(page).locator('[data-peek="photos"]')).toHaveClass(/is-hot/);
  await tick(page, 'link').focus();
  await expect(peek(page).locator('[data-peek="link"]')).toHaveClass(/is-hot/);
  await expect(peek(page).locator('[data-peek="photos"]')).not.toHaveClass(/is-hot/);

  await save(page);
  const k = await kept(page, aid);
  // Photos on is the default and needs no key; Text Editor off is kept.
  expect(k.takes_photos).not.toBe(false);
  expect(k).toMatchObject({ students_send: 'photos', takes_writing: false, takes_recording: true, takes_link: true });
  await editForm(page, aid);
  await expect(card(page).locator('.af-sw-kind[aria-checked="true"]')).toHaveText(['Photos', 'Recording', 'Link']);
});

test('Maximum Length: No Limit until set, In All by default for a pair, kept as typed', async ({ page }) => {
  const aid = await openForm(page);
  await press(page, 'students_send', 'yes');
  await tick(page, 'recording').click();
  await expect(qs(page)).toContainText(['Maximum Length']);
  const len = card(page).locator('#af-rec-minutes');
  await expect(len).toHaveValue('No Limit');
  await expect(card(page).locator('[data-field="rec_len"][data-value="down"]')).toBeDisabled();
  await expect(card(page).locator('[data-field="rec_per"]')).toHaveCount(0);
  await press(page, 'rec_len', 'up');
  await expect(len).toHaveValue('8 Min');
  // Individual: no In All / Each Student.
  await expect(card(page).locator('[data-field="rec_per"]')).toHaveCount(0);
  await page.locator('.af-collab-btn[data-collab="pair"]').click();
  await expect(card(page).locator('[data-field="rec_per"]')).toHaveText(['In All', 'Each Student']);
  await expect(chosen(page, 'rec_per')).toHaveText('In All');
  await len.fill('12');
  await len.press('Tab');
  await expect(len).toHaveValue('12 Min');
  await save(page);
  expect(await kept(page, aid)).toMatchObject({
    takes_recording: true,
    recording_minutes: 12,
    recording_minutes_per: 'all',
  });
  // Down to nothing is No Limit.
  await editForm(page, aid);
  await len.fill('1');
  await len.press('Tab');
  await press(page, 'rec_len', 'down');
  await expect(len).toHaveValue('No Limit');
});

test('the group switches sit in the Students row, and group work is saved as shared for new group pieces', async ({
  page,
}) => {
  const aid = await openForm(page);
  await press(page, 'students_send', 'yes');
  const own = page.locator('#af-own-groups');
  await expect(own).toBeVisible();
  await expect(own.locator('.af-own-name')).toHaveText(['Students Make Their Own Groups']);
  await own.locator('#af-own-on').check();
  await expect(own.locator('.af-own-name')).toHaveText(['Students Make Their Own Groups', 'With My Permission']);
  await expect(own.locator('#af-own-perm')).toBeChecked();
  await expect(peek(page)).toContainText('Start or Join a Group');

  await page.locator('.af-collab-btn[data-collab="pair"]').click();
  await expect(own.locator('.af-own-name').first()).toHaveText('Students Make Their Own Pairs');
  await expect(own.locator('#af-own-max')).toHaveCount(0);
  await page.locator('.af-collab-btn[data-collab="group"]').click();
  await expect(own.locator('#af-own-max')).toHaveValue('Any Number');
  await own.locator('[data-own-step="up"]').click();
  await expect(own.locator('#af-own-max')).toHaveValue('Up To 3');
  await own.locator('#af-own-perm').uncheck();
  await save(page);
  expect(await kept(page, aid)).toMatchObject({ self_groups: 'yes', self_group_max: 3, group_work: 'group' });

  await editForm(page, aid);
  await expect(page.locator('#af-own-on')).toBeChecked();
  await expect(page.locator('#af-own-perm')).not.toBeChecked();
  await expect(page.locator('#af-own-max')).toHaveValue('Up To 3');
});

test('a group piece stored as Each Student keeps it', async ({ page }) => {
  const aid = await openForm(page);
  await page.locator('.af-collab-btn[data-collab="group"]').click();
  await press(page, 'students_send', 'yes');
  await save(page);
  expect((await kept(page, aid)).group_work).toBe('group');
  await page.evaluate(a => {
    const w = getCourseSubmissions('sci8');
    w.assessments.find(x => x.id === a).group_work = 'each';
    saveDemoStudentWork('sci8', w);
  }, aid);
  await editForm(page, aid);
  await press(page, 'students_see_markup', 'no');
  await save(page);
  expect((await kept(page, aid)).group_work).toBe('each');
});

test('by keyboard: Tab reaches each answer, Space presses it, and the keyboard stays on it', async ({ page }) => {
  await openForm(page);
  await card(page).locator('[data-field="students_send"][data-value="yes"]').focus();
  await page.keyboard.press('Space');
  await expect(chosen(page, 'students_send')).toHaveText('Yes');
  await expect(card(page).locator('[data-field="students_send"][data-value="yes"]')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(tick(page, 'photos')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(tick(page, 'photos')).toHaveAttribute('aria-checked', 'false');
  await expect(tick(page, 'photos')).toBeFocused();
});

for (const [width, height] of [
  [769, 800],
  [1280, 800],
  [1366, 640],
  [1536, 740],
  [1920, 950],
]) {
  for (const wide of [false, true]) {
    for (const dark of wide ? [false] : [false, true]) {
      test(`the answer column holds at ${width} × ${height}${wide ? ' in a wide font' : ''}${dark ? ', dark' : ''}`, async ({
        page,
      }) => {
        if (dark) await page.emulateMedia({ colorScheme: 'dark' });
        await openForm(page, { width, height });
        if (wide) await page.addStyleTag({ content: WIDE });
        await setDue(page, '2026-11-20');
        await page.locator('.af-collab-btn[data-collab="pair"]').click();
        await press(page, 'students_send', 'yes');
        await tick(page, 'recording').click();
        await tick(page, 'link').click();
        await press(page, 'rec_len', 'up');
        await page.locator('#af-own-on').check();
        await expectAnswerColumn(page);
        if (SHOTS && !wide) {
          await card(page).scrollIntoViewIfNeeded();
          await card(page).screenshot({ path: `${SHOTS}/card-${width}${dark ? '-dark' : ''}.png` });
          await page
            .locator('.af-students-row')
            .screenshot({ path: `${SHOTS}/students-${width}${dark ? '-dark' : ''}.png` });
        }
      });
    }
  }
}

/* The form's Save with a grade question first (teacher/grade-change.js, termCrossed): a piece with no date assigned
   given one after a term's end leaves that term, so the form asks. Cancel keeps the form and saves nothing, the
   Student Work card included; the question's Yes saves both. */
test('a date assigned set across a term end asks first, and the Student Work card saves only on Yes', async ({
  page,
}) => {
  const aid = await openForm(page);
  const d = await page.evaluate(a => {
    const day = n => {
      const t = new Date(courseToday('sci8') + 'T12:00:00Z');
      t.setUTCDate(t.getUTCDate() + n);
      return t.toISOString().slice(0, 10);
    };
    saveReportingTerms('sci8', [
      { ordinal: 1, label: 'Term 1', starts_on: day(-60), ends_on: day(10) },
      { ordinal: 2, label: 'Term 2', starts_on: day(11), ends_on: day(80) },
    ]);
    const list = getAssessments('sci8');
    const p = list.find(x => x.id === a);
    delete p.date;
    delete p.dateAssigned;
    delete p.dueDate;
    saveAssessments('sci8', list);
    return { assigned: day(20), due: day(25), close: day(30) };
  }, aid);
  await editForm(page, aid);
  await page.locator('#af-date-assigned').fill(d.assigned);
  await setDue(page, d.due);
  await press(page, 'students_send', 'yes');
  await card(page).locator('#af-accept-until').fill(d.close);
  await card(page).locator('#af-accept-until').dispatchEvent('change');
  const ask = page.locator('.confirm-overlay');

  await page.locator('[data-action="saveEditAssess"]').click();
  await expect(ask).toBeVisible();
  await ask.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('#af-title')).toBeVisible();
  expect((await kept(page, aid)).students_send).toBe('nothing');
  // The card is as it was typed.
  await expect(card(page).locator('#af-accept-until')).toHaveValue(d.close);

  await page.locator('[data-action="saveEditAssess"]').click();
  await expect(ask).toBeVisible();
  await ask.locator('#confirm-ok-btn').click();
  await expect(page.locator('#af-title')).toHaveCount(0);
  expect(await kept(page, aid)).toMatchObject({
    students_send: 'photos_files',
    after_due: 'until',
    accept_until: d.close,
  });
  expect(await page.evaluate(a => getAssessments('sci8').find(x => x.id === a).dueDate, aid)).toBe(d.due);
});

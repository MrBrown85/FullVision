import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';
import { mockAuth } from './helpers.js';
import { PHONE, TODAY, serve } from './student-card-fake.js';
import { fakeStudentSubmit, sampleCard, CECE, OMAR } from '../tests/helpers/fake-student-submit.js';

/* Take Back a returned grade (docs/decisions/2026-12-16-take-back-a-return.md; teacher/take-back-ui.ts,
   shared/data-take-back.ts). A signed-in teacher with the e2e fake server, and Cece's card served by the
   student-submit function's own handler, whose `page` is what student_submit.page sends for the teacher's data
   (StudentView.reply; tests/student-view.test.js holds the two equal, and the SQL rehearsal holds the SQL). What is
   proved: what the student sees, and the calls the server receives. */

test.use({ viewport: { width: 1366, height: 900 } });

const id = n => 'e2e00000-0000-4000-8000-' + String(n).padStart(12, '0');
const CID = id(1);
const SUBJECT = id(40);
const SECTION = id(41);
const TAG = id(51);
const ESSAY = id(32);
const NOTE = 'Your thesis is clear and well supported.';

const student = (sid, first, last) => ({
  id: sid,
  firstName: first,
  lastName: last,
  preferred: first,
  pronouns: '',
  studentNumber: '',
  email: '',
  dateOfBirth: '',
  designations: [],
  enrolledDate: '',
  attendance: [],
  sortName: last + ' ' + first,
});
const SEED = {
  cid: CID,
  course: { id: CID, name: 'History 12', gradingSystem: 'proficiency', calcMethod: 'mostRecent', gradeLevel: '12' },
  students: [student(OMAR, 'Omar', 'Adeyemi'), student(CECE, 'Cece', 'Zhou')],
  assessments: [{ id: ESSAY, title: 'DBQ Essay', date: '2026-10-05', type: 'summative', tagIds: [TAG] }],
  scores: {
    [CECE]: [{ assessmentId: ESSAY, tagId: TAG, score: 3, note: NOTE }],
    [OMAR]: [{ assessmentId: ESSAY, tagId: TAG, score: 2 }],
  },
  learningMap: {
    _flatVersion: 2,
    subjects: [{ id: SUBJECT, name: 'History 12', color: '#0891b2' }],
    sections: [
      {
        id: SECTION,
        subject: SUBJECT,
        name: 'Using Evidence',
        shortName: 'Evidence',
        color: '#0891b2',
        tags: [{ id: TAG, label: 'Use Evidence', text: '', color: '#0891b2', subject: SUBJECT }],
      },
    ],
  },
};

/* The teacher's fake server: the class holds grades (When I Return Them); return_grades and take_back_return answer
   as the database does; the class's rows are read back as the device keeps them (the shared cases hold the device's
   rule and the SQL's equal). */
async function teacher(page, returnGrades = 'on_return') {
  await mockAuth(page);
  await page.addInitScript(
    ([seed, rg]) => {
      if (!localStorage.getItem('gb-courses')) {
        const cid = seed.cid;
        localStorage.setItem('gb-courses', JSON.stringify({ [cid]: seed.course }));
        localStorage.setItem('gb-config', JSON.stringify({ activeCourse: cid }));
        localStorage.setItem('gb-lastActiveCourse', cid);
        localStorage.setItem('gb-learningMaps-' + cid, JSON.stringify(seed.learningMap));
        localStorage.setItem('gb-students-' + cid, JSON.stringify(seed.students));
        localStorage.setItem('gb-assessments-' + cid, JSON.stringify(seed.assessments));
        localStorage.setItem('gb-scores-' + cid, JSON.stringify(seed.scores));
      }
      const client = window._supabase;
      const real = client.rpc;
      client.rpc = function (name, params) {
        params = params || {};
        if (name === 'get_class_bundle')
          return real(name, { p_course_id: params.p_course_id, p_if_version: null }).then(res => {
            if (res.data && res.data.gradebook)
              Object.assign(res.data.gradebook.course, { student_page_enabled: true, return_grades: rg });
            return res;
          });
        if (name === 'list_course_grade_returns') {
          window.__e2eRpcLog.push({ name, params, at: Date.now() });
          // The first read is the server's: both grades returned on Oct 6 (Take Back takes back only rows it has).
          const first = !window.__e2eRowsRead;
          window.__e2eRowsRead = true;
          const row = { is_draft: false, returned_at: '2026-10-06T16:00:00.000Z' };
          const rows = first
            ? { [seed.assessments[0].id]: Object.fromEntries(seed.students.map(st => [st.id, Object.assign({}, row)])) }
            : getGradeReturns(params.p_course_id);
          return Promise.resolve({ data: JSON.parse(JSON.stringify(rows)), error: null });
        }
        if (name === 'return_grades' || name === 'take_back_return') {
          window.__e2eRpcLog.push({ name, params, at: Date.now() });
          const at = new Date().toISOString();
          return Promise.resolve({
            data:
              name === 'return_grades'
                ? { returned: 1, enrollment_ids: params.p_enrollment_ids, returned_at: at, skipped: [] }
                : { taken_back: 1, enrollment_ids: params.p_enrollment_ids, taken_back_at: at, skipped: [] },
            error: null,
          });
        }
        return real(name, params);
      };
    },
    [SEED, returnGrades],
  );
  await page.goto('/gradebook');
  await appBooted(page);
  await page.waitForSelector('.gb-scores-cell[data-aid="' + ESSAY + '"]', { timeout: 15000 });
}

const calls = (page, name) => page.evaluate(n => window.__e2eRpcLog.filter(c => c.name === n).map(c => c.params), name);

/* What Cece's card shows now: her page as the database would send it from the teacher's data. */
async function cardText(page, browser) {
  const reply = await page.evaluate(
    ([cid, sid]) => {
      const p = StudentView.reply(cid, sid);
      delete p.course.id;
      return p;
    },
    [CID, CECE],
  );
  const phone = await browser.newContext(PHONE);
  const card = await phone.newPage();
  const fn = fakeStudentSubmit({ cards: [sampleCard(TODAY)] });
  fn.state.dirty = sent =>
    Object.assign({}, JSON.parse(JSON.stringify(reply)), { expires_at: sent.expires_at, classes: sent.classes });
  await serve(card, fn);
  await card.goto('/s/#P3R8-WDK4');
  await card.getByLabel('Student Number').fill('0123456');
  await card.getByRole('button', { name: 'Yes' }).click();
  await card.locator('.sp-page').waitFor();
  const tab = card.locator('[data-tab="learning"]:visible').first();
  if (await tab.count()) await tab.click();
  await card.waitForTimeout(300);
  const row = card.locator('[data-piece="' + ESSAY + '"]').first();
  let text = (await card.locator('.sp-page').innerText()).replace(/\s+/g, ' ');
  if (await row.count()) {
    await row.click();
    await card.waitForTimeout(400);
    text += ' | ' + (await card.locator('body').innerText()).replace(/\s+/g, ' ');
  }
  await phone.close();
  return text;
}

const cell = (page, sid) => page.locator('.gb-scores-cell[data-sid="' + sid + '"][data-aid="' + ESSAY + '"]');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

test('Take Back: Undo sends nothing; then one call, Cece sees nothing, and the next Return shows the change', async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000);
  await teacher(page);
  expect(await cardText(page, browser)).toContain(NOTE);

  // Undo within the toast: nothing is sent and Cece still sees her grade.
  await cell(page, CECE).click({ button: 'right' });
  await page.locator('.gb-ctx-menu [data-take-back]').click();
  await expect(page.locator('#undo-toast')).toContainText('Taking back from Cece');
  await page.locator('#undo-toast .undo-toast-btn').click();
  await page.waitForTimeout(7000);
  expect(await calls(page, 'take_back_return')).toEqual([]);
  expect(await cardText(page, browser)).toContain(NOTE);

  // Left alone: one take_back_return for Cece on the essay, with its key and age.
  await cell(page, CECE).click({ button: 'right' });
  await page.locator('.gb-ctx-menu [data-take-back]').click();
  await expect(page.locator('#undo-toast')).toHaveCount(0, { timeout: 9000 });
  await expect.poll(() => calls(page, 'take_back_return').then(c => c.length)).toBe(1);
  const [sent] = await calls(page, 'take_back_return');
  expect(sent.p_assessment_id).toBe(ESSAY);
  expect(sent.p_enrollment_ids).toEqual([CECE]);
  expect(sent.p_idempotency_key).toMatch(UUID);
  expect(sent.p_made_ms_ago).toBeGreaterThanOrEqual(0);
  const hidden = await cardText(page, browser);
  expect(hidden).not.toContain(NOTE);
  expect(hidden).not.toContain('Proficient');

  // Regraded and returned: Cece sees the new grade, with the one taken back as its Before.
  await cell(page, CECE).click();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await dialog.locator('button[data-level="4"]').first().click();
  await dialog.locator('[data-grader="return-next"]').click();
  await expect.poll(() => calls(page, 'return_grades').then(c => c.length)).toBe(1);
  const back = await cardText(page, browser);
  expect(back).toContain('Extending');
  expect(back).toContain('Proficient');
});

test('Take Back Returned Work… on the column asks first; Cancel sends nothing, Take Back 2 takes both', async ({
  page,
  browser,
}) => {
  await teacher(page);
  const open = async () => {
    const head = page.locator('.gb-grid-colhead[data-aid="' + ESSAY + '"] .gb-grid-colhead-label');
    await head.focus();
    await page.keyboard.press('Shift+F10');
    await page.locator('.gb-ctx-menu [data-take-back]').click();
    await expect(page.locator('#confirm-title')).toHaveText('Take Back 2 Grades?');
  };
  await open();
  await page.locator('#confirm-cancel-btn').click();
  await page.waitForTimeout(500);
  expect(await calls(page, 'take_back_return')).toEqual([]);
  await open();
  await page.locator('#confirm-ok-btn').click();
  await expect
    .poll(() => calls(page, 'take_back_return').then(c => c.map(p => p.p_enrollment_ids[0]).sort()))
    .toEqual([CECE, OMAR].sort());
  expect(await cardText(page, browser)).not.toContain(NOTE);
});

test('a class on As Soon As I Save offers no Take Back', async ({ page }) => {
  await teacher(page, 'on_save');
  await cell(page, CECE).click({ button: 'right' });
  await expect(page.locator('.gb-ctx-menu')).toBeVisible();
  await expect(page.locator('.gb-ctx-menu [data-take-back]')).toHaveCount(0);
});

test('Demo Mode: Take Back, then Return, with no server', async ({ page }) => {
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => typeof getAssessments === 'function' && getAssessments('sci8').length > 0, null, {
    timeout: 15000,
  });
  // A draft in the sample class (Science 8 holds grades: When I Return Them), returned: Take Back takes back a grade
  // with a row, not one from before the switch came on.
  const at = await page.evaluate(() => {
    for (const a of getAssessments('sci8'))
      for (const s of getStudents('sci8'))
        if (!isDibelsScored(a) && GradeState.stateOf('sci8', s.id, a.id) === 'draft') {
          Grader.returnGrades('sci8', a.id, [s.id]);
          return { aid: a.id, sid: s.id };
        }
    return null;
  });
  expect(await page.evaluate(x => GradeState.stateOf('sci8', x.sid, x.aid), at)).toBe('returned');
  await page.goto('/gradebook');
  await page.waitForSelector('#dock-mount nav', { timeout: 10000 });
  const c = page.locator('.gb-scores-cell[data-sid="' + at.sid + '"][data-aid="' + at.aid + '"]');
  await c.scrollIntoViewIfNeeded();
  await c.click({ button: 'right' });
  await page.locator('.gb-ctx-menu [data-take-back]').click();
  await expect(page.locator('#undo-toast')).toHaveCount(0, { timeout: 9000 });
  await c.click();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await expect(dialog.locator('.grader-draft-mark')).toBeVisible();
  await dialog.locator('[data-grader="return-next"]').click();
  await page.keyboard.press('Escape');
  await c.click();
  await expect(page.locator('#grader-overlay .grader-returned')).toBeVisible();
});

test('Demo Mode: a grade returned again while its Take Back waits stays returned; another Take Back finishes', async ({
  page,
}) => {
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => typeof getAssessments === 'function' && getAssessments('sci8').length > 0, null, {
    timeout: 15000,
  });
  // Two grades out of points in the sample class (Science 8 holds grades: When I Return Them), both returned.
  const { aid, sids } = await page.evaluate(() => {
    const piece = getAssessments('sci8').find(a => a.scoreMode === 'points' && a.evidenceType !== 'quiz' && !a.isDraft);
    const pair = getStudents('sci8')
      .slice(0, 2)
      .map(s => s.id);
    pair.forEach(sid => setPointsScore('sci8', sid, piece.id, 3));
    Grader.returnGrades('sci8', piece.id, pair);
    return { aid: piece.id, sids: pair };
  });
  // The six seconds run on a fake clock, stopped once the page is up, so a slow machine cannot use them up.
  await page.clock.install();
  await page.goto('/gradebook');
  await page.waitForSelector('#dock-mount nav', { timeout: 10000 });
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 5000);
  const step = () => page.clock.runFor(300);
  const cellOf = sid => page.locator('.gb-scores-cell[data-sid="' + sid + '"][data-aid="' + aid + '"]');
  const stateOf = sid => page.evaluate(([s, a]) => GradeState.stateOf('sci8', s, a), [sid, aid]);
  const toast = page.locator('#undo-toast');
  const takeBack = async sid => {
    await cellOf(sid).scrollIntoViewIfNeeded();
    await cellOf(sid).click({ button: 'right' });
    await page.locator('.gb-ctx-menu [data-take-back]').click();
    await step();
    await expect(toast).toContainText('Taking back');
    expect(await stateOf(sid)).toBe('returned');
  };

  await takeBack(sids[0]);
  const before = await cellOf(sids[0]).innerText();
  await cellOf(sids[0]).click();
  await step();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await dialog.locator('.grdp-input').fill('4');
  await dialog.locator('.grader-done').click();
  await step();
  await expect(dialog).toHaveCount(0);
  await expect(toast).toBeVisible();
  const changed = await cellOf(sids[0]).innerText();
  expect(changed).not.toBe(before);
  // The column's menu from the keyboard: the slanted names overlap, so a right-click could land on the next one.
  await page.locator('.gb-grid-colhead[data-aid="' + aid + '"] .gb-grid-colhead-label').focus();
  await page.keyboard.press('Shift+F10');
  await page.locator('.gb-ctx-menu .gb-ctx-return').click();
  await step();
  expect(await stateOf(sids[0])).toBe('returned');
  await page.clock.runFor(7000);
  expect(await stateOf(sids[0])).toBe('returned');
  expect(await cellOf(sids[0]).innerText()).toBe(changed);
  await expect(toast).toHaveCount(0);

  await takeBack(sids[1]);
  await page.clock.runFor(7000);
  await expect(toast).toHaveCount(0);
  expect(await stateOf(sids[1])).toBe('draft');
  expect(await stateOf(sids[0])).toBe('returned');
});

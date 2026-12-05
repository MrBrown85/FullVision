import { test, expect } from '@playwright/test';
import { signIn, recycleSession } from '../helpers/auth.js';
import { cleanupTestCourses, createTestCourse, makeCourseName, openClass } from '../helpers/course.js';
import { makeStudent, makeAssessment } from '../helpers/fixtures.js';

/**
 * Returns — Return (grades, and grades with marks), Return for Revision,
 * editing and taking back the request, Handed In on Paper, deleting a
 * student's work, and a piece's Student Work settings. All of these live
 * behind the class's student page switch, so each test turns it on with
 * Return Grades "on return" (grades wait as drafts until returned), and
 * Send Work on, as Class Settings does.
 *
 * Production write path: Grader.returnGrades (shared/grader.js; every
 * screen's Return) → return_work, or return_grades when Send Work is off;
 * Grader.returnForRevision → return_for_revision; setRevisionRequest →
 * set_revision_request; Grader.cancelRevision → cancel_revision;
 * markStudentWorkOnPaper → mark_handed_in_paper; deleteStudentWork →
 * delete_submission; saveAssessmentStudentWork → set_assessment_student_work.
 *
 * What is read back: grade_return (select is granted to teachers), and,
 * since submission and revision rows are not, the app's own reads
 * list_course_submissions and list_course_feedback.
 * The server's rules (migrations/baseline/30-functions.sql): students_send
 * is nothing, photos or photos_files; after_due keep, until, stop or term,
 * with accept_until kept only with until; group_work each or group;
 * what_to_fix is 1 to 2000 characters; revise_by a date or null.
 */

const ENV_OK = !!(
  process.env.TEST_USER_EMAIL &&
  process.env.TEST_USER_PASSWORD &&
  process.env.SUPABASE_URL &&
  process.env.SUPABASE_KEY
);

const key = () => crypto.randomUUID();

function dayFromToday(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

test.describe('Returns — persistence across sign-out', () => {
  test.skip(!ENV_OK, 'Real-Supabase tests require .env (see e2e-real/README.md)');

  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await cleanupTestCourses(page);
  });

  async function cycle(page, courseId) {
    await recycleSession(page);
    await openClass(page, courseId);
  }

  /** A class with one student and one piece, its student page on and Send Work on or off. */
  async function setup(page, suffix, { sendWork = true } = {}) {
    const courseId = await createTestCourse(page, makeCourseName(`ret-${suffix}`));
    await page.evaluate(
      ({ cid, s, a }) => {
        window.saveStudents(cid, [s]);
        window.saveAssessments(cid, [a]);
      },
      { cid: courseId, s: makeStudent({ firstName: 'Return', lastName: 'Probe' }), a: makeAssessment() },
    );
    await page.waitForFunction(
      cid => {
        const ok = v => /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(v || '');
        const s = window.getStudents(cid);
        const a = window.getAssessments(cid);
        return s && s.length === 1 && ok(s[0].id) && a && a.length === 1 && ok(a[0].id);
      },
      courseId,
      { timeout: 15_000 },
    );
    await openClass(page, courseId);
    const on = await page.evaluate(
      async ({ cid, sendWork }) => {
        const settings = await window.saveReturnSettings(cid, {
          student_page_enabled: true,
          return_grades: 'on_return',
        });
        const work = sendWork ? window.setCourseSendWork(cid, { send_work: true }) : { ok: true };
        return { settings, work };
      },
      { cid: courseId, sendWork },
    );
    expect(on.settings, 'student page turned on').toMatchObject({ ok: true });
    expect(on.work, 'Send Work turned on').toMatchObject({ ok: true });
    return page.evaluate(
      cid => ({
        courseId: cid,
        enrollmentId: window.getStudents(cid)[0].id,
        assessmentId: window.getAssessments(cid)[0].id,
      }),
      courseId,
    );
  }

  const setLevel = (page, ctx, level) =>
    page.evaluate(({ cid, sid, aid, level }) => window.Grader.setLevel(cid, sid, aid, 'overall', level, 0), {
      cid: ctx.courseId,
      sid: ctx.enrollmentId,
      aid: ctx.assessmentId,
      level,
    });
  const returnIt = (page, ctx) =>
    page.evaluate(({ cid, sid, aid }) => window.Grader.returnGrades(cid, aid, [sid]), {
      cid: ctx.courseId,
      sid: ctx.enrollmentId,
      aid: ctx.assessmentId,
    });

  async function gradeReturn(page, ctx) {
    return page.evaluate(
      async ({ eid, aid }) => {
        const r = await window._supabase
          .from('grade_return')
          .select('is_draft, returned_at, returned_copy, working_copy')
          .eq('enrollment_id', eid)
          .eq('assessment_id', aid)
          .maybeSingle();
        if (r.error) throw new Error('grade_return read: ' + r.error.message);
        return r.data;
      },
      { eid: ctx.enrollmentId, aid: ctx.assessmentId },
    );
  }

  async function serverRead(page, rpc, courseId) {
    return page.evaluate(
      async ({ rpc, cid }) => {
        const r = await window._supabase.rpc(rpc, { p_course_id: cid });
        if (r.error) throw new Error(rpc + ': ' + r.error.message);
        return r.data;
      },
      { rpc, cid: courseId },
    );
  }

  test('Return with Send Work on — returned, regraded as a draft, returned again', async ({ page }) => {
    const ctx = await setup(page, 'work');
    await setLevel(page, ctx, 3);
    await cycle(page, ctx.courseId);
    let row = await gradeReturn(page, ctx);
    expect(row, 'a saved grade waits as a draft').toMatchObject({ is_draft: true, returned_at: null });

    const out = await returnIt(page, ctx);
    expect(out.returned, 'one student returned').toBe(1);
    await cycle(page, ctx.courseId);
    row = await gradeReturn(page, ctx);
    expect(row.is_draft).toBe(false);
    expect(row.returned_at).not.toBeNull();
    expect(row.working_copy.value).toBe(3);

    await setLevel(page, ctx, 4);
    await cycle(page, ctx.courseId);
    row = await gradeReturn(page, ctx);
    expect(row.is_draft, 'a regrade is a draft again').toBe(true);
    expect(row.returned_copy.value, 'the student still has the grade returned').toBe(3);

    await returnIt(page, ctx);
    await cycle(page, ctx.courseId);
    row = await gradeReturn(page, ctx);
    expect(row.is_draft).toBe(false);
    expect(row.returned_copy).toBeNull();
    expect(row.working_copy.value).toBe(4);
  });

  test('Return with Send Work off — return_grades', async ({ page }) => {
    const ctx = await setup(page, 'grades', { sendWork: false });
    await setLevel(page, ctx, 2);
    const out = await returnIt(page, ctx);
    expect(out.returned).toBe(1);
    await cycle(page, ctx.courseId);
    const row = await gradeReturn(page, ctx);
    expect(row.is_draft).toBe(false);
    expect(row.returned_at).not.toBeNull();
    expect(row.working_copy.value).toBe(2);
  });

  test('Student Work settings — saved, then changed', async ({ page }) => {
    const ctx = await setup(page, 'settings');
    const until = dayFromToday(14);
    const save = w =>
      page.evaluate(
        ({ cid, aid, w }) =>
          window.saveAssessmentStudentWork(cid, aid, Object.assign({}, window.getAssessmentStudentWork(cid, aid), w)),
        { cid: ctx.courseId, aid: ctx.assessmentId, w },
      );
    const settings = async () =>
      (await serverRead(page, 'list_course_submissions', ctx.courseId)).assessments.find(
        a => a.id === ctx.assessmentId,
      );

    expect(
      await save({
        students_send: 'photos_files',
        takes_photos: true,
        after_due: 'until',
        accept_until: until,
        group_work: 'group',
        students_see_markup: false,
      }),
    ).toMatchObject({ ok: true });
    await cycle(page, ctx.courseId);
    expect(await settings()).toMatchObject({
      students_send: 'photos_files',
      after_due: 'until',
      accept_until: until,
      group_work: 'group',
      students_see_markup: false,
    });

    expect(await save({ after_due: 'stop', group_work: 'each', students_see_markup: true })).toMatchObject({
      ok: true,
    });
    await cycle(page, ctx.courseId);
    expect(await settings(), 'the date goes with Until').toMatchObject({
      students_send: 'photos_files',
      after_due: 'stop',
      accept_until: null,
      group_work: 'each',
      students_see_markup: true,
    });
  });

  test('Handed In on Paper, then the work deleted', async ({ page }) => {
    const ctx = await setup(page, 'paper');
    const marked = await page.evaluate(({ cid, sid, aid }) => window.markStudentWorkOnPaper(cid, aid, [sid]), {
      cid: ctx.courseId,
      sid: ctx.enrollmentId,
      aid: ctx.assessmentId,
    });
    expect(marked).toMatchObject({ result: 'sent', marked: 1 });
    await cycle(page, ctx.courseId);
    const mine = async () =>
      (await serverRead(page, 'list_course_submissions', ctx.courseId)).submissions.filter(
        s => s.enrollment_id === ctx.enrollmentId && s.assessment_id === ctx.assessmentId,
      );
    const subs = await mine();
    expect(subs).toHaveLength(1);
    expect(subs[0]).toMatchObject({ on_paper: true, sent_by: 'teacher', state: 'sent' });

    const del = await page.evaluate(({ cid, sid, aid }) => window.deleteStudentWork(cid, sid, aid), {
      cid: ctx.courseId,
      sid: ctx.enrollmentId,
      aid: ctx.assessmentId,
    });
    expect(del).toMatchObject({ result: 'deleted' });
    await cycle(page, ctx.courseId);
    expect(await mine(), 'no submission left').toEqual([]);
  });

  test('Return for Revision — made, edited, taken back', async ({ page }) => {
    const ctx = await setup(page, 'revision');
    await setLevel(page, ctx, 3);
    const made = await page.evaluate(
      ({ cid, sid, aid, k }) =>
        window.Grader.returnForRevision(
          cid,
          sid,
          aid,
          { what_to_fix: 'Label the axes.', revise_by: null, criterion_ids: [] },
          k,
        ),
      { cid: ctx.courseId, sid: ctx.enrollmentId, aid: ctx.assessmentId, k: key() },
    );
    expect(made.result).toBe('made');
    await cycle(page, ctx.courseId);
    const request = async () =>
      (await serverRead(page, 'list_course_feedback', ctx.courseId)).revisions.find(
        r => r.enrollment_id === ctx.enrollmentId && r.assessment_id === ctx.assessmentId,
      );
    let r = await request();
    expect(r).toMatchObject({ state: 'open', what_to_fix: 'Label the axes.', revise_by: null, keep_grade: true });
    expect(r.first_grade.value, 'the grade it went back with').toBe(3);
    expect((await gradeReturn(page, ctx)).is_draft, 'the work was returned first').toBe(false);

    const by = dayFromToday(10);
    const edited = await page.evaluate(
      ({ cid, id, by, k }) =>
        window.setRevisionRequest(cid, id, { what_to_fix: 'Label the axes and add units.', revise_by: by }, k),
      { cid: ctx.courseId, id: r.id, by, k: key() },
    );
    expect(edited.result).toBe('saved');
    await cycle(page, ctx.courseId);
    r = await request();
    expect(r).toMatchObject({ state: 'open', what_to_fix: 'Label the axes and add units.', revise_by: by });

    const back = await page.evaluate(({ cid, sid, aid, id, k }) => window.Grader.cancelRevision(cid, sid, aid, id, k), {
      cid: ctx.courseId,
      sid: ctx.enrollmentId,
      aid: ctx.assessmentId,
      id: r.id,
      k: key(),
    });
    expect(back.result).toBe('cancelled');
    await cycle(page, ctx.courseId);
    r = await request();
    expect(r.state, 'taken back').toBe('cancelled');
    expect(r.closed_at).not.toBeNull();
  });

  test('race-immediate-signOut — Return, settings and paper must drain', async ({ page }) => {
    const ctx = await setup(page, 'race');
    await setLevel(page, ctx, 3);
    await page.evaluate(
      ({ cid, sid, aid }) => {
        window.Grader.returnGrades(cid, aid, [sid]);
        window.saveAssessmentStudentWork(
          cid,
          aid,
          Object.assign({}, window.getAssessmentStudentWork(cid, aid), {
            students_send: 'photos',
            takes_photos: true,
            after_due: 'term',
            group_work: 'each',
          }),
        );
        window.markStudentWorkOnPaper(cid, aid, [sid]);
      },
      { cid: ctx.courseId, sid: ctx.enrollmentId, aid: ctx.assessmentId },
    );
    await recycleSession(page);
    const row = await gradeReturn(page, ctx);
    expect(row.is_draft, 'the Return reached the database').toBe(false);
    const work = await serverRead(page, 'list_course_submissions', ctx.courseId);
    expect(work.assessments.find(a => a.id === ctx.assessmentId)).toMatchObject({
      students_send: 'photos',
      after_due: 'term',
    });
    expect(
      work.submissions.filter(s => s.enrollment_id === ctx.enrollmentId && s.assessment_id === ctx.assessmentId),
    ).toHaveLength(1);
  });

  test('value round-trip — What to Fix text and Revise By come back exact', async ({ page }) => {
    const ctx = await setup(page, 'roundtrip');
    await setLevel(page, ctx, 2);
    const fix = 'Check step 3 — “show your work”.\nThen redo the graph: 50% of the marks & <b>units</b>.';
    const by = dayFromToday(21);
    const made = await page.evaluate(
      ({ cid, sid, aid, fix, by, k }) =>
        window.Grader.returnForRevision(cid, sid, aid, { what_to_fix: fix, revise_by: by, criterion_ids: [] }, k),
      { cid: ctx.courseId, sid: ctx.enrollmentId, aid: ctx.assessmentId, fix, by, k: key() },
    );
    expect(made.result).toBe('made');
    await cycle(page, ctx.courseId);
    const r = (await serverRead(page, 'list_course_feedback', ctx.courseId)).revisions.find(
      x => x.enrollment_id === ctx.enrollmentId,
    );
    expect(r.what_to_fix).toBe(fix);
    expect(r.revise_by).toBe(by);
  });
});

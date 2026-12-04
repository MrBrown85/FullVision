import { test, expect } from '@playwright/test';
import { signIn, recycleSession } from '../helpers/auth.js';
import { archiveTestCourses, createTestCourse, makeCourseName, openClass } from '../helpers/course.js';
import { makeStudent, makeAssessment } from '../helpers/fixtures.js';

/**
 * Score feedback and clearing — the Overall Comment, the Note for the
 * Report, a cell's status (Missing, Excused, Late), Clear Score and
 * clearing a student's whole row.
 *
 * Production write path is window.Grader (shared/grader.js), the one module
 * every grading screen writes through: setOverallComment →
 * save_score_comment, setReportNote → save_score_report_note, setStatus →
 * set_score_status, and the gradebook's Clear Score (clearScore, then
 * clearScoreOnServer → clear_score, as teacher/page-gradebook.js does).
 * clear_row_scores is sent by window.clearRowScores; no screen calls it
 * today, so the test calls that helper.
 *
 * The server's rules these tests read back (migrations/baseline/30-functions.sql):
 * a status is NS, EXC, LATE or null; a report note is trimmed, '' is
 * stored as null, at most 300 characters; clear_score keeps the score row
 * (value null) while it holds a status, a comment or a report note, and
 * deletes it otherwise; clear_row_scores deletes the student's score,
 * rubric_score and tag_score rows in the class.
 */

const ENV_OK = !!(
  process.env.TEST_USER_EMAIL &&
  process.env.TEST_USER_PASSWORD &&
  process.env.SUPABASE_URL &&
  process.env.SUPABASE_KEY
);

test.describe('Score feedback and clearing — persistence across sign-out', () => {
  test.skip(!ENV_OK, 'Real-Supabase tests require .env (see e2e-real/README.md)');

  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await archiveTestCourses(page);
  });

  /** Sign out, sign in, and open the class again, as the teacher would before grading. */
  async function cycle(page, courseId) {
    await recycleSession(page);
    await openClass(page, courseId);
  }

  /** A class with one student and `n` proficiency assessments, all with server ids. */
  async function setup(page, suffix, n = 1) {
    const courseId = await createTestCourse(page, makeCourseName(`fb-${suffix}`));
    const student = makeStudent({ firstName: 'Feedback', lastName: 'Probe' });
    const assessments = Array.from({ length: n }, (_, i) => makeAssessment({ title: `Feedback Probe ${i + 1}` }));
    await page.evaluate(
      ({ cid, s, as }) => {
        window.saveStudents(cid, [s]);
        window.saveAssessments(cid, as);
      },
      { cid: courseId, s: student, as: assessments },
    );
    await page.waitForFunction(
      ({ cid, n }) => {
        const ok = v => /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(v || '');
        const s = window.getStudents(cid);
        const a = window.getAssessments(cid);
        return s && s.length === 1 && ok(s[0].id) && a && a.length === n && a.every(x => ok(x.id));
      },
      { cid: courseId, n },
      { timeout: 15_000 },
    );
    return page.evaluate(
      cid => ({
        courseId: cid,
        enrollmentId: window.getStudents(cid)[0].id,
        assessmentIds: window.getAssessments(cid).map(a => a.id),
      }),
      courseId,
    );
  }

  /** The level the grader dialog writes, under the work's own score key. */
  async function setLevel(page, ctx, aid, level) {
    await page.evaluate(
      ({ cid, sid, aid, level }) => {
        const a = window.getAssessments(cid).find(x => x.id === aid);
        const key = window.scoreTagIds(a, cid)[0] || 'overall';
        window.Grader.setLevel(cid, sid, aid, key, level, 0);
      },
      { cid: ctx.courseId, sid: ctx.enrollmentId, aid, level },
    );
  }

  async function scoreRow(page, eid, aid) {
    return page.evaluate(
      async ({ eid, aid }) => {
        const r = await window._supabase
          .from('score')
          .select('value, status, comment, report_note')
          .eq('enrollment_id', eid)
          .eq('assessment_id', aid)
          .maybeSingle();
        if (r.error) throw new Error('score read: ' + r.error.message);
        return r.data;
      },
      { eid, aid },
    );
  }

  test('overall comment — creates, edits and clears across sign-out', async ({ page }) => {
    const ctx = await setup(page, 'comment');
    const aid = ctx.assessmentIds[0];
    const say = text =>
      page.evaluate(({ cid, sid, aid, text }) => window.Grader.setOverallComment(cid, sid, aid, text), {
        cid: ctx.courseId,
        sid: ctx.enrollmentId,
        aid,
        text,
      });

    await say('Clear diagram, labels missing.');
    await cycle(page, ctx.courseId);
    let row = await scoreRow(page, ctx.enrollmentId, aid);
    expect(row, 'a comment alone makes the score row').not.toBeNull();
    expect(row.comment).toBe('Clear diagram, labels missing.');
    expect(row.value, 'a comment is not a score').toBeNull();

    await say('Labels added. Well done.');
    await cycle(page, ctx.courseId);
    row = await scoreRow(page, ctx.enrollmentId, aid);
    expect(row.comment, 'edited comment persists, not the first').toBe('Labels added. Well done.');

    await say('');
    await cycle(page, ctx.courseId);
    row = await scoreRow(page, ctx.enrollmentId, aid);
    expect(row === null || (row.comment || '') === '', 'no comment text left after clearing').toBe(true);
  });

  test('note for the report — creates, edits and clears across sign-out', async ({ page }) => {
    const ctx = await setup(page, 'note');
    const aid = ctx.assessmentIds[0];
    // The note rides on a score entry: the grader dialog shows it once the work has one.
    await setLevel(page, ctx, aid, 3);
    const note = text =>
      page.evaluate(({ cid, sid, aid, text }) => window.Grader.setReportNote(cid, sid, aid, text), {
        cid: ctx.courseId,
        sid: ctx.enrollmentId,
        aid,
        text,
      });

    expect(await note('linked the poster to the Act'), 'note saved on the entry').toBe(true);
    await cycle(page, ctx.courseId);
    let row = await scoreRow(page, ctx.enrollmentId, aid);
    expect(row.report_note).toBe('linked the poster to the Act');
    expect(Number(row.value), 'the level stays beside the note').toBe(3);

    await note('explained both sides of the debate');
    await cycle(page, ctx.courseId);
    row = await scoreRow(page, ctx.enrollmentId, aid);
    expect(row.report_note).toBe('explained both sides of the debate');

    await note('');
    await cycle(page, ctx.courseId);
    row = await scoreRow(page, ctx.enrollmentId, aid);
    expect(row.report_note, 'a cleared note is stored as null').toBeNull();
    expect(Number(row.value)).toBe(3);
  });

  test('status — Late, then Excused, then taken off, across sign-out', async ({ page }) => {
    const ctx = await setup(page, 'status');
    const aid = ctx.assessmentIds[0];
    const status = s =>
      page.evaluate(({ cid, sid, aid, s }) => window.Grader.setStatus(cid, sid, aid, s), {
        cid: ctx.courseId,
        sid: ctx.enrollmentId,
        aid,
        s,
      });

    await status('LATE');
    await cycle(page, ctx.courseId);
    expect((await scoreRow(page, ctx.enrollmentId, aid)).status).toBe('LATE');

    await status('EXC');
    await cycle(page, ctx.courseId);
    expect((await scoreRow(page, ctx.enrollmentId, aid)).status, 'the second status replaces the first').toBe('EXC');

    await status(null);
    await cycle(page, ctx.courseId);
    const row = await scoreRow(page, ctx.enrollmentId, aid);
    expect(row === null || row.status === null, 'status taken off').toBe(true);
  });

  test('Clear Score — the level goes, the comment and note stay', async ({ page }) => {
    const ctx = await setup(page, 'clear');
    const aid = ctx.assessmentIds[0];
    await setLevel(page, ctx, aid, 4);
    await page.evaluate(
      ({ cid, sid, aid }) => {
        window.Grader.setOverallComment(cid, sid, aid, 'Kept after clearing.');
        window.Grader.setReportNote(cid, sid, aid, 'built a working circuit');
      },
      { cid: ctx.courseId, sid: ctx.enrollmentId, aid },
    );
    await cycle(page, ctx.courseId);
    const before = await scoreRow(page, ctx.enrollmentId, aid);
    expect(Number(before.value)).toBe(4);

    // The gradebook's Clear Score, as teacher/page-gradebook.js sends it.
    await page.evaluate(
      ({ cid, sid, aid }) => {
        const scores = window.getScores(cid);
        const a = window.getAssessments(cid).find(x => x.id === aid);
        window.Grader.clearScore(cid, scores, sid, a, window.scoreTagIds(a, cid));
        window.Grader.clearScoreOnServer(cid, sid, aid);
      },
      { cid: ctx.courseId, sid: ctx.enrollmentId, aid },
    );
    await cycle(page, ctx.courseId);
    const row = await scoreRow(page, ctx.enrollmentId, aid);
    expect(row, 'the row stays while it holds a comment').not.toBeNull();
    expect(row.value, 'the level is cleared').toBeNull();
    expect(row.comment).toBe('Kept after clearing.');
    expect(row.report_note).toBe('built a working circuit');
  });

  test("clearing a student's row deletes every score of theirs in the class", async ({ page }) => {
    const ctx = await setup(page, 'row', 2);
    const [a1, a2] = ctx.assessmentIds;
    await setLevel(page, ctx, a1, 2);
    await setLevel(page, ctx, a2, 3);
    await page.evaluate(({ cid, sid, aid }) => window.Grader.setOverallComment(cid, sid, aid, 'Goes with the row.'), {
      cid: ctx.courseId,
      sid: ctx.enrollmentId,
      aid: a2,
    });
    await cycle(page, ctx.courseId);
    expect(await scoreRow(page, ctx.enrollmentId, a1)).not.toBeNull();
    expect(await scoreRow(page, ctx.enrollmentId, a2)).not.toBeNull();

    await page.evaluate(({ sid, cid }) => window.clearRowScores(sid, cid), {
      sid: ctx.enrollmentId,
      cid: ctx.courseId,
    });
    await cycle(page, ctx.courseId);
    const left = await page.evaluate(async eid => {
      const r = await window._supabase
        .from('score')
        .select('id', { count: 'exact', head: true })
        .eq('enrollment_id', eid);
      return r.count;
    }, ctx.enrollmentId);
    expect(left, 'no score rows left for the student').toBe(0);
  });

  test('race-immediate-signOut — comment, note and status must drain', async ({ page }) => {
    const ctx = await setup(page, 'race');
    const aid = ctx.assessmentIds[0];
    await setLevel(page, ctx, aid, 2);
    // No await between the writes and Sign Out: Save, then Sign Out.
    await page.evaluate(
      ({ cid, sid, aid }) => {
        window.Grader.setOverallComment(cid, sid, aid, 'Race comment.');
        window.Grader.setReportNote(cid, sid, aid, 'race note');
        window.Grader.setStatus(cid, sid, aid, 'LATE');
      },
      { cid: ctx.courseId, sid: ctx.enrollmentId, aid },
    );
    await cycle(page, ctx.courseId);
    const row = await scoreRow(page, ctx.enrollmentId, aid);
    expect(row).not.toBeNull();
    expect(row.comment).toBe('Race comment.');
    expect(row.report_note).toBe('race note');
    expect(row.status).toBe('LATE');
    expect(Number(row.value)).toBe(2);
  });

  test('value round-trip — comment and note text come back exact', async ({ page }) => {
    const ctx = await setup(page, 'roundtrip');
    const aid = ctx.assessmentIds[0];
    await setLevel(page, ctx, aid, 3);
    const comment = 'First line — “quoted”.\nSecond line: 50% done & <b>not bold</b>.';
    // The note is tidied to one line (spaces run together) and kept to 300 characters.
    const note = 'x'.repeat(290) + ' é ü 1234';
    expect(note.length).toBe(299);
    await page.evaluate(
      ({ cid, sid, aid, comment, note }) => {
        window.Grader.setOverallComment(cid, sid, aid, comment);
        window.Grader.setReportNote(cid, sid, aid, note);
      },
      { cid: ctx.courseId, sid: ctx.enrollmentId, aid, comment, note },
    );
    await cycle(page, ctx.courseId);
    const row = await scoreRow(page, ctx.enrollmentId, aid);
    expect(row.comment).toBe(comment);
    expect(row.report_note).toBe(note);
  });
});

import { test, expect } from '@playwright/test';
import { signIn, recycleSession } from '../helpers/auth.js';
import { cleanupTestCourses, createTestCourse, makeCourseName, openClass } from '../helpers/course.js';
import { makeStudent, makeAssessment } from '../helpers/fixtures.js';

/**
 * Attendance, DIBELS, self-assessment, and the answer to a student's
 * question about feedback.
 *
 * Production write path:
 *   saveTermAttendance (the term questionnaire's Absences and Lates) →
 *     save_term_attendance;
 *   saveDibelsScore (a DIBELS piece's grading) → upsert_dibels_score;
 *   saveCoreSelfAssessment (the student profile's Core Competencies) →
 *     upsert_core_self_assessment;
 *   window.v2.bulkAttendance → bulk_attendance (no screen calls it today;
 *     the wrapper is the app's only way to it);
 *   answerReflection (Questions From Students' Send Answer) → answer_reflection.
 *     The question itself is sent the way the student page sends it: a
 *     printed card's code and password to the student-submit function, then
 *     its reflect route.
 *
 * The server's rules (migrations/baseline/30-functions.sql and the files
 * the functions came from): term 1 to 6, totals not negative, both null
 * kept as a row; DIBELS only on a piece whose score_mode is dibels, the
 * four numbers all null deleting the window; a self-assessment level 1 to
 * 4, and no level, text or goal emptying it (the row stays, emptied, so an
 * older edit can't bring it back, and the class's read leaves it out:
 * migrations/2026121601_newer_change_wins.sql, 5 and 8); a reflection needs Reflect on
 * Feedback on and the grade returned, not_sure needs a question.
 */

const ENV_OK = !!(
  process.env.TEST_USER_EMAIL &&
  process.env.TEST_USER_PASSWORD &&
  process.env.SUPABASE_URL &&
  process.env.SUPABASE_KEY
);

test.describe('Attendance, DIBELS, self-assessment and answers — persistence across sign-out', () => {
  test.skip(!ENV_OK, 'Real-Supabase tests require .env (see e2e-real/README.md)');

  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await cleanupTestCourses(page);
  });

  async function cycle(page, courseId) {
    await recycleSession(page);
    await openClass(page, courseId);
  }

  /** A class with `n` students and one piece (a DIBELS benchmark with dibels: true). */
  async function setup(page, suffix, { n = 1, dibels = false } = {}) {
    const courseId = await createTestCourse(page, makeCourseName(`att-${suffix}`));
    const students = Array.from({ length: n }, (_, i) => makeStudent({ firstName: 'Att' + i, lastName: 'Probe' }));
    const piece = makeAssessment(dibels ? { title: 'DIBELS Benchmark', scoreMode: 'dibels' } : {});
    await page.evaluate(
      ({ cid, students, piece }) => {
        window.saveStudents(cid, students);
        window.saveAssessments(cid, [piece]);
      },
      { cid: courseId, students, piece },
    );
    await page.waitForFunction(
      ({ cid, n }) => {
        const ok = v => /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(v || '');
        const s = window.getStudents(cid);
        const a = window.getAssessments(cid);
        return s && s.length === n && s.every(x => ok(x.id)) && a && a.length === 1 && ok(a[0].id);
      },
      { cid: courseId, n },
      { timeout: 15_000 },
    );
    await openClass(page, courseId);
    return page.evaluate(
      cid => ({
        courseId: cid,
        enrollmentIds: window.getStudents(cid).map(s => s.id),
        enrollmentId: window.getStudents(cid)[0].id,
        assessmentId: window.getAssessments(cid)[0].id,
      }),
      courseId,
    );
  }

  async function rows(page, table, columns, where) {
    return page.evaluate(
      async ({ table, columns, where }) => {
        let q = window._supabase.from(table).select(columns);
        for (const [k, v] of Object.entries(where)) q = Array.isArray(v) ? q.in(k, v) : q.eq(k, v);
        const r = await q;
        if (r.error) throw new Error(table + ' read: ' + r.error.message);
        return r.data;
      },
      { table, columns, where },
    );
  }

  test('Term attendance — totals saved, changed, cleared', async ({ page }) => {
    const ctx = await setup(page, 'term');
    const save = (a, l) =>
      page.evaluate(({ cid, sid, a, l }) => window.saveTermAttendance(cid, sid, 'term-2', a, l), {
        cid: ctx.courseId,
        sid: ctx.enrollmentId,
        a,
        l,
      });
    const read = async () =>
      rows(page, 'term_rating', 'term, absences, lates', { enrollment_id: ctx.enrollmentId, term: 2 });

    await save(4, 2);
    await cycle(page, ctx.courseId);
    expect(await read()).toEqual([{ term: 2, absences: 4, lates: 2 }]);

    await save(7, '0');
    await cycle(page, ctx.courseId);
    expect(await read()).toEqual([{ term: 2, absences: 7, lates: 0 }]);

    await save('', null);
    await cycle(page, ctx.courseId);
    expect(await read(), 'both numbers cleared; the report row stays').toEqual([
      { term: 2, absences: null, lates: null },
    ]);
  });

  test('DIBELS — a window saved, changed, cleared', async ({ page }) => {
    const ctx = await setup(page, 'dibels', { dibels: true });
    const save = (period, values) =>
      page.evaluate(
        async ({ cid, sid, aid, period, values }) => {
          // The DIBELS screen reads the class's scores from the server when it opens (assign-dibels.js).
          await window.loadDibelsScores(cid);
          return window.saveDibelsScore(cid, sid, aid, period, values);
        },
        {
          cid: ctx.courseId,
          sid: ctx.enrollmentId,
          aid: ctx.assessmentId,
          period,
          values,
        },
      );
    const read = async () =>
      rows(page, 'dibels_score', 'period, orf_wrc, orf_errors, maze_correct, maze_incorrect', {
        enrollment_id: ctx.enrollmentId,
        assessment_id: ctx.assessmentId,
      });

    expect(await save('boy', { orfWrc: 42, orfErrors: 3, mazeCorrect: 11, mazeIncorrect: 2 })).toBe(true);
    expect(await save('moy', { orfWrc: '58', orfErrors: '', mazeCorrect: null, mazeIncorrect: 0 })).toBe(true);
    await cycle(page, ctx.courseId);
    let got = await read();
    got.sort((a, b) => a.period.localeCompare(b.period));
    expect(got).toEqual([
      { period: 'boy', orf_wrc: 42, orf_errors: 3, maze_correct: 11, maze_incorrect: 2 },
      { period: 'moy', orf_wrc: 58, orf_errors: null, maze_correct: null, maze_incorrect: 0 },
    ]);

    await save('boy', { orfWrc: 45, orfErrors: 1, mazeCorrect: 11, mazeIncorrect: 2 });
    await cycle(page, ctx.courseId);
    got = await read();
    expect(got.find(r => r.period === 'boy')).toEqual({
      period: 'boy',
      orf_wrc: 45,
      orf_errors: 1,
      maze_correct: 11,
      maze_incorrect: 2,
    });

    await save('moy', { orfWrc: '', orfErrors: '', mazeCorrect: '', mazeIncorrect: '' });
    await cycle(page, ctx.courseId);
    expect(
      (await read()).map(r => r.period),
      'an all-blank window is gone',
    ).toEqual(['boy']);
  });

  test('Core Competency self-assessment — saved, changed, removed', async ({ page }) => {
    const ctx = await setup(page, 'core');
    const save = entry =>
      page.evaluate(({ cid, sid, entry }) => window.saveCoreSelfAssessment(cid, sid, 'T1', 'COM', entry), {
        cid: ctx.courseId,
        sid: ctx.enrollmentId,
        entry,
      });
    const read = async () =>
      rows(page, 'core_self_assessment', 'core_id, term_key, level, body, goal', {
        enrollment_id: ctx.enrollmentId,
      });

    await save({ level: 3, text: 'I explain my thinking.', goal: 'Ask more questions.' });
    await cycle(page, ctx.courseId);
    expect(await read()).toEqual([
      { core_id: 'COM', term_key: 'T1', level: 3, body: 'I explain my thinking.', goal: 'Ask more questions.' },
    ]);

    await save({ level: 4, text: 'I explain my thinking clearly.', goal: '' });
    await cycle(page, ctx.courseId);
    expect(await read()).toEqual([
      { core_id: 'COM', term_key: 'T1', level: 4, body: 'I explain my thinking clearly.', goal: null },
    ]);

    await save(null);
    await cycle(page, ctx.courseId);
    expect(await read(), 'Clear empties it').toEqual([
      { core_id: 'COM', term_key: 'T1', level: null, body: null, goal: null },
    ]);
    const shown = await page.evaluate(
      async ({ cid, sid }) => {
        const res = await window.v2.listCourseCoreSelfAssessments(cid);
        if (res.error) throw new Error('list_course_core_self_assessments: ' + res.error.message);
        return { server: (res.data || {})[sid] || null, app: (window.getCoreSelf(cid)[sid] || {}).T1?.COM || null };
      },
      { cid: ctx.courseId, sid: ctx.enrollmentId },
    );
    expect(shown, 'Clear removes it from what the class reads and shows').toEqual({ server: null, app: null });
  });

  test('Bulk attendance — one status for several students, then changed', async ({ page }) => {
    const ctx = await setup(page, 'bulk', { n: 2 });
    const day = '2026-11-16';
    const mark = status =>
      page.evaluate(({ ids, day, status }) => window.v2.bulkAttendance(ids, day, status), {
        ids: ctx.enrollmentIds,
        day,
        status,
      });
    const read = async () =>
      (
        await rows(page, 'attendance', 'enrollment_id, attendance_date, status', {
          enrollment_id: ctx.enrollmentIds,
        })
      ).sort((a, b) => a.enrollment_id.localeCompare(b.enrollment_id));
    const expected = status =>
      [...ctx.enrollmentIds].sort().map(id => ({ enrollment_id: id, attendance_date: day, status }));

    await mark('Absent');
    await cycle(page, ctx.courseId);
    expect(await read()).toEqual(expected('Absent'));

    await mark('Late');
    await cycle(page, ctx.courseId);
    expect(await read(), 'the day changed, not added to').toEqual(expected('Late'));
  });

  test("Send Answer — the student's question answered", async ({ page }) => {
    const ctx = await setup(page, 'answer');
    const question = 'Why is my conclusion not enough?';
    const reflection = await studentAsks(page, ctx, { makes_sense: 'not_sure', question });
    expect(reflection.ok, 'the student page sent the question: ' + JSON.stringify(reflection)).toBe(true);

    await cycle(page, ctx.courseId);
    const id = await waitForReflection(page, ctx);
    const out = await page.evaluate(
      ({ cid, id }) =>
        window.answerReflection(cid, id, 'It restates your result; say what it means.', crypto.randomUUID()),
      { cid: ctx.courseId, id },
    );
    expect(out.result).toBe('answered');
    await cycle(page, ctx.courseId);
    const r = await serverReflection(page, ctx);
    expect(r).toMatchObject({
      makes_sense: 'not_sure',
      question,
      answer: 'It restates your result; say what it means.',
    });
    expect(r.answered_at).not.toBeNull();
    const again = await page.evaluate(
      ({ cid, id }) => window.answerReflection(cid, id, 'A second answer.', crypto.randomUUID()),
      { cid: ctx.courseId, id },
    );
    expect(again.result, 'answered once').toBe('already_answered');
  });

  test('race-immediate-signOut — attendance, DIBELS and self-assessment must drain', async ({ page }) => {
    const ctx = await setup(page, 'race', { dibels: true });
    await page.evaluate(
      ({ cid, sid, aid }) => {
        window.saveTermAttendance(cid, sid, 'term-1', 3, 1);
        window.saveDibelsScore(cid, sid, aid, 'eoy', { orfWrc: 90, orfErrors: 2, mazeCorrect: 20, mazeIncorrect: 1 });
        window.saveCoreSelfAssessment(cid, sid, 'T1', 'CT', { level: 2, text: 'Trying new ideas.', goal: '' });
      },
      { cid: ctx.courseId, sid: ctx.enrollmentId, aid: ctx.assessmentId },
    );
    await recycleSession(page);
    expect(await rows(page, 'term_rating', 'absences, lates', { enrollment_id: ctx.enrollmentId, term: 1 })).toEqual([
      { absences: 3, lates: 1 },
    ]);
    expect(
      await rows(page, 'dibels_score', 'period, orf_wrc', {
        enrollment_id: ctx.enrollmentId,
        assessment_id: ctx.assessmentId,
      }),
    ).toEqual([{ period: 'eoy', orf_wrc: 90 }]);
    expect(
      await rows(page, 'core_self_assessment', 'core_id, level, body', { enrollment_id: ctx.enrollmentId }),
    ).toEqual([{ core_id: 'CT', level: 2, body: 'Trying new ideas.' }]);
  });

  test('value round-trip — self-assessment words and an answer come back exact', async ({ page }) => {
    const ctx = await setup(page, 'roundtrip');
    const text = 'Je parle — “clearly” & <b>calmly</b>; 100% ✓';
    const goal = 'Ünïcode goal: ask “why?” <twice> & listen…';
    await page.evaluate(
      ({ cid, sid, text, goal }) =>
        window.saveCoreSelfAssessment(cid, sid, 'T1', 'PPI', { level: 1, text: '  ' + text + '  ', goal }),
      { cid: ctx.courseId, sid: ctx.enrollmentId, text, goal },
    );
    const answer = 'Line one — “quoted” & <i>tagged</i>.\nLine two: 3 × 4 = 12 ✓';
    expect((await studentAsks(page, ctx, { makes_sense: 'not_sure', question: 'What does “cite” mean?' })).ok).toBe(
      true,
    );
    await cycle(page, ctx.courseId);
    const id = await waitForReflection(page, ctx);
    expect(
      (
        await page.evaluate(({ cid, id, answer }) => window.answerReflection(cid, id, answer, crypto.randomUUID()), {
          cid: ctx.courseId,
          id,
          answer,
        })
      ).result,
    ).toBe('answered');
    await cycle(page, ctx.courseId);
    expect(
      await rows(page, 'core_self_assessment', 'body, goal', { enrollment_id: ctx.enrollmentId }),
      'trimmed, otherwise exact',
    ).toEqual([{ body: text, goal }]);
    const r = await serverReflection(page, ctx);
    expect(r.question).toBe('What does “cite” mean?');
    expect(r.answer).toBe(answer);
  });

  /* The student's side, as the student page does it: the class's student
     page on with Reflect on Feedback, a grade returned, a printed card,
     then card → verify (the card's own password: the student has no
     birthday or number on file) → reflect. */
  async function studentAsks(page, ctx, reflection) {
    return page.evaluate(
      async ({ cid, sid, aid, reflection }) => {
        const settings = await window.saveReturnSettings(cid, {
          student_page_enabled: true,
          return_grades: 'on_return',
        });
        if (!settings || !settings.ok) return { ok: false, step: 'student page', settings };
        const opts = await window.setCourseFeedbackOptions(cid, { reflect_on_feedback: true }, crypto.randomUUID());
        if (!opts || opts.reflect_on_feedback !== true) return { ok: false, step: 'reflect on feedback', opts };
        window.Grader.setLevel(cid, sid, aid, 'overall', 3, 0);
        const back = window.Grader.returnGrades(cid, aid, [sid]);
        if (!back || back.returned !== 1) return { ok: false, step: 'return', back };
        // The Return is in the database before the student asks (the outbox sends it).
        for (let i = 0; i < 30; i++) {
          const g = await window._supabase
            .from('grade_return')
            .select('is_draft, returned_at')
            .eq('enrollment_id', sid)
            .eq('assessment_id', aid)
            .maybeSingle();
          if (g.data && !g.data.is_draft && g.data.returned_at) break;
          await new Promise(res => setTimeout(res, 1000));
        }
        const made = await window.makeStudentCards(cid, [{ enrollment_id: sid, replaces: null }]);
        const card = made && made.data && made.data.results && made.data.results[0];
        if (!card || card.result !== 'made' || !card.code || !card.password) {
          return { ok: false, step: 'card', result: card && card.result };
        }
        const base = String(window.__ENV.SUPABASE_URL).replace(/\/$/, '');
        const ask = body =>
          fetch(base + '/functions/v1/student-submit?forceFunctionRegion=ca-central-1', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            credentials: 'omit',
            cache: 'no-store',
          }).then(r => r.json());
        const seen = await ask({ route: 'card', code: card.code });
        if (!seen || seen.ok !== true) return { ok: false, step: 'card route', error: seen && seen.error };
        const who = await ask({ route: 'verify', code: card.code, password: card.password });
        if (!who || who.ok !== true || !who.session_token) {
          return { ok: false, step: 'verify', error: who && who.error };
        }
        const sent = await ask({
          route: 'reflect',
          session: who.session_token,
          enrollment_id: sid,
          assessment_id: aid,
          reflection,
        });
        await ask({ route: 'done', session: who.session_token });
        return sent && sent.ok === true ? { ok: true } : { ok: false, step: 'reflect', error: sent && sent.error };
      },
      { cid: ctx.courseId, sid: ctx.enrollmentId, aid: ctx.assessmentId, reflection },
    );
  }

  /** The class's feedback read, as Questions From Students reads it, until the reflection is in. */
  async function waitForReflection(page, ctx) {
    await page.waitForFunction(
      async ({ cid, sid }) => {
        await window.refreshCourseFeedback(cid, { force: true });
        return window.getQuestionsWaiting(cid, sid).length === 1;
      },
      { cid: ctx.courseId, sid: ctx.enrollmentId },
      { timeout: 30_000, polling: 2_000 },
    );
    return page.evaluate(({ cid, sid }) => window.getQuestionsWaiting(cid, sid)[0].id, {
      cid: ctx.courseId,
      sid: ctx.enrollmentId,
    });
  }

  async function serverReflection(page, ctx) {
    return page.evaluate(
      async ({ cid, sid }) => {
        const r = await window._supabase.rpc('list_course_feedback', { p_course_id: cid });
        if (r.error) throw new Error('list_course_feedback: ' + r.error.message);
        return (r.data.reflections || []).find(x => x.enrollment_id === sid) || null;
      },
      { cid: ctx.courseId, sid: ctx.enrollmentId },
    );
  }
});

import { test, expect } from '@playwright/test';
import { signIn, recycleSession } from '../helpers/auth.js';
import { cleanupTestCourses, createTestCourse, makeCourseName, openClass } from '../helpers/course.js';
import { makeStudent, makeAssessment } from '../helpers/fixtures.js';
import { turnStudentPageOn, studentLogin, studentAsk } from '../helpers/student.js';

/**
 * Marking a quiz's Text answers — the points and the note a teacher gives
 * to a student's written answer.
 *
 * Production write path is QuizTries.mark (shared/data-quiz-tries.js, what
 * the quiz marking screen calls) → mark_quiz_answer, through the outbox
 * under a key. The student's try is made the way the student page makes it:
 * a printed card, then the quiz, quiz-save and quiz-send routes of the
 * student-submit function. Read back through list_quiz_tries
 * (QuizTries.load), the app's own read; the table is not selectable.
 *
 * Server rules these tests read back (migrations/baseline/30-functions.sql):
 * points are 0 to the question's points and only a Text answer takes them; a
 * note is trimmed, '' is stored as null, at most 1000 characters; null
 * points take the marking away (the answer waits again); a try that is not
 * sent cannot be marked.
 */

const ENV_OK = !!(
  process.env.TEST_USER_EMAIL &&
  process.env.TEST_USER_PASSWORD &&
  process.env.SUPABASE_URL &&
  process.env.SUPABASE_KEY
);

test.describe('Quiz marking — persistence across sign-out', () => {
  test.skip(!ENV_OK, 'Real-Supabase tests require .env (see e2e-real/README.md)');

  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await cleanupTestCourses(page);
  });

  async function cycle(page, ctx) {
    await recycleSession(page);
    await openClass(page, ctx.courseId);
  }

  /**
   * A class with one student and a quiz of one Text question (4 points), the
   * student's try sent. Resolves ids: the try, and the Text question.
   */
  async function setup(page, suffix) {
    const courseId = await createTestCourse(page, makeCourseName(`qmk-${suffix}`));
    await page.evaluate(
      ({ cid, s, a }) => {
        window.saveStudents(cid, [s]);
        window.saveAssessments(cid, [a]);
      },
      {
        cid: courseId,
        s: makeStudent({ firstName: 'Mark', lastName: 'Probe' }),
        a: makeAssessment({ title: 'Marking Probe' }),
      },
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
    await turnStudentPageOn(page, courseId);
    const ctx = await page.evaluate(
      cid => ({
        courseId: cid,
        enrollmentId: window.getStudents(cid)[0].id,
        assessmentId: window.getAssessments(cid)[0].id,
      }),
      courseId,
    );
    const saved = await page.evaluate(
      async ({ cid, aid }) => {
        if (!(await window.probeQuizzes(cid))) return { ok: false, step: 'not offered' };
        const read = await window.loadQuiz(cid, aid);
        const payload = Object.assign(window.quizDefaults(), {
          updated_at: read && read.quiz ? read.quiz.updated_at : null,
          tries: 2,
          questions: [
            {
              kind: 'text',
              prompt: 'Explain how a lever helps.',
              choices: null,
              multiple: false,
              points: 4,
              tag_id: null,
              key: { answer: null },
            },
          ],
        });
        const out = window.saveQuiz(cid, aid, payload, []);
        await window.waitForPendingSyncs(15_000);
        return out;
      },
      { cid: courseId, aid: ctx.assessmentId },
    );
    expect(saved, 'quiz saved').toMatchObject({ ok: true });

    const student = await studentLogin(page, courseId, ctx.enrollmentId);
    const opened = await studentAsk(page, student, 'quiz', { assessment_id: ctx.assessmentId });
    expect(opened.ok, 'quiz opened: ' + JSON.stringify(opened)).toBe(true);
    ctx.questionId = opened.questions[0].id;
    const answered = await studentAsk(page, student, 'quiz-save', {
      assessment_id: ctx.assessmentId,
      question_id: ctx.questionId,
      answer: 'A lever turns a small push into a big lift.',
    });
    expect(answered.ok, 'answer saved: ' + JSON.stringify(answered)).toBe(true);
    const sent = await studentAsk(page, student, 'quiz-send', { assessment_id: ctx.assessmentId });
    expect(sent.ok, 'try sent: ' + JSON.stringify(sent)).toBe(true);
    await studentAsk(page, student, 'done');

    // The marking screen reads the tries when it opens.
    await cycle(page, ctx);
    ctx.attemptId = (await tries(page, ctx)).tries[0].attempt_id;
    return ctx;
  }

  /** The student's tries as the marking screen reads them: { tries: [{ attempt_id, answers }] }. */
  async function tries(page, ctx) {
    return page.evaluate(
      async ({ cid, aid, sid }) => {
        await window.probeQuizzes(cid);
        const r = await window.QuizTries.load(cid, aid);
        if (!r) throw new Error('list_quiz_tries: not read');
        return r.students.find(s => s.enrollment_id === sid);
      },
      { cid: ctx.courseId, aid: ctx.assessmentId, sid: ctx.enrollmentId },
    );
  }

  async function answerOf(page, ctx) {
    const t = await tries(page, ctx);
    return t.tries[0].answers.find(a => a.question_id === ctx.questionId);
  }

  const mark = (page, ctx, points, note) =>
    page.evaluate(
      async ({ cid, aid, attempt, q, points, note }) => {
        const r = await window.QuizTries.mark(cid, aid, attempt, q, points, note);
        await window.waitForPendingSyncs(15_000);
        return r;
      },
      { cid: ctx.courseId, aid: ctx.assessmentId, attempt: ctx.attemptId, q: ctx.questionId, points, note },
    );

  test('points and note — given, changed and taken away across sign-out', async ({ page }) => {
    const ctx = await setup(page, 'mark');
    const first = await answerOf(page, ctx);
    expect(first.answer).toBe('A lever turns a small push into a big lift.');
    expect(first.given_points, 'waiting to be marked').toBeNull();

    expect(await mark(page, ctx, 3, 'Good. Name the fulcrum next time.')).toMatchObject({ ok: true });
    await cycle(page, ctx);
    let a = await answerOf(page, ctx);
    expect(a.given_points).toBe(3);
    expect(a.note).toBe('Good. Name the fulcrum next time.');

    expect(await mark(page, ctx, 4, '')).toMatchObject({ ok: true });
    await cycle(page, ctx);
    a = await answerOf(page, ctx);
    expect(a.given_points, 'the second marking replaced the first').toBe(4);
    expect(a.note, 'an empty note is stored as none').toBeNull();

    expect(await mark(page, ctx, null, null)).toMatchObject({ ok: true });
    await cycle(page, ctx);
    a = await answerOf(page, ctx);
    expect(a.given_points, 'taking the marking away makes it wait again').toBeNull();
  });

  test('refused points — more than the question is worth change nothing', async ({ page }) => {
    const ctx = await setup(page, 'refused');
    expect(await mark(page, ctx, 2, 'Fine.')).toMatchObject({ ok: true });
    const over = await mark(page, ctx, 5, 'Too many.');
    expect(over.ok, 'the server refuses 5 of 4 points').toBe(false);
    await cycle(page, ctx);
    const a = await answerOf(page, ctx);
    expect(a.given_points).toBe(2);
    expect(a.note).toBe('Fine.');
  });

  test('race-immediate-signOut — a marking must drain', async ({ page }) => {
    const ctx = await setup(page, 'race');
    await page.evaluate(
      ({ cid, aid, attempt, q }) => {
        window.QuizTries.mark(cid, aid, attempt, q, 1.5, 'Raced.');
      },
      { cid: ctx.courseId, aid: ctx.assessmentId, attempt: ctx.attemptId, q: ctx.questionId },
    );
    await recycleSession(page);
    await openClass(page, ctx.courseId);
    const a = await answerOf(page, ctx);
    expect(a.given_points).toBe(1.5);
    expect(a.note).toBe('Raced.');
  });

  test('value round-trip — the note comes back exact, trimmed at the ends', async ({ page }) => {
    const ctx = await setup(page, 'roundtrip');
    const note = 'Ünïcode — “lever” <b>&</b> 50% ✓\nSecond line.';
    expect(await mark(page, ctx, 2.5, '  ' + note + '  ')).toMatchObject({ ok: true });
    await cycle(page, ctx);
    const a = await answerOf(page, ctx);
    expect(a.note).toBe(note);
    expect(a.given_points).toBe(2.5);
  });
});

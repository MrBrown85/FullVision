import { test, expect } from '@playwright/test';
import { signIn, recycleSession } from '../helpers/auth.js';
import { archiveTestCourses, createTestCourse, makeCourseName, openClass } from '../helpers/course.js';
import { makeStudent, makeAssessment } from '../helpers/fixtures.js';

/**
 * Quizzes and pair or group work.
 *
 * Production write path:
 *   saveQuiz (the quiz builder's Save; shared/data-quizzes.js) → save_quiz,
 *     after probeQuizzes has found list_quiz, as the Assignments page does;
 *   saveAssessments with a piece's collaboration, pairs and groups (the
 *     Pairs and Groups panel) → save_collab.
 *
 * What is read back: list_quiz (the app's own read; quiz, questions with
 * their key) and the assessment row's collab_mode and collab_config.
 * The server's rules (migrations/baseline/30-functions.sql): a quiz needs
 * the class's student page on and is not offered on a DIBELS, pair or group
 * piece; a save names the updated_at it was made on (null for a new quiz),
 * else it is stale; questions left out are deleted (archived once
 * answered); null removes the quiz while no student has started it. A
 * piece's collab_mode is none, pairs or groups, and none clears the config.
 */

const ENV_OK = !!(
  process.env.TEST_USER_EMAIL &&
  process.env.TEST_USER_PASSWORD &&
  process.env.SUPABASE_URL &&
  process.env.SUPABASE_KEY
);

test.describe('Quizzes and pairs or groups — persistence across sign-out', () => {
  test.skip(!ENV_OK, 'Real-Supabase tests require .env (see e2e-real/README.md)');

  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await archiveTestCourses(page);
  });

  async function cycle(page, courseId) {
    await recycleSession(page);
    await openClass(page, courseId);
  }

  async function setup(page, suffix, { n = 1, studentPage = false } = {}) {
    const courseId = await createTestCourse(page, makeCourseName(`quiz-${suffix}`));
    const students = Array.from({ length: n }, (_, i) => makeStudent({ firstName: 'Quiz' + i, lastName: 'Probe' }));
    await page.evaluate(
      ({ cid, students, a }) => {
        window.saveStudents(cid, students);
        window.saveAssessments(cid, [a]);
      },
      { cid: courseId, students, a: makeAssessment({ title: 'Quiz Probe' }) },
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
    if (studentPage) {
      const on = await page.evaluate(
        cid => window.saveReturnSettings(cid, { student_page_enabled: true, return_grades: 'on_return' }),
        courseId,
      );
      expect(on, 'student page turned on').toMatchObject({ ok: true });
    }
    return page.evaluate(
      cid => ({
        courseId: cid,
        enrollmentIds: window.getStudents(cid).map(s => s.id),
        assessmentId: window.getAssessments(cid)[0].id,
      }),
      courseId,
    );
  }

  /** The quiz builder: find quizzes offered, read the quiz, then save on the updated_at it read. */
  async function saveQuiz(page, ctx, build) {
    return page.evaluate(
      async ({ cid, aid, build }) => {
        if (!(await window.probeQuizzes(cid))) return { ok: false, step: 'not offered' };
        const read = await window.loadQuiz(cid, aid);
        if (!read) return { ok: false, step: 'read' };
        const id = () => window.quizNewId();
        let payload = null;
        if (build) {
          const choices = build.choices.map(text => ({ id: id(), text }));
          payload = Object.assign(window.quizDefaults(), build.settings || {}, {
            updated_at: read.quiz ? read.quiz.updated_at : null,
            questions: [
              {
                kind: 'choice',
                prompt: build.prompt,
                choices,
                multiple: false,
                points: 2,
                tag_id: null,
                key: { answer: [choices[build.right].id], why: build.why || null },
              },
              {
                kind: 'number',
                prompt: 'How many legs does an insect have?',
                points: 1,
                tag_id: null,
                key: { answer: 6, tolerance: 0 },
              },
            ].slice(0, build.questions || 2),
          });
          const problem = window.quizPayloadProblem(payload, []);
          if (problem) return { ok: false, step: 'payload', problem };
        }
        const out = window.saveQuiz(cid, aid, payload, []);
        await window.waitForPendingSyncs(15_000);
        return out;
      },
      { cid: ctx.courseId, aid: ctx.assessmentId, build },
    );
  }

  async function serverQuiz(page, ctx) {
    return page.evaluate(async aid => {
      const r = await window._supabase.rpc('list_quiz', { p_assessment_id: aid });
      if (r.error) throw new Error('list_quiz: ' + r.error.message);
      return r.data;
    }, ctx.assessmentId);
  }

  async function collabRow(page, ctx) {
    return page.evaluate(async aid => {
      const r = await window._supabase
        .from('assessment')
        .select('collab_mode, collab_config')
        .eq('id', aid)
        .maybeSingle();
      if (r.error) throw new Error('assessment read: ' + r.error.message);
      return r.data;
    }, ctx.assessmentId);
  }

  /** The Pairs and Groups panel: the piece saved with its collaboration. */
  const saveCollab = (page, ctx, fields) =>
    page.evaluate(
      ({ cid, aid, fields }) => {
        const a = window.getAssessments(cid).find(x => x.id === aid);
        window.saveAssessments(cid, [Object.assign({}, a, fields)]);
      },
      { cid: ctx.courseId, aid: ctx.assessmentId, fields },
    );

  test('Quiz — made, changed, removed', async ({ page }) => {
    const ctx = await setup(page, 'quiz', { studentPage: true });
    let out = await saveQuiz(page, ctx, {
      prompt: 'Which part of the cell holds its DNA?',
      choices: ['Nucleus', 'Cell wall', 'Ribosome'],
      right: 0,
      why: 'The nucleus keeps the DNA.',
      settings: { tries: 2, shows: 'right' },
    });
    expect(out).toMatchObject({ ok: true });
    await cycle(page, ctx.courseId);
    let q = await serverQuiz(page, ctx);
    expect(q.quiz).toMatchObject({ tries: 2, shows: 'right', counts: 'best' });
    expect(q.questions.map(x => x.kind)).toEqual(['choice', 'number']);
    expect(q.questions[0].prompt).toBe('Which part of the cell holds its DNA?');
    expect(q.questions[0].choices.map(c => c.text)).toEqual(['Nucleus', 'Cell wall', 'Ribosome']);
    expect(q.questions[0].key.answer).toEqual([q.questions[0].choices[0].id]);
    expect(q.questions[0].key.why).toBe('The nucleus keeps the DNA.');
    expect(q.questions[1].key).toMatchObject({ answer: 6, tolerance: 0 });

    out = await saveQuiz(page, ctx, {
      prompt: 'Which part of a plant cell is rigid?',
      choices: ['Nucleus', 'Cell wall'],
      right: 1,
      questions: 1,
      settings: { tries: 0, counts: 'latest', shows: 'grade' },
    });
    expect(out).toMatchObject({ ok: true });
    await cycle(page, ctx.courseId);
    q = await serverQuiz(page, ctx);
    expect(q.quiz).toMatchObject({ tries: 0, counts: 'latest', shows: 'grade' });
    expect(q.questions, 'the left-out question is gone').toHaveLength(1);
    expect(q.questions[0].prompt).toBe('Which part of a plant cell is rigid?');
    expect(q.questions[0].key.answer).toEqual([q.questions[0].choices[1].id]);
    expect(q.archived, 'nothing archived: no student answered').toEqual([]);

    out = await saveQuiz(page, ctx, null);
    expect(out).toMatchObject({ ok: true });
    await cycle(page, ctx.courseId);
    q = await serverQuiz(page, ctx);
    expect(q.quiz, 'the quiz is removed').toBeNull();
    expect(q.questions).toEqual([]);
  });

  test('Pairs and groups — set as pairs, then groups, then none', async ({ page }) => {
    const ctx = await setup(page, 'collab', { n: 4 });
    const [a, b, c, d] = ctx.enrollmentIds;

    await saveCollab(page, ctx, {
      collaboration: 'pairs',
      pairs: [
        [a, b],
        [c, d],
      ],
    });
    await cycle(page, ctx.courseId);
    let row = await collabRow(page, ctx);
    expect(row.collab_mode).toBe('pairs');
    expect(row.collab_config.pairs).toEqual([
      [a, b],
      [c, d],
    ]);

    await saveCollab(page, ctx, { collaboration: 'groups', pairs: [], groups: [[a, b, c]], excludedStudents: [d] });
    await cycle(page, ctx.courseId);
    row = await collabRow(page, ctx);
    expect(row.collab_mode).toBe('groups');
    expect(row.collab_config.groups).toEqual([[a, b, c]]);
    expect(row.collab_config.excludedStudents).toEqual([d]);
    expect(row.collab_config.pairs, 'the pairs went').toBeUndefined();

    await saveCollab(page, ctx, { collaboration: 'none', groups: [], excludedStudents: [] });
    await cycle(page, ctx.courseId);
    row = await collabRow(page, ctx);
    expect(row.collab_mode).toBe('none');
    expect(row.collab_config, 'none clears the config').toBeNull();
  });

  test('race-immediate-signOut — a quiz and groups must drain', async ({ page }) => {
    const ctx = await setup(page, 'race', { n: 2, studentPage: true });
    // A quiz is not offered on a group piece: a second piece takes the groups.
    await page.evaluate(({ cid, a }) => window.saveAssessments(cid, window.getAssessments(cid).concat([a])), {
      cid: ctx.courseId,
      a: makeAssessment({ title: 'Group Probe' }),
    });
    await page.waitForFunction(
      cid =>
        window.getAssessments(cid).length === 2 && window.getAssessments(cid).every(x => /^[0-9a-f]{8}-/i.test(x.id)),
      ctx.courseId,
      { timeout: 15_000 },
    );
    const groupPiece = await page.evaluate(({ cid, quiz }) => window.getAssessments(cid).find(x => x.id !== quiz).id, {
      cid: ctx.courseId,
      quiz: ctx.assessmentId,
    });
    expect(await page.evaluate(cid => window.probeQuizzes(cid), ctx.courseId)).toBe(true);
    await page.evaluate(
      async ({ cid, quiz, group, ids }) => {
        await window.loadQuiz(cid, quiz);
        const choices = [
          { id: window.quizNewId(), text: 'Yes' },
          { id: window.quizNewId(), text: 'No' },
        ];
        window.saveQuiz(
          cid,
          quiz,
          Object.assign(window.quizDefaults(), {
            updated_at: null,
            questions: [
              {
                kind: 'choice',
                prompt: 'Raced?',
                choices,
                multiple: false,
                points: 1,
                tag_id: null,
                key: { answer: [choices[0].id] },
              },
            ],
          }),
          [],
        );
        const g = window.getAssessments(cid).find(x => x.id === group);
        window.saveAssessments(
          cid,
          window
            .getAssessments(cid)
            .map(x => (x.id === group ? Object.assign({}, g, { collaboration: 'groups', groups: [ids] }) : x)),
        );
      },
      { cid: ctx.courseId, quiz: ctx.assessmentId, group: groupPiece, ids: ctx.enrollmentIds },
    );
    await recycleSession(page);
    const q = await serverQuiz(page, ctx);
    expect(
      q.questions.map(x => x.prompt),
      'the quiz reached the database',
    ).toEqual(['Raced?']);
    const row = await collabRow(page, { assessmentId: groupPiece });
    expect(row.collab_mode).toBe('groups');
    expect(row.collab_config.groups).toEqual([ctx.enrollmentIds]);
  });

  test('value round-trip — question, choice and why text come back exact', async ({ page }) => {
    const ctx = await setup(page, 'roundtrip', { studentPage: true });
    const prompt = 'Which is “right” — <b>A</b> & B? 50% ✓';
    const choices = ['Ünïcode — “A”', '<i>B</i> & more…'];
    const why = 'Because 3 × 4 = 12 — “always”.';
    expect(await saveQuiz(page, ctx, { prompt, choices, right: 1, why, questions: 1 })).toMatchObject({ ok: true });
    await cycle(page, ctx.courseId);
    const q = (await serverQuiz(page, ctx)).questions[0];
    expect(q.prompt).toBe(prompt);
    expect(q.choices.map(c => c.text)).toEqual(choices);
    expect(q.key.why).toBe(why);
  });
});

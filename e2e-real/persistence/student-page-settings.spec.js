import { test, expect } from '@playwright/test';
import { signIn, recycleSession } from '../helpers/auth.js';
import { cleanupTestCourses, createTestCourse, makeCourseName, openClass } from '../helpers/course.js';
import { makeStudent, makeAssessment } from '../helpers/fixtures.js';

/**
 * Student page settings: the switches and options a teacher sets for a class
 * under Class Settings > Student Page, Student Cards and the rubric printer.
 *
 * Production write path (each is what its screen calls):
 *   setCourseSendWork (Send Work)                    → set_course_send_work
 *   setCourseFeedbackOptions (Reflect on Feedback,
 *     Show My Learning)                              → set_course_feedback_options
 *   setStudentPageOptions (a student's Show Overall
 *     Grade and Pause, after loadStudentPageOptions) → set_student_page_options
 *   setCardsWorkUntil (Cards Work Until)             → set_cards_work_until
 *   makeStudentCards, markStudentCardsPrinted (Make
 *     and Print, then Printed)                       → teacher-cards, mark_student_cards_printed
 *   setRubricPrints (Print Rubrics)                  → set_rubric_printed
 *   Questionnaires.setOn (a Reflect tab's switch)    → set_questionnaire_on
 *
 * Read back with the tables a teacher may select (course, enrollment,
 * rubric_print, questionnaire) and list_student_cards, since student_card is
 * not selectable. All of these sit behind the
 * class's student page switch, so each test turns it on first, as Class
 * Settings does.
 *
 * Not tested, because no screen calls it: bulk_apply_pronouns (only the
 * unused window.bulkApplyPronouns in shared/data-roster.js). See the pull
 * request.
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

test.describe('Student page settings — persistence across sign-out', () => {
  test.skip(!ENV_OK, 'Real-Supabase tests require .env (see e2e-real/README.md)');

  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await cleanupTestCourses(page);
  });

  async function cycle(page, courseId) {
    await recycleSession(page);
    await openClass(page, courseId);
  }

  /** A class with `students` students and one piece, its student page switched on. */
  async function setup(page, suffix, { students = 1 } = {}) {
    const courseId = await createTestCourse(page, makeCourseName(`spset-${suffix}`));
    const roster = Array.from({ length: students }, (_, i) =>
      makeStudent({ firstName: 'Setting' + i, lastName: 'Probe' + i }),
    );
    await page.evaluate(
      ({ cid, roster, a }) => {
        window.saveStudents(cid, roster);
        window.saveAssessments(cid, [a]);
      },
      { cid: courseId, roster, a: makeAssessment() },
    );
    await page.waitForFunction(
      ({ cid, n }) => {
        const ok = v => /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(v || '');
        const s = window.getStudents(cid);
        const a = window.getAssessments(cid);
        return s && s.length === n && s.every(x => ok(x.id)) && a && a.length === 1 && ok(a[0].id);
      },
      { cid: courseId, n: students },
      { timeout: 15_000 },
    );
    await openClass(page, courseId);
    const on = await page.evaluate(
      cid => window.saveReturnSettings(cid, { student_page_enabled: true, return_grades: 'on_return' }),
      courseId,
    );
    expect(on, 'student page turned on').toMatchObject({ ok: true });
    return page.evaluate(
      cid => ({
        courseId: cid,
        studentIds: window.getStudents(cid).map(s => s.id),
        assessmentId: window.getAssessments(cid)[0].id,
      }),
      courseId,
    );
  }

  async function courseRow(page, courseId, columns) {
    return page.evaluate(
      async ({ cid, columns }) => {
        const r = await window._supabase.from('course').select(columns).eq('id', cid).maybeSingle();
        if (r.error) throw new Error('course read: ' + r.error.message);
        return r.data;
      },
      { cid: courseId, columns },
    );
  }

  // ── Send Work ──────────────────────────────────────────────

  test('Send Work — on, then off, persists across sign-out', async ({ page }) => {
    const ctx = await setup(page, 'send');
    const set = on =>
      page.evaluate(({ cid, on }) => window.setCourseSendWork(cid, { send_work: on }), { cid: ctx.courseId, on });

    expect(await set(true)).toMatchObject({ ok: true });
    await cycle(page, ctx.courseId);
    expect((await courseRow(page, ctx.courseId, 'send_work')).send_work).toBe(true);
    expect(
      await page.evaluate(cid => window.getCourseSendWork(cid).send_work, ctx.courseId),
      'the app reads it back',
    ).toBe(true);

    expect(await set(false)).toMatchObject({ ok: true });
    await cycle(page, ctx.courseId);
    expect((await courseRow(page, ctx.courseId, 'send_work')).send_work).toBe(false);
  });

  test('race-immediate-signOut — Send Work must drain', async ({ page }) => {
    const ctx = await setup(page, 'send-race');
    await page.evaluate(cid => {
      window.setCourseSendWork(cid, { send_work: true });
    }, ctx.courseId);
    await recycleSession(page);
    expect((await courseRow(page, ctx.courseId, 'send_work')).send_work, 'Send Work reaches Supabase').toBe(true);
  });

  // ── Reflect on Feedback and Show My Learning ───────────────

  test('Reflect on Feedback and Show My Learning — each switch alone, then both', async ({ page }) => {
    const ctx = await setup(page, 'feedback');
    const set = patch =>
      page.evaluate(({ cid, patch, k }) => window.setCourseFeedbackOptions(cid, patch, k), {
        cid: ctx.courseId,
        patch,
        k: key(),
      });
    const read = () => courseRow(page, ctx.courseId, 'reflect_on_feedback, show_my_learning');

    expect(await set({ reflect_on_feedback: true })).toMatchObject({ reflect_on_feedback: true });
    await cycle(page, ctx.courseId);
    expect(await read(), 'a patch changes only what it names').toEqual({
      reflect_on_feedback: true,
      show_my_learning: false,
    });

    expect(await set({ show_my_learning: true })).toMatchObject({ show_my_learning: true });
    await cycle(page, ctx.courseId);
    expect(await read()).toEqual({ reflect_on_feedback: true, show_my_learning: true });

    await set({ reflect_on_feedback: false, show_my_learning: false });
    await cycle(page, ctx.courseId);
    expect(await read(), 'both turned off').toEqual({ reflect_on_feedback: false, show_my_learning: false });
  });

  test('race-immediate-signOut — feedback switches must drain', async ({ page }) => {
    const ctx = await setup(page, 'feedback-race');
    await page.evaluate(
      ({ cid, k }) => {
        window.setCourseFeedbackOptions(cid, { reflect_on_feedback: true, show_my_learning: true }, k);
      },
      { cid: ctx.courseId, k: key() },
    );
    await recycleSession(page);
    expect(await courseRow(page, ctx.courseId, 'reflect_on_feedback, show_my_learning')).toEqual({
      reflect_on_feedback: true,
      show_my_learning: true,
    });
  });

  // ── A student's own options ────────────────────────────────

  async function enrollmentRows(page, ids) {
    return page.evaluate(async ids => {
      const r = await window._supabase
        .from('enrollment')
        .select('id, show_overall_grade, page_paused_at')
        .in('id', ids);
      if (r.error) throw new Error('enrollment read: ' + r.error.message);
      return Object.fromEntries(r.data.map(x => [x.id, x]));
    }, ids);
  }

  async function setOptions(page, ctx, ids, change) {
    return page.evaluate(
      async ({ cid, ids, change, k }) => {
        await window.loadStudentPageOptions(cid, true);
        return window.setStudentPageOptions(cid, ids, change, k);
      },
      { cid: ctx.courseId, ids, change, k: key() },
    );
  }

  test('Student page options — Show Overall Grade and Pause for some students only', async ({ page }) => {
    const ctx = await setup(page, 'options', { students: 3 });
    const [a, b, c] = ctx.studentIds;

    expect(await setOptions(page, ctx, [a, b], { show_overall_grade: 'hide', paused: true })).toMatchObject({
      ok: true,
    });
    await cycle(page, ctx.courseId);
    let rows = await enrollmentRows(page, ctx.studentIds);
    expect(rows[a].show_overall_grade, 'hidden').toBe(false);
    expect(rows[a].page_paused_at, 'paused').not.toBeNull();
    expect(rows[b].show_overall_grade).toBe(false);
    expect(rows[b].page_paused_at).not.toBeNull();
    expect(rows[c].show_overall_grade, 'a student not named follows the class').toBeNull();
    expect(rows[c].page_paused_at).toBeNull();

    // Show for one, un-pause the other; the third is left alone.
    expect(await setOptions(page, ctx, [a], { show_overall_grade: 'show', paused: false })).toMatchObject({ ok: true });
    expect(await setOptions(page, ctx, [b], { show_overall_grade: 'class' })).toMatchObject({ ok: true });
    await cycle(page, ctx.courseId);
    rows = await enrollmentRows(page, ctx.studentIds);
    expect(rows[a].show_overall_grade, 'shown').toBe(true);
    expect(rows[a].page_paused_at, 'open again').toBeNull();
    expect(rows[b].show_overall_grade, 'back to the class').toBeNull();
    expect(rows[b].page_paused_at, 'still paused').not.toBeNull();
    expect(rows[c].show_overall_grade).toBeNull();

    // The app reads the same options back after sign-in.
    const read = await page.evaluate(async cid => {
      await window.loadStudentPageOptions(cid, true);
      return window.getStudentPageOptions(cid);
    }, ctx.courseId);
    expect(read[a]).toMatchObject({ show_overall_grade: 'show', paused_at: null });
    expect(read[b].paused_at).not.toBeNull();
    expect(read[c], 'a student with nothing set has no entry').toBeUndefined();
  });

  test('race-immediate-signOut — student page options must drain', async ({ page }) => {
    const ctx = await setup(page, 'options-race');
    const [a] = ctx.studentIds;
    await page.evaluate(
      async ({ cid, ids, k }) => {
        await window.loadStudentPageOptions(cid, true);
        window.setStudentPageOptions(cid, ids, { show_overall_grade: 'hide', paused: true }, k);
      },
      { cid: ctx.courseId, ids: [a], k: key() },
    );
    await recycleSession(page);
    const rows = await enrollmentRows(page, [a]);
    expect(rows[a].show_overall_grade).toBe(false);
    expect(rows[a].page_paused_at).not.toBeNull();
  });

  // ── Student cards: Cards Work Until, printed marks ─────────

  async function makeCard(page, ctx) {
    const made = await page.evaluate(
      ({ cid, eid }) => window.makeStudentCards(cid, [{ enrollment_id: eid, replaces: null }]),
      { cid: ctx.courseId, eid: ctx.studentIds[0] },
    );
    expect(made.error, 'teacher-cards answered').toBeNull();
    expect(made.data.results[0], 'a card was made').toMatchObject({ result: 'made' });
    return made.data.results[0].card_id;
  }

  async function cardRow(page, courseId, cardId) {
    return page.evaluate(
      async ({ cid, id }) => {
        const r = await window._supabase.rpc('list_student_cards', { p_course_id: cid });
        if (r.error) throw new Error('list_student_cards: ' + r.error.message);
        return (r.data || []).find(c => c.id === id) || null;
      },
      { cid: courseId, id: cardId },
    );
  }

  test('Cards Work Until — set on the class and on its cards, then back to the default', async ({ page }) => {
    const ctx = await setup(page, 'until');
    const cardId = await makeCard(page, ctx);
    const day = dayFromToday(40);
    const set = date =>
      page.evaluate(({ cid, date }) => window.setCardsWorkUntil(cid, date), { cid: ctx.courseId, date });

    await set(day);
    await cycle(page, ctx.courseId);
    expect((await courseRow(page, ctx.courseId, 'cards_work_until')).cards_work_until).toBe(day);
    expect((await cardRow(page, ctx.courseId, cardId)).works_until, 'the live card carries it').toBe(day);

    const later = dayFromToday(80);
    await set(later);
    await cycle(page, ctx.courseId);
    expect((await courseRow(page, ctx.courseId, 'cards_work_until')).cards_work_until).toBe(later);
    expect((await cardRow(page, ctx.courseId, cardId)).works_until).toBe(later);

    await set(null);
    await cycle(page, ctx.courseId);
    expect((await courseRow(page, ctx.courseId, 'cards_work_until')).cards_work_until, 'default again').toBeNull();
  });

  test('race-immediate-signOut — Cards Work Until must drain', async ({ page }) => {
    const ctx = await setup(page, 'until-race');
    const day = dayFromToday(33);
    await page.evaluate(
      ({ cid, day }) => {
        window.setCardsWorkUntil(cid, day);
      },
      { cid: ctx.courseId, day },
    );
    await recycleSession(page);
    expect((await courseRow(page, ctx.courseId, 'cards_work_until')).cards_work_until).toBe(day);
  });

  test('Cards printed — marked printed, persists across sign-out', async ({ page }) => {
    const ctx = await setup(page, 'printed');
    const cardId = await makeCard(page, ctx);
    expect((await cardRow(page, ctx.courseId, cardId)).printed_at, 'a new card is unprinted').toBeNull();

    const marked = await page.evaluate(({ cid, id }) => window.markStudentCardsPrinted(cid, [id]), {
      cid: ctx.courseId,
      id: cardId,
    });
    expect(marked.data).toMatchObject({ printed: 1 });
    await cycle(page, ctx.courseId);
    expect((await cardRow(page, ctx.courseId, cardId)).printed_at, 'printed_at reaches the server').not.toBeNull();
  });

  test('race-immediate-signOut — printed marks must drain', async ({ page }) => {
    const ctx = await setup(page, 'printed-race');
    const cardId = await makeCard(page, ctx);
    await page.evaluate(
      ({ cid, id }) => {
        window.markStudentCardsPrinted(cid, [id]);
      },
      { cid: ctx.courseId, id: cardId },
    );
    await recycleSession(page);
    expect((await cardRow(page, ctx.courseId, cardId)).printed_at).not.toBeNull();
  });

  // ── Print Rubrics ──────────────────────────────────────────

  async function printRows(page, aid) {
    return page.evaluate(async aid => {
      const r = await window._supabase
        .from('rubric_print')
        .select('enrollment_id, content_hash, printed_at')
        .eq('assessment_id', aid);
      if (r.error) throw new Error('rubric_print read: ' + r.error.message);
      return r.data;
    }, aid);
  }

  test('Print Rubrics — a mark per student, a changed sheet, then cleared', async ({ page }) => {
    const ctx = await setup(page, 'prints', { students: 2 });
    const [a, b] = ctx.studentIds;
    const at = new Date('2026-11-20T18:30:00Z').toISOString();
    const mark = marks =>
      page.evaluate(({ cid, aid, marks }) => window.setRubricPrints(cid, aid, marks), {
        cid: ctx.courseId,
        aid: ctx.assessmentId,
        marks,
      });

    await mark([
      { sid: a, hash: 'hash-a-1', at },
      { sid: b, hash: 'hash-b-1', at },
    ]);
    await cycle(page, ctx.courseId);
    let rows = await printRows(page, ctx.assessmentId);
    expect(rows.map(r => r.enrollment_id).sort()).toEqual([a, b].sort());
    const ra = rows.find(r => r.enrollment_id === a);
    expect(ra.content_hash).toBe('hash-a-1');
    expect(new Date(ra.printed_at).toISOString(), 'the print time is the one given').toBe(at);
    expect(
      await page.evaluate(({ cid, sid, aid }) => window.getRubricPrint(cid, sid, aid), {
        cid: ctx.courseId,
        sid: a,
        aid: ctx.assessmentId,
      }),
      'the app reads it back after sign-in',
    ).toMatchObject({ hash: 'hash-a-1' });

    // Reprinted after the sheet changed: the hash is replaced; the other student is untouched.
    await mark([{ sid: a, hash: 'hash-a-2' }]);
    await cycle(page, ctx.courseId);
    rows = await printRows(page, ctx.assessmentId);
    expect(rows.find(r => r.enrollment_id === a).content_hash).toBe('hash-a-2');
    expect(rows.find(r => r.enrollment_id === b).content_hash).toBe('hash-b-1');

    // A mark with no hash clears that student's print.
    await mark([{ sid: b, hash: '' }]);
    await cycle(page, ctx.courseId);
    rows = await printRows(page, ctx.assessmentId);
    expect(rows.map(r => r.enrollment_id)).toEqual([a]);
  });

  test('race-immediate-signOut — rubric prints must drain', async ({ page }) => {
    const ctx = await setup(page, 'prints-race');
    await page.evaluate(
      ({ cid, aid, sid }) => {
        window.setRubricPrints(cid, aid, [{ sid, hash: 'raced' }]);
      },
      { cid: ctx.courseId, aid: ctx.assessmentId, sid: ctx.studentIds[0] },
    );
    await recycleSession(page);
    const rows = await printRows(page, ctx.assessmentId);
    expect(rows.map(r => r.content_hash)).toEqual(['raced']);
  });

  // ── Reflect tab's on/off switch ────────────────────────────

  async function makeReflection(page, ctx) {
    const q = await page.evaluate(
      ({ cid }) =>
        window.Questionnaires.saveCustom(cid, {
          title: 'FV Setting Probe',
          theme: 'A probe',
          is_on: true,
          questions: [{ prompt: 'How did it go?', kind: 'text' }],
        }),
      { cid: ctx.courseId },
    );
    expect(q, 'the reflection was saved').not.toBeNull();
    return q.id;
  }

  async function questionnaireRow(page, id) {
    return page.evaluate(async id => {
      const r = await window._supabase.from('questionnaire').select('id, is_on, title').eq('id', id).maybeSingle();
      if (r.error) throw new Error('questionnaire read: ' + r.error.message);
      return r.data;
    }, id);
  }

  test('Reflection switch — turned off, then on again', async ({ page }) => {
    const ctx = await setup(page, 'reflect');
    const id = await makeReflection(page, ctx);
    expect((await questionnaireRow(page, id)).is_on).toBe(true);

    await page.evaluate(({ cid, id }) => window.Questionnaires.setOn(cid, id, false), { cid: ctx.courseId, id });
    await cycle(page, ctx.courseId);
    expect((await questionnaireRow(page, id)).is_on, 'off persists').toBe(false);

    await page.evaluate(
      async ({ cid, id }) => {
        // After a sign-in the page holds no reflections until the tab loads them.
        await window.Questionnaires.load(cid);
        return window.Questionnaires.setOn(cid, id, true);
      },
      { cid: ctx.courseId, id },
    );
    await cycle(page, ctx.courseId);
    expect((await questionnaireRow(page, id)).is_on, 'on persists').toBe(true);
  });

  test('race-immediate-signOut — the reflection switch must drain', async ({ page }) => {
    const ctx = await setup(page, 'reflect-race');
    const id = await makeReflection(page, ctx);
    await page.evaluate(
      ({ cid, id }) => {
        window.Questionnaires.setOn(cid, id, false);
      },
      { cid: ctx.courseId, id },
    );
    await recycleSession(page);
    expect((await questionnaireRow(page, id)).is_on).toBe(false);
  });
});

import { test, expect } from '@playwright/test';
import { signIn, recycleSession } from '../helpers/auth.js';
import { archiveTestCourses, createTestCourse, makeCourseName, openClass } from '../helpers/course.js';
import { makeStudent, makeAssessment } from '../helpers/fixtures.js';

/**
 * Rubric scoring and comments — a level on each criterion, the criterion's
 * comment and Went Beyond note, an Advanced Rubric's ticks, moving a piece's
 * scores to a copy of its rubric, and the rubric's Comment Bank.
 *
 * Production write path is window.Grader (shared/grader.js): setLevel on a
 * criterion id → upsert_rubric_score; setCriterionComment and setWentBeyond
 * → upsert_rubric_score with the note; setTick → set_rubric_check;
 * moveToRubric (Edit a Copy, teacher/assign-past.js) → move_rubric_scores.
 * The Comment Bank keeps its lines through window.RubricComments
 * (shared/rubric-comments.js) → add_criterion_comment and
 * add_rubric_overall_comment. fill_rubric is sent by window.fillRubric; the
 * Assignments page fills a row a criterion at a time through setLevel, so
 * no screen calls it today and the test calls that helper.
 *
 * The server's rules these tests read back (migrations/baseline/30-functions.sql):
 * a level is 1–4 with a modifier of −1, 0 or +1; a level of 0 with no note
 * deletes the rubric_score row, and with a note keeps it at value null; an
 * empty note is stored as null; a tick must be a checkbox of the
 * assessment's rubric; the Comment Bank refuses duplicates and anything
 * past 40.
 */

const ENV_OK = !!(
  process.env.TEST_USER_EMAIL &&
  process.env.TEST_USER_PASSWORD &&
  process.env.SUPABASE_URL &&
  process.env.SUPABASE_KEY
);

function makeRubric(name, opts = {}) {
  const r = Math.random().toString(36).slice(2, 8);
  return {
    id: 'rub-local-' + r,
    name,
    title: name,
    style: opts.style || 'standard',
    criteria: [
      {
        id: 'crit-a-' + r,
        name: 'Accuracy',
        label: 'Accuracy',
        weight: 1,
        levels: { 4: 'Exact', 3: 'Accurate', 2: 'Some errors', 1: 'Many errors' },
        checks: opts.style === 'advanced' ? [{ id: 'chk-a-' + r, level: 3, label: 'Units on every answer' }] : [],
      },
      {
        id: 'crit-b-' + r,
        name: 'Clarity',
        label: 'Clarity',
        weight: 1,
        levels: { 4: 'Crystal', 3: 'Clear', 2: 'Muddy', 1: 'Opaque' },
        checks: opts.style === 'advanced' ? [{ id: 'chk-b-' + r, level: 4, label: 'Explains each step' }] : [],
      },
    ],
  };
}

test.describe('Rubric scoring and comments — persistence across sign-out', () => {
  test.skip(!ENV_OK, 'Real-Supabase tests require .env (see e2e-real/README.md)');

  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await archiveTestCourses(page);
  });

  async function cycle(page, courseId) {
    await recycleSession(page);
    await openClass(page, courseId);
  }

  /**
   * A class with one student, the given rubrics saved, and one assessment
   * on the first rubric; every id is the server's.
   * Returns { courseId, enrollmentId, assessmentId, rubrics: [{ id, criteria: [{ id, checks: [id] }] }] }.
   */
  async function setup(page, suffix, rubrics) {
    const courseId = await createTestCourse(page, makeCourseName(`rubsc-${suffix}`));
    const student = makeStudent({ firstName: 'Rubric', lastName: 'Probe' });
    await page.evaluate(
      ({ cid, s, rs }) => {
        window.saveStudents(cid, [s]);
        window.saveRubrics(cid, rs);
      },
      { cid: courseId, s: student, rs: rubrics },
    );
    const ok = /^[0-9a-f]{8}-[0-9a-f]{4}-/i;
    await page.waitForFunction(
      ({ cid, n, src }) => {
        const re = new RegExp(src, 'i');
        const s = window.getStudents(cid);
        const rs = window.getRubrics(cid) || [];
        return (
          s &&
          s.length === 1 &&
          re.test(s[0].id) &&
          rs.length === n &&
          rs.every(
            r =>
              re.test(r.id) &&
              (r.criteria || []).length === 2 &&
              r.criteria.every(c => re.test(c.id) && (c.checks || []).every(k => re.test(k.id))),
          )
        );
      },
      { cid: courseId, n: rubrics.length, src: ok.source },
      { timeout: 20_000 },
    );
    const rubricIds = await page.evaluate(cid => window.getRubrics(cid).map(r => r.id), courseId);
    const assessment = makeAssessment({ title: 'Rubric Probe', rubricId: rubricIds[0] });
    await page.evaluate(({ cid, a }) => window.saveAssessments(cid, [a]), { cid: courseId, a: assessment });
    await page.waitForFunction(
      ({ cid, src }) => {
        const a = window.getAssessments(cid);
        return a && a.length === 1 && new RegExp(src, 'i').test(a[0].id);
      },
      { cid: courseId, src: ok.source },
      { timeout: 15_000 },
    );
    return page.evaluate(
      ({ cid, names }) => ({
        courseId: cid,
        enrollmentId: window.getStudents(cid)[0].id,
        assessmentId: window.getAssessments(cid)[0].id,
        rubrics: names.map(name => {
          const r = window.getRubrics(cid).find(x => (x.name || x.title) === name);
          return {
            id: r.id,
            criteria: r.criteria.map(c => ({ id: c.id, checks: (c.checks || []).map(k => k.id) })),
          };
        }),
      }),
      { cid: courseId, names: rubrics.map(r => r.name) },
    );
  }

  async function rubricScores(page, eid, aid) {
    return page.evaluate(
      async ({ eid, aid }) => {
        const r = await window._supabase
          .from('rubric_score')
          .select('criterion_id, value, modifier, comment, beyond')
          .eq('enrollment_id', eid)
          .eq('assessment_id', aid);
        if (r.error) throw new Error('rubric_score read: ' + r.error.message);
        const out = {};
        r.data.forEach(row => (out[row.criterion_id] = row));
        return out;
      },
      { eid, aid },
    );
  }

  const level = (page, ctx, critId, lvl, mod = 0) =>
    page.evaluate(({ cid, sid, aid, critId, lvl, mod }) => window.Grader.setLevel(cid, sid, aid, critId, lvl, mod), {
      cid: ctx.courseId,
      sid: ctx.enrollmentId,
      aid: ctx.assessmentId,
      critId,
      lvl,
      mod,
    });

  test('criterion levels — create, edit and clear across sign-out', async ({ page }) => {
    const ctx = await setup(page, 'levels', [makeRubric('Levels Rubric')]);
    const [c1, c2] = ctx.rubrics[0].criteria.map(c => c.id);
    await level(page, ctx, c1, 3);
    await level(page, ctx, c2, 2);
    await cycle(page, ctx.courseId);
    let rows = await rubricScores(page, ctx.enrollmentId, ctx.assessmentId);
    expect(rows[c1].value).toBe(3);
    expect(rows[c2].value).toBe(2);

    await level(page, ctx, c2, 4);
    await cycle(page, ctx.courseId);
    rows = await rubricScores(page, ctx.enrollmentId, ctx.assessmentId);
    expect(rows[c2].value, 'edited level persists, not the first').toBe(4);
    expect(rows[c1].value, 'the other criterion is untouched').toBe(3);

    await level(page, ctx, c1, 0);
    await cycle(page, ctx.courseId);
    rows = await rubricScores(page, ctx.enrollmentId, ctx.assessmentId);
    expect(rows[c1], 'a cleared level with no note leaves no row').toBeUndefined();
    expect(rows[c2].value).toBe(4);
  });

  test('criterion comment and Went Beyond — create, edit and clear across sign-out', async ({ page }) => {
    const ctx = await setup(page, 'notes', [makeRubric('Notes Rubric', { style: 'single_point' })]);
    const c1 = ctx.rubrics[0].criteria[0].id;
    await level(page, ctx, c1, 3);
    const note = (fn, text) =>
      page.evaluate(({ cid, sid, aid, c1, fn, text }) => window.Grader[fn](cid, sid, aid, c1, text), {
        cid: ctx.courseId,
        sid: ctx.enrollmentId,
        aid: ctx.assessmentId,
        c1,
        fn,
        text,
      });

    await note('setCriterionComment', 'Check your units.');
    await note('setWentBeyond', 'Added a second method.');
    await cycle(page, ctx.courseId);
    let row = (await rubricScores(page, ctx.enrollmentId, ctx.assessmentId))[c1];
    expect(row.comment).toBe('Check your units.');
    expect(row.beyond).toBe('Added a second method.');
    expect(row.value, 'the level stays beside the notes').toBe(3);

    await note('setCriterionComment', 'Units fixed.');
    await cycle(page, ctx.courseId);
    row = (await rubricScores(page, ctx.enrollmentId, ctx.assessmentId))[c1];
    expect(row.comment, 'edited comment persists').toBe('Units fixed.');
    expect(row.beyond, 'the other note is kept').toBe('Added a second method.');

    await note('setCriterionComment', '');
    await note('setWentBeyond', '');
    await cycle(page, ctx.courseId);
    row = (await rubricScores(page, ctx.enrollmentId, ctx.assessmentId))[c1];
    expect(row.comment, 'a cleared comment is stored as null').toBeNull();
    expect(row.beyond).toBeNull();
    expect(row.value).toBe(3);
  });

  test('fill rubric — every criterion takes the level', async ({ page }) => {
    const ctx = await setup(page, 'fill', [makeRubric('Fill Rubric')]);
    const res = await page.evaluate(({ sid, aid }) => window.fillRubric(sid, aid, 3), {
      sid: ctx.enrollmentId,
      aid: ctx.assessmentId,
    });
    expect(res && res.error, 'fill_rubric answer').toBeFalsy();
    await cycle(page, ctx.courseId);
    const rows = await rubricScores(page, ctx.enrollmentId, ctx.assessmentId);
    for (const c of ctx.rubrics[0].criteria) expect(rows[c.id] && rows[c.id].value, c.id).toBe(3);
  });

  test('Advanced Rubric ticks — on and off across sign-out', async ({ page }) => {
    const ctx = await setup(page, 'ticks', [makeRubric('Ticks Rubric', { style: 'advanced' })]);
    const [k1, k2] = ctx.rubrics[0].criteria.map(c => c.checks[0]);
    const tick = (id, on) =>
      page.evaluate(({ cid, sid, aid, id, on }) => window.Grader.setTick(cid, sid, aid, id, on), {
        cid: ctx.courseId,
        sid: ctx.enrollmentId,
        aid: ctx.assessmentId,
        id,
        on,
      });
    const ticked = () =>
      page.evaluate(
        async ({ eid, aid }) => {
          const r = await window._supabase
            .from('rubric_check_score')
            .select('check_id')
            .eq('enrollment_id', eid)
            .eq('assessment_id', aid);
          if (r.error) throw new Error('rubric_check_score read: ' + r.error.message);
          return r.data.map(x => x.check_id).sort();
        },
        { eid: ctx.enrollmentId, aid: ctx.assessmentId },
      );

    await tick(k1, true);
    await tick(k2, true);
    await cycle(page, ctx.courseId);
    expect(await ticked()).toEqual([k1, k2].sort());

    await tick(k1, false);
    await cycle(page, ctx.courseId);
    expect(await ticked(), 'the untick persists').toEqual([k2]);
  });

  test("Edit a Copy — the work's scores move to the copy's criteria", async ({ page }) => {
    const ctx = await setup(page, 'move', [makeRubric('Move From'), makeRubric('Move To')]);
    const [from, to] = ctx.rubrics;
    await level(page, ctx, from.criteria[0].id, 4);
    await level(page, ctx, from.criteria[1].id, 2);
    await cycle(page, ctx.courseId);

    // The edit form saves the work on the copy, then moves its scores (teacher/assign-past.js).
    await page.evaluate(
      ({ cid, aid, from, to }) => {
        const list = window.getAssessments(cid).map(a => (a.id === aid ? { ...a, rubricId: to.id } : a));
        window.saveAssessments(cid, list);
        return window.Grader.moveToRubric(cid, aid, {
          rubricId: to.id,
          criteria: { [from.criteria[0].id]: to.criteria[0].id, [from.criteria[1].id]: to.criteria[1].id },
          checks: {},
        });
      },
      { cid: ctx.courseId, aid: ctx.assessmentId, from, to },
    );
    await cycle(page, ctx.courseId);
    const rows = await rubricScores(page, ctx.enrollmentId, ctx.assessmentId);
    expect(Object.keys(rows).sort()).toEqual(to.criteria.map(c => c.id).sort());
    expect(rows[to.criteria[0].id].value).toBe(4);
    expect(rows[to.criteria[1].id].value).toBe(2);
    const rubricId = await page.evaluate(async aid => {
      const r = await window._supabase.from('assessment').select('rubric_id').eq('id', aid).maybeSingle();
      return r.data && r.data.rubric_id;
    }, ctx.assessmentId);
    expect(rubricId, 'the work is on the copy').toBe(to.id);
  });

  test('Comment Bank — criterion and overall lines persist', async ({ page }) => {
    const ctx = await setup(page, 'bank', [makeRubric('Bank Rubric')]);
    const rub = ctx.rubrics[0];
    const c1 = rub.criteria[0].id;
    const added = await page.evaluate(
      ({ cid, rid, c1 }) => [
        window.RubricComments.addCriterionComment(cid, rid, c1, 3, 'Shows every step.'),
        window.RubricComments.addCriterionComment(cid, rid, c1, 3, 'Shows every step.'),
        window.RubricComments.addOverallComment(cid, rid, 'A careful, complete piece.'),
      ],
      { cid: ctx.courseId, rid: rub.id, c1 },
    );
    expect(added, 'the duplicate is refused on the page').toEqual([true, false, true]);
    await cycle(page, ctx.courseId);
    const saved = await page.evaluate(
      async ({ rid, c1 }) => {
        const sb = window._supabase;
        const c = await sb.from('criterion').select('comments').eq('id', c1).maybeSingle();
        const r = await sb.from('rubric').select('overall_comments').eq('id', rid).maybeSingle();
        if (c.error || r.error) throw new Error('read: ' + (c.error || r.error).message);
        return { criterion: c.data.comments, overall: r.data.overall_comments };
      },
      { rid: rub.id, c1 },
    );
    expect(saved.criterion).toEqual([{ level: 3, text: 'Shows every step.' }]);
    expect(saved.overall).toEqual(['A careful, complete piece.']);
  });

  test('race-immediate-signOut — level, comment and tick must drain', async ({ page }) => {
    const ctx = await setup(page, 'race', [makeRubric('Race Rubric', { style: 'advanced' })]);
    const c1 = ctx.rubrics[0].criteria[0];
    await page.evaluate(
      ({ cid, sid, aid, c }) => {
        window.Grader.setLevel(cid, sid, aid, c.id, 3, 0);
        window.Grader.setCriterionComment(cid, sid, aid, c.id, 'Race note.');
        window.Grader.setTick(cid, sid, aid, c.checks[0], true);
      },
      { cid: ctx.courseId, sid: ctx.enrollmentId, aid: ctx.assessmentId, c: c1 },
    );
    await recycleSession(page);
    const row = (await rubricScores(page, ctx.enrollmentId, ctx.assessmentId))[c1.id];
    expect(row, 'rubric_score reached the database').toBeDefined();
    expect(row.value).toBe(3);
    expect(row.comment).toBe('Race note.');
    const ticks = await page.evaluate(
      async ({ eid, aid }) => {
        const r = await window._supabase
          .from('rubric_check_score')
          .select('check_id')
          .eq('enrollment_id', eid)
          .eq('assessment_id', aid);
        return (r.data || []).map(x => x.check_id);
      },
      { eid: ctx.enrollmentId, aid: ctx.assessmentId },
    );
    expect(ticks).toEqual([c1.checks[0]]);
  });

  test('value round-trip — level, + and −, and comment text exact', async ({ page }) => {
    const ctx = await setup(page, 'roundtrip', [makeRubric('Round Trip Rubric')]);
    const [c1, c2] = ctx.rubrics[0].criteria.map(c => c.id);
    await level(page, ctx, c1, 3, 1);
    await level(page, ctx, c2, 2, -1);
    const text = 'Line one — “units”.\nLine two: 50% & <i>not italic</i>.';
    await page.evaluate(({ cid, sid, aid, c1, text }) => window.Grader.setCriterionComment(cid, sid, aid, c1, text), {
      cid: ctx.courseId,
      sid: ctx.enrollmentId,
      aid: ctx.assessmentId,
      c1,
      text,
    });
    await cycle(page, ctx.courseId);
    const rows = await rubricScores(page, ctx.enrollmentId, ctx.assessmentId);
    expect(rows[c1]).toMatchObject({ value: 3, modifier: 1, comment: text });
    expect(rows[c2]).toMatchObject({ value: 2, modifier: -1 });
  });
});

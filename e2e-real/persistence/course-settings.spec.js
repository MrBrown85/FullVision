import { test, expect } from '@playwright/test';
import { signIn, recycleSession } from '../helpers/auth.js';
import { cleanupTestCourses, createTestCourse, makeCourseName, openClass } from '../helpers/course.js';

/**
 * Class settings beyond the three course-config.spec.js checks (grading
 * style, calc method, late work policy): the rest of what Class Settings and
 * the class list save.
 *
 * Production write path:
 *   updateCourse (class name, grade, colour, description, block, linked
 *     curriculum, archive)                       → update_course, archive_course
 *   saveCourseConfig (Class Settings' Grading tab: timezone, decay weight,
 *     grading scale, category weights, round percent, recent scores, level
 *     order, folders count as one, courses count equally)
 *                                                → update_course
 *   saveReportingTerms (Class Settings' Terms tab) → update_course
 *     (reporting_terms)
 *   saveReportConfig (what a report shows)        → save_report_config
 *
 * The course row is read back directly; report_config is its own table.
 * Each test opens the class first, as the screens do, so the page holds the
 * class the writers change.
 */

const ENV_OK = !!(
  process.env.TEST_USER_EMAIL &&
  process.env.TEST_USER_PASSWORD &&
  process.env.SUPABASE_URL &&
  process.env.SUPABASE_KEY
);

test.describe('Course settings — persistence across sign-out', () => {
  test.skip(!ENV_OK, 'Real-Supabase tests require .env (see e2e-real/README.md)');

  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await cleanupTestCourses(page);
  });

  async function cycle(page, courseId) {
    await recycleSession(page);
    await openClass(page, courseId);
  }

  async function newClass(page, suffix) {
    const courseId = await createTestCourse(page, makeCourseName(`cset-${suffix}`));
    // createTestCourse writes the class straight to the server. A sign-in puts it in the
    // class list (COURSES), where updateCourse looks for it, as it is for a teacher.
    await recycleSession(page);
    await openClass(page, courseId);
    return courseId;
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

  const config = (page, cid, obj) => page.evaluate(({ cid, obj }) => window.saveCourseConfig(cid, obj), { cid, obj });
  const update = (page, cid, obj) => page.evaluate(({ cid, obj }) => window.updateCourse(cid, obj), { cid, obj });

  // ── The class list's own fields ────────────────────────────

  test('Class name, grade, colour, description and block — saved and edited', async ({ page }) => {
    const cid = await newClass(page, 'identity');
    const name = makeCourseName('cset-renamed');
    await update(page, cid, {
      name,
      gradeLevel: '11',
      color: '#3366aa',
      description: 'Probe description',
      block: 'C',
    });
    await cycle(page, cid);
    expect(await courseRow(page, cid, 'name, grade_level, color, description, block')).toEqual({
      name,
      grade_level: '11',
      color: '#3366aa',
      description: 'Probe description',
      block: 'C',
    });

    // An edit changes what it names; the block can be cleared.
    await update(page, cid, { gradeLevel: '9', block: '' });
    await cycle(page, cid);
    expect(await courseRow(page, cid, 'name, grade_level, color, block')).toEqual({
      name,
      grade_level: '9',
      color: '#3366aa',
      block: null,
    });
  });

  test('Linked curriculum — saved, then cleared', async ({ page }) => {
    const cid = await newClass(page, 'curric');
    await update(page, cid, { curriculumTags: ['HIST12', 'SCI8'] });
    await cycle(page, cid);
    expect((await courseRow(page, cid, 'curriculum_tags')).curriculum_tags).toEqual(['HIST12', 'SCI8']);
    await update(page, cid, { curriculumTags: [] });
    await cycle(page, cid);
    expect((await courseRow(page, cid, 'curriculum_tags')).curriculum_tags).toEqual([]);
  });

  test('Archive and restore — persist across sign-out', async ({ page }) => {
    const cid = await newClass(page, 'archive');
    await update(page, cid, { archived: true });
    await cycle(page, cid);
    expect((await courseRow(page, cid, 'is_archived')).is_archived, 'archived').toBe(true);
    await update(page, cid, { archived: false });
    await cycle(page, cid);
    expect((await courseRow(page, cid, 'is_archived')).is_archived, 'restored').toBe(false);
  });

  test('race-immediate-signOut — class details must drain', async ({ page }) => {
    const cid = await newClass(page, 'identity-race');
    await page.evaluate(cid => {
      window.updateCourse(cid, { gradeLevel: '12', color: '#aa3366', block: 'E' });
    }, cid);
    await recycleSession(page);
    expect(await courseRow(page, cid, 'grade_level, color, block')).toEqual({
      grade_level: '12',
      color: '#aa3366',
      block: 'E',
    });
  });

  // ── Grading settings ───────────────────────────────────────

  test('Timezone and decay weight — saved and edited', async ({ page }) => {
    const cid = await newClass(page, 'tz');
    await config(page, cid, { timezone: 'America/Toronto', calcMethod: 'decayingAvg', decayWeight: 0.4 });
    await cycle(page, cid);
    let row = await courseRow(page, cid, 'timezone, calc_method, decay_weight');
    expect(row.timezone).toBe('America/Toronto');
    expect(row.calc_method).toBe('decayingAvg');
    expect(Number(row.decay_weight)).toBeCloseTo(0.4, 5);

    await config(page, cid, { timezone: 'America/Edmonton', decayWeight: 0.8 });
    await cycle(page, cid);
    row = await courseRow(page, cid, 'timezone, calc_method, decay_weight');
    expect(row.timezone).toBe('America/Edmonton');
    expect(row.calc_method, 'untouched').toBe('decayingAvg');
    expect(Number(row.decay_weight)).toBeCloseTo(0.8, 5);
  });

  test('Grading scale and category weights — exact values round-trip', async ({ page }) => {
    const cid = await newClass(page, 'scale');
    const gradingScale = {
      boundaries: [
        { min: 90, proficiency: 4 },
        { min: 76, proficiency: 3 },
        { min: 55, proficiency: 2 },
        { min: 0, proficiency: 1 },
      ],
      percents: { 4: 100, 3: 80, 2: 60, 1: 30 },
      labels: null,
    };
    const categoryWeights = { summative: 70, formative: 30 };
    await config(page, cid, { gradingScale, categoryWeights });
    await cycle(page, cid);
    const row = await courseRow(page, cid, 'grading_scale, category_weights');
    expect(row.grading_scale).toEqual(gradingScale);
    expect(row.category_weights).toEqual(categoryWeights);
    expect(
      await page.evaluate(cid => window.getGradingScale(cid), cid),
      'the app reads the scale back after sign-in',
    ).toEqual(gradingScale);
  });

  test('Round percent, level order and folder switches — each flips and persists', async ({ page }) => {
    const cid = await newClass(page, 'switches');
    const cols = 'round_percent, level_order, folders_count_as_one, courses_count_equally';
    await config(page, cid, {
      roundPercent: true,
      levelOrder: 'asc',
      foldersCountAsOne: false,
      coursesCountEqually: true,
    });
    await cycle(page, cid);
    expect(await courseRow(page, cid, cols)).toEqual({
      round_percent: true,
      level_order: 'asc',
      folders_count_as_one: false,
      courses_count_equally: true,
    });

    await config(page, cid, {
      roundPercent: false,
      levelOrder: 'desc',
      foldersCountAsOne: true,
      coursesCountEqually: false,
    });
    await cycle(page, cid);
    expect(await courseRow(page, cid, cols)).toEqual({
      round_percent: false,
      level_order: 'desc',
      folders_count_as_one: true,
      courses_count_equally: false,
    });
  });

  test('Recent scores — a limit, then All Scores', async ({ page }) => {
    const cid = await newClass(page, 'recent');
    await config(page, cid, { recentScoreLimit: 4 });
    await cycle(page, cid);
    expect((await courseRow(page, cid, 'recent_score_limit')).recent_score_limit).toBe(4);
    await config(page, cid, { recentScoreLimit: null });
    await cycle(page, cid);
    expect((await courseRow(page, cid, 'recent_score_limit')).recent_score_limit, 'All Scores is null').toBeNull();
  });

  test('race-immediate-signOut — grading settings must drain', async ({ page }) => {
    const cid = await newClass(page, 'grading-race');
    await page.evaluate(cid => {
      window.saveCourseConfig(cid, { timezone: 'America/Winnipeg', roundPercent: true, levelOrder: 'asc' });
    }, cid);
    await recycleSession(page);
    expect(await courseRow(page, cid, 'timezone, round_percent, level_order')).toEqual({
      timezone: 'America/Winnipeg',
      round_percent: true,
      level_order: 'asc',
    });
  });

  // ── Reporting terms ────────────────────────────────────────

  const TERMS = [
    { ordinal: 1, label: 'Term 1', starts_on: '2026-09-02', ends_on: '2026-11-20' },
    { ordinal: 2, label: 'Term 2', starts_on: '2026-11-23', ends_on: '2027-02-12' },
    { ordinal: 3, label: 'Term 3', starts_on: '2027-02-16', ends_on: '2027-06-25' },
  ];

  test('Reporting terms — saved, one renamed and moved, then removed', async ({ page }) => {
    const cid = await newClass(page, 'terms');
    const save = terms => page.evaluate(({ cid, terms }) => window.saveReportingTerms(cid, terms), { cid, terms });

    expect(await save(TERMS), 'no refusal').toBeNull();
    await cycle(page, cid);
    expect((await courseRow(page, cid, 'reporting_terms')).reporting_terms).toEqual(TERMS);
    expect(await page.evaluate(cid => window.getReportingTerms(cid), cid), 'the app reads them back').toEqual(TERMS);

    const edited = TERMS.map(t => (t.ordinal === 2 ? { ...t, label: 'Semester Two', ends_on: '2027-02-10' } : t));
    expect(await save(edited)).toBeNull();
    await cycle(page, cid);
    expect((await courseRow(page, cid, 'reporting_terms')).reporting_terms).toEqual(edited);

    expect(await save([])).toBeNull();
    await cycle(page, cid);
    expect((await courseRow(page, cid, 'reporting_terms')).reporting_terms, 'removed').toEqual([]);
  });

  test('race-immediate-signOut — reporting terms must drain', async ({ page }) => {
    const cid = await newClass(page, 'terms-race');
    await page.evaluate(
      ({ cid, terms }) => {
        window.saveReportingTerms(cid, terms);
      },
      { cid, terms: TERMS },
    );
    await recycleSession(page);
    expect((await courseRow(page, cid, 'reporting_terms')).reporting_terms).toEqual(TERMS);
  });

  // ── Report options ─────────────────────────────────────────

  async function reportRow(page, cid) {
    return page.evaluate(async cid => {
      const r = await window._supabase
        .from('report_config')
        .select('preset, blocks_config')
        .eq('course_id', cid)
        .maybeSingle();
      if (r.error) throw new Error('report_config read: ' + r.error.message);
      return r.data;
    }, cid);
  }

  test('Report options — saved with a preset, edited, and read back by the app', async ({ page }) => {
    const cid = await newClass(page, 'report');
    const save = config => page.evaluate(({ cid, config }) => window.saveReportConfig(cid, config), { cid, config });

    await save({ _preset: 'detailed', showComments: true, order: ['overall', 'comment'] });
    await cycle(page, cid);
    let row = await reportRow(page, cid);
    expect(row.preset).toBe('detailed');
    expect(row.blocks_config).toEqual({ showComments: true, order: ['overall', 'comment'] });

    await save({ _preset: 'custom', showComments: false, order: ['comment'] });
    await cycle(page, cid);
    row = await reportRow(page, cid);
    expect(row.preset).toBe('custom');
    expect(row.blocks_config).toEqual({ showComments: false, order: ['comment'] });
  });

  test('race-immediate-signOut — report options must drain', async ({ page }) => {
    const cid = await newClass(page, 'report-race');
    await page.evaluate(cid => {
      window.saveReportConfig(cid, { _preset: 'brief', showComments: false });
    }, cid);
    await recycleSession(page);
    const row = await reportRow(page, cid);
    expect(row, 'report_config row exists').not.toBeNull();
    expect(row.preset).toBe('brief');
    expect(row.blocks_config).toEqual({ showComments: false });
  });
});

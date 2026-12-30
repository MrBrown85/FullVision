/**
 * category: the tests that were tests/category-*.test.js, one describe
 * block per former file, named after it. Each block keeps its own setup
 * and hooks. Merged 2026-11-11 to cut the file count (CI time).
 */
import './setup.js';
import { beforeEach, describe, expect, it } from 'vitest';

describe('category-average-of-percentages', () => {
  /**
   * A category set to Average of Percentages (category.calc_mode 'percent',
   * docs/DECISIONS.md "Category calculation"): each assessment becomes its
   * own percent, and the percents are averaged, each counted its Factor
   * times. Total Points (the default) pools points earned and possible, so a
   * 5-criterion rubric (20 points) outweighs a 2-criterion one (8 points).
   */

  const CID = 'course-avg-pct';
  const SID = 'stu-1';

  const crit = (id, tagId) => ({ id, name: id, tagIds: [tagId], levels: { 4: '', 3: '', 2: '', 1: '' }, weight: 1 });
  const RUBRICS = [
    { id: 'r-small', name: 'Two criteria', criteria: [crit('s1', 't1'), crit('s2', 't2')] },
    {
      id: 'r-big',
      name: 'Five criteria',
      criteria: [crit('b1', 't1'), crit('b2', 't2'), crit('b3', 't3'), crit('b4', 't4'), crit('b5', 't5')],
    },
  ];
  const small = { id: 'a-small', title: 'Assignment', rubricId: 'r-small', categoryId: 'k1', tagIds: ['t1', 't2'] };
  const big = {
    id: 'a-big',
    title: 'Current Events',
    rubricId: 'r-big',
    categoryId: 'k1',
    tagIds: ['t1', 't2', 't3', 't4', 't5'],
  };
  const quiz = { id: 'a-quiz', title: 'Quiz', scoreMode: 'points', maxPoints: 10, categoryId: 'k1', tagIds: [] };
  const test = { id: 'a-test', title: 'Unit Test', scoreMode: 'points', maxPoints: 36, categoryId: 'k1', tagIds: [] };
  const s = (aid, tagId, value) => ({ assessmentId: aid, tagId, score: value, mod: 0, date: '2026-10-10' });
  // Small rubric: 3 and 3 (6 of 8, 75%). Big rubric: five 2s (10 of 20, 50%).
  const RUBRIC_SCORES = [
    s('a-small', 't1', 3),
    s('a-small', 't2', 3),
    ...['t1', 't2', 't3', 't4', 't5'].map(t => s('a-big', t, 2)),
  ];

  function seed({ mode, assessments, scores, statuses, categories }) {
    _cache.rubrics[CID] = RUBRICS;
    _cache.assessments[CID] = assessments;
    _cache.scores[CID] = { [SID]: scores };
    _cache.statuses[CID] = statuses || {};
    _cache.categories[CID] = categories || [
      { id: 'k1', name: 'Assignments', weight: 100, displayOrder: 0, calcMode: mode },
    ];
    _cache.courseConfigs[CID] = { gradingSystem: 'letter', roundPercent: false };
    COURSES[CID] = { id: CID, name: 'History 12', gradingSystem: 'letter' };
    clearProfCache();
  }
  const R = () => getCourseLetterData(CID, SID).R;

  describe('Average of Percentages', () => {
    beforeEach(() => localStorage.clear());

    it('pools points under Total Points, so the bigger rubric weighs more', () => {
      seed({ mode: 'points', assessments: [small, big], scores: RUBRIC_SCORES });
      // (6 + 10) / (8 + 20)
      expect(R()).toBe(57.1);
    });

    it('counts each assessment once under Average of Percentages', () => {
      seed({ mode: 'percent', assessments: [small, big], scores: RUBRIC_SCORES });
      // (75 + 50) / 2
      expect(R()).toBe(62.5);
    });

    it('treats an unset or unknown mode as Total Points', () => {
      seed({ mode: undefined, assessments: [small, big], scores: RUBRIC_SCORES });
      expect(R()).toBe(57.1);
      seed({ mode: 'median', assessments: [small, big], scores: RUBRIC_SCORES });
      expect(R()).toBe(57.1);
    });

    it('counts an assessment its Factor times', () => {
      seed({ mode: 'percent', assessments: [small, { ...big, weight: 2 }], scores: RUBRIC_SCORES });
      // (75 + 2 × 50) / 3
      expect(R()).toBe(58.3);
    });

    it('flattens points work too', () => {
      const scores = [s('a-quiz', 'a-quiz', 9), s('a-test', 'a-test', 18)];
      seed({ mode: 'points', assessments: [quiz, test], scores });
      // (9 + 18) / (10 + 36)
      expect(R()).toBe(58.7);
      seed({ mode: 'percent', assessments: [quiz, test], scores });
      // (90 + 50) / 2
      expect(R()).toBe(70);
    });

    it('counts Missing as 0% and leaves Excused out', () => {
      seed({
        mode: 'percent',
        assessments: [small, big, quiz],
        scores: RUBRIC_SCORES,
        statuses: { [SID + ':a-quiz']: 'NS' },
      });
      // (75 + 50 + 0) / 3
      expect(R()).toBe(41.7);
      seed({
        mode: 'percent',
        assessments: [small, big, quiz],
        scores: RUBRIC_SCORES,
        statuses: { [SID + ':a-quiz']: 'EXC' },
      });
      expect(R()).toBe(62.5);
    });

    it('weights categories with different modes as before', () => {
      seed({
        assessments: [small, big, { ...quiz, categoryId: 'k2' }],
        scores: [...RUBRIC_SCORES, s('a-quiz', 'a-quiz', 8)],
        categories: [
          { id: 'k1', name: 'Assignments', weight: 60, displayOrder: 0, calcMode: 'percent' },
          { id: 'k2', name: 'Quizzes', weight: 40, displayOrder: 1, calcMode: 'points' },
        ],
      });
      // 0.6 × 62.5 + 0.4 × 80
      expect(R()).toBe(69.5);
      expect(categoryCourseShares(CID, SID)).toEqual({
        k1: { points: 37.5, text: '37.5' },
        k2: { points: 32, text: '32.0' },
      });
    });

    it("grades a category group by the category's mode and other groups by points", () => {
      seed({ mode: 'percent', assessments: [small, big], scores: RUBRIC_SCORES });
      expect(assessmentGroupGrade(CID, SID, [small, big], 'percent').pct).toBeCloseTo(62.5, 5);
      expect(assessmentGroupGrade(CID, SID, [small, big]).pct).toBeCloseTo(57.142857, 5);
    });
  });
});

describe('category-calc-mode', () => {
  /**
   * A category's Calculation (category.calc_mode, migrations/
   * 20261029_category_calc_mode.sql): 'points' pools points earned and
   * possible, 'percent' averages each assessment's percent. This is the data
   * half; the course % reads it in the next change. Unset is 'points'.
   */

  const CID = 'course-calc-mode';

  describe('category calc mode in the cache', () => {
    it('reads calc_mode from the class bundle, points when the server sends none', () => {
      _v2GradebookToCache(CID, {
        course: { id: CID },
        students: [],
        assessments: [],
        categories: [
          { id: 'k1', name: 'Tests', weight: 60, display_order: 0, calc_mode: 'percent' },
          { id: 'k2', name: 'Labs', weight: 40, display_order: 1 },
        ],
        modules: [],
        cells: {},
      });
      expect(getCategories(CID).map(c => [c.name, c.calcMode])).toEqual([
        ['Tests', 'percent'],
        ['Labs', 'points'],
      ]);
    });

    it('names anything but percent as points', () => {
      expect(categoryCalcMode({ calcMode: 'percent' })).toBe('percent');
      expect(categoryCalcMode({ calc_mode: 'percent' })).toBe('percent');
      expect(categoryCalcMode({ calcMode: 'median' })).toBe('points');
      expect(categoryCalcMode({})).toBe('points');
      expect(categoryCalcMode(null)).toBe('points');
    });
  });
});

describe('category-required', () => {
  /**
   * A category on every assessment (docs/DECISIONS.md, 2026-11-01). In a
   * class with categories, scored work can't be saved without one, as in
   * Teams; work saved before the rule is marked "Needs a Category". A class
   * with no categories, and DIBELS work, need none.
   */

  const CATS = 'cls-cats';
  const NONE = 'cls-none';

  function seed() {
    _cache.categories[CATS] = [
      { id: 'k-tests', name: 'Tests', weight: 60, displayOrder: 0 },
      { id: 'k-hw', name: 'Homework', weight: 40, displayOrder: 1 },
    ];
    _cache.categories[NONE] = [];
  }

  describe('categoryRequired and assessmentNeedsCategory', () => {
    beforeEach(() => {
      localStorage.clear();
      seed();
    });

    it('requires a category on scored work in a class that has categories', () => {
      expect(categoryRequired(CATS, { scoreMode: 'proficiency' })).toBe(true);
      expect(categoryRequired(CATS, { scoreMode: 'points', maxPoints: 10 })).toBe(true);
      expect(categoryRequired(CATS, { scoreMode: 'complete' })).toBe(true);
      expect(categoryRequired(CATS, { rubricId: 'r1' })).toBe(true);
      // A new assessment in the form, before any scoring is chosen.
      expect(categoryRequired(CATS, undefined)).toBe(true);
    });

    it('requires none in a class with no categories, or on DIBELS work', () => {
      expect(categoryRequired(NONE, { scoreMode: 'points' })).toBe(false);
      expect(categoryRequired(CATS, { scoreMode: 'dibels' })).toBe(false);
    });

    it('marks work with no category, or one that is gone', () => {
      expect(assessmentNeedsCategory(CATS, { id: 'a1' })).toBe(true);
      expect(assessmentNeedsCategory(CATS, { id: 'a2', categoryId: 'k-deleted' })).toBe(true);
      expect(assessmentNeedsCategory(CATS, { id: 'a3', category_id: 'k-gone' })).toBe(true);
    });

    it("doesn't mark work that has a category, any work in a class with none, or DIBELS work", () => {
      expect(assessmentNeedsCategory(CATS, { id: 'a1', categoryId: 'k-tests' })).toBe(false);
      expect(assessmentNeedsCategory(CATS, { id: 'a2', category_id: 'k-hw' })).toBe(false);
      expect(assessmentNeedsCategory(NONE, { id: 'a3' })).toBe(false);
      expect(assessmentNeedsCategory(CATS, { id: 'a4', scoreMode: 'dibels' })).toBe(false);
      expect(assessmentNeedsCategory(CATS, null)).toBe(false);
    });

    it("doesn't change what the work counts for", () => {
      COURSES[CATS] = { id: CATS, name: 'Math 10', gradingSystem: 'letter' };
      expect(assessmentCourseWorth(CATS, { id: 'a1' })).toEqual({ kind: 'uncategorized' });
    });
  });
});

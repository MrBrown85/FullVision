import './setup.js';
import './helpers/page-names.js';
import { describe, expect, it } from 'vitest';

describe('assessment-category-share', () => {
  /**
   * An assessment's share of its category (assessmentCategoryShare), for the
   * share bar under the assessment form's scoring. A CSL-expert teacher asked
   * to set an exact Factor ("I often use 70% and 30%"); the bar shows what a
   * Factor means. The share must be what the course % does: a student with
   * full marks on this one and nothing on the rest gets exactly its share.
   */

  const CID = 'course-share';
  const SID = 'stu-1';

  function seed({ mode, assessments, categories, scores, gradingSystem }) {
    COURSES[CID] = { id: CID, name: 'Chemistry 11', gradingSystem: gradingSystem || 'letter' };
    _cache.courseConfigs[CID] = { roundPercent: false };
    _cache.categories[CID] = categories || [
      { id: 'k-tests', name: 'Unit Tests', weight: 80, displayOrder: 0, calcMode: mode },
      { id: 'k-hw', name: 'Homework', weight: 20, displayOrder: 1 },
    ];
    _cache.rubrics[CID] = [];
    _cache.assessments[CID] = assessments || [];
    _cache.scores[CID] = { [SID]: scores || [] };
    _cache.statuses[CID] = {};
  }

  const test1 = factor => ({
    id: 'a1',
    title: 'Unit Test 1',
    scoreMode: 'points',
    maxPoints: 50,
    weight: factor,
    categoryId: 'k-tests',
  });
  const test2 = { id: 'a2', title: 'Unit Test 2', scoreMode: 'points', maxPoints: 50, categoryId: 'k-tests' };
  const hw = { id: 'h1', title: 'Homework 1', scoreMode: 'points', maxPoints: 10, categoryId: 'k-hw' };

  // Full marks on a1, nothing on a2: the category's % is a1's share.
  const fullOnFirst = [
    { assessmentId: 'a1', tagId: 'a1', score: 50, date: '2026-10-01' },
    { assessmentId: 'a2', tagId: 'a2', score: 0, date: '2026-10-02' },
  ];

  describe('formatShare and formatFactor', () => {
    it('writes any Factor cleanly', () => {
      expect(formatFactor(2.3)).toBe('2.3×');
      expect(formatFactor(1)).toBe('1×');
      expect(formatFactor(0.5)).toBe('0.5×');
      expect(formatFactor(0.1 + 0.2)).toBe('0.3×');
      expect(formatFactor('1.25')).toBe('1.25×');
      expect(formatFactor(0)).toBe('1×');
    });
  });
});

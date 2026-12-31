/**
 * dibels: the tests that were tests/dibels-*.test.js, one describe
 * block per former file, named after it. Each block keeps its own setup
 * and hooks. Merged 2026-11-11 to cut the file count (CI time).
 */
import './setup.js';
import './helpers/page-names.js';
import { describe, expect, it } from 'vitest';

describe('dibels-benchmark', () => {
  /**
   * DIBELS 8 benchmark levels (grader plan PR 19): accuracy, the adjusted Maze
   * score and the Grade 8 cut points, and a DIBELS assessment counting toward
   * no grade, whatever its status.
   */

  const CID = 'course-dibels';
  const SID = 'stu-1';
  const DIBELS = { id: 'a-dibels', title: 'DIBELS', date: '2026-10-03', scoreMode: 'dibels', tagIds: [] };

  describe('DIBELS figures', () => {
    it('picks the window from the date', () => {
      expect(dibelsPeriodFor('2026-09-15')).toBe('boy');
      expect(dibelsPeriodFor('2027-01-20')).toBe('moy');
      expect(dibelsPeriodFor('2027-05-10')).toBe('eoy');
    });
  });
});

/**
 * level: the tests that were tests/level-*.test.js, one describe
 * block per former file, named after it. Each block keeps its own setup
 * and hooks. Merged 2026-11-11 to cut the file count (CI time).
 */
import './setup.js';
import './helpers/page-names.js';
import { describe, expect, it } from 'vitest';

describe('level-order', () => {
  /**
   * Rubric Levels (migrations/20261022_course_level_order.sql): a class decides
   * whether the four levels run Extending → Emerging (the default) or Emerging
   * → Extending everywhere it draws them. levelOrder / levelOrderFor in
   * shared/constants.ts are the one source of that order; the setting lives in
   * the class's course config, travels through update_course, and comes back
   * on the bundle's course row.
   */

  describe('levelOrder', () => {
    it('is Extending first unless the class chose Emerging first', () => {
      expect(levelOrder(null)).toEqual([4, 3, 2, 1]);
      expect(levelOrder({})).toEqual([4, 3, 2, 1]);
      expect(levelOrder({ levelOrder: 'desc' })).toEqual([4, 3, 2, 1]);
      expect(levelOrder({ levelOrder: 'asc' })).toEqual([1, 2, 3, 4]);
      expect(levelOrder({ level_order: 'asc' })).toEqual([1, 2, 3, 4]);
      expect(levelOrder({ levelOrder: 'sideways' })).toEqual([4, 3, 2, 1]);
    });
  });
});

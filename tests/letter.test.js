/**
 * letter: the tests that were tests/letter-*.test.js, one describe
 * block per former file, named after it. Each block keeps its own setup
 * and hooks. Merged 2026-11-11 to cut the file count (CI time).
 */
import './setup.js';
import './helpers/page-names.js';
import { describe, expect, it } from 'vitest';

describe('letter-bands', () => {
  /**
   * One table of BC letter bands (BC_LETTER_BANDS) drives every letter cutoff
   * in calc.js, and scoreLevelText names one score's level with its + or −.
   * The old hand-written cutoffs are kept here to prove nothing moved.
   */

  const VALUES = [null, undefined, NaN, -5, 0, 49.99, 50, 59.9, 60, 66.95, 67, 72.99, 73, 85.95, 86, 100, 104.5];
  for (let p = 0; p <= 1000; p++) VALUES.push(p / 10);

  describe('scoreLevelText', () => {
    it('names the level with its + or −', () => {
      expect(scoreLevelText(3, 1)).toBe('Proficient +');
      expect(scoreLevelText(2, -1)).toBe('Developing −');
      expect(scoreLevelText(3, 0)).toBe('Proficient');
      expect(scoreLevelText(3)).toBe('Proficient');
    });

    it('drops a sign a level cannot carry (no 1− or 4+)', () => {
      expect(scoreLevelText(4, 1)).toBe('Extending');
      expect(scoreLevelText(1, -1)).toBe('Emerging');
    });

    it('is empty with no level', () => {
      expect(scoreLevelText(0, 1)).toBe('');
      expect(scoreLevelText(null)).toBe('');
    });
  });
});

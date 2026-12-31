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

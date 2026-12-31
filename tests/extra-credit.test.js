/**
 * Extra credit (DECISIONS, "Grade calculation (2026-10-16)", D4). Points work can be
 * scored above its maximum, up to twice it, as Schoology allows; the course
 * % can then pass 100. The input marks a score above the maximum "bonus".
 * Complete/Incomplete work stays 0 or 1.
 */
import './setup.js';
import './helpers/page-names.js';
import { beforeEach, describe, expect, it } from 'vitest';

describe('extra credit on points work', () => {
  beforeEach(() => localStorage.clear());

  it('accepts a typed score up to twice the maximum', () => {
    expect(parsePointsInput('12', 10)).toBe(12);
    expect(parsePointsInput('20', 10)).toBe(20);
    // Above the limit is a slip, never saved as the limit (2026-12-18-a-score-over-the-limit-is-not-saved.md).
    expect(parsePointsInput('25', 10)).toBeNull();
    expect(parsePointsInput('25', 10, 7)).toBe(7);
  });
});

describe('pointsPctHtml', () => {
  it('shows the % beside a points input', () => {
    expect(pointsPctHtml(8, 10, 0)).toBe('80%');
    expect(pointsPctHtml(171.9, 200, 1)).toBe('86.0%');
    expect(pointsPctHtml(0, 10, 0)).toBe('0%');
  });

  it('marks a score above the maximum as bonus', () => {
    expect(pointsPctHtml(12, 10, 0)).toBe('120%<span class="gb-pts-bonus">bonus</span>');
    expect(pointsPctHtml(10, 10, 0)).toBe('100%');
  });

  it('is empty with no score', () => {
    expect(pointsPctHtml(null, 10, 0)).toBe('');
    expect(pointsPctHtml(5, 0, 0)).toBe('');
  });
});

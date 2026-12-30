/**
 * Grade figures Class Settings shows: each calculation method's result on the same example scores, and a course % as the
 * class rounds it.
 */
import './setup.js';
import { afterEach, describe, expect, it } from 'vitest';

const CID = 'e0000000-0000-4000-8000-00000000g7ab';
const EXAMPLE = [1, 2, 2, 3, 4];

afterEach(() => {
  delete _cache.courseConfigs[CID];
});

describe('calculation method examples', () => {
  it('gives each method its result on 1, 2, 2, 3, 4', () => {
    expect(calcMethodExample(EXAMPLE, 'mostRecent', 0.65)).toBe(4);
    expect(calcMethodExample(EXAMPLE, 'highest', 0.65)).toBe(4);
    expect(calcMethodExample(EXAMPLE, 'average', 0.65)).toBeCloseTo(2.4);
    expect(calcMethodExample(EXAMPLE, 'median', 0.65)).toBe(2);
    expect(calcMethodExample(EXAMPLE, 'mode', 0.65)).toBe(2);
    expect(calcMethodExample(EXAMPLE, 'decayingAvg', 0.65)).toBeCloseTo(3.51, 2);
  });
});

describe('course % as the class shows it', () => {
  it('rounds to a whole number or one decimal', () => {
    _cache.courseConfigs[CID] = { roundPercent: true };
    expect(formatCoursePercent(CID, 85.94)).toBe('86%');
    _cache.courseConfigs[CID] = { roundPercent: false };
    expect(formatCoursePercent(CID, 85.94)).toBe('85.9%');
    expect(formatCoursePercent(CID, null)).toBe('—');
  });
});

/**
 * ui: the tests that were tests/ui-*.test.js, one describe
 * block per former file, named after it. Each block keeps its own setup
 * and hooks. Merged 2026-11-11 to cut the file count (CI time).
 */
import './setup.js';
import './helpers/page-names.js';
import { describe, expect, it } from 'vitest';

describe('date-only birth dates in Pacific time', () => {
  // new Date('YYYY-MM-DD') parses as UTC midnight, which is the previous
  // evening in Vancouver. Node honours a runtime TZ change. (The Dashboard's
  // Upcoming Birthdays, which also read these dates, was removed Nov 26 2026.)
  const origTZ = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = 'America/Vancouver';
  });
  afterAll(() => {
    if (origTZ === undefined) delete process.env.TZ;
    else process.env.TZ = origTZ;
  });

  it('formatDate shows the stored day, not the day before', () => {
    const opts = { month: 'short', day: 'numeric', year: 'numeric' };
    expect(formatDate('2012-11-04')).toBe(new Date(2012, 10, 4).toLocaleDateString('en-CA', opts));
    expect(formatDate('2012-11-04')).toMatch(/Nov\.? 4, 2012/);
  });

  it('parseLocalDate keeps the calendar day for date-only strings', () => {
    const d = parseLocalDate('2012-11-04');
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2012, 10, 4]);
  });
});

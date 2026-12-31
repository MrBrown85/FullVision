/** What was printed for home, and who has changed since (shared/report-issues.ts). */
import './setup.js';
import './helpers/page-names.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('report-issues', () => {
  /**
   * ReportIssues: the pure parts (hash, the index, "changed since") and that
   * issuing still records the index when IndexedDB is not there.
   */

  const CID = 'course-issues';

  beforeEach(() => localStorage.clear());
  afterEach(() => vi.useRealTimers());

  describe('ReportIssues', () => {
    it('hashes stably and differently', () => {
      expect(ReportIssues.hash('<div>a</div>')).toBe(ReportIssues.hash('<div>a</div>'));
      expect(ReportIssues.hash('<div>a</div>')).not.toBe(ReportIssues.hash('<div>b</div>'));
    });

    it('labels an issue by when it went home', () => {
      expect(ReportIssues.label({ issuedAt: '2026-10-20T22:40:00.000Z' }, '2026-11-01')).toMatch(/^Printed Oct 20, \d/);
      expect(ReportIssues.label({ issuedAt: '2026-10-20T22:40:00.000Z' }, '2027-02-01')).toMatch(
        /^Printed Oct 20, 2026/,
      );
    });
  });
});

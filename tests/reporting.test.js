/**
 * reporting: the tests that were tests/reporting-*.test.js, one describe
 * block per former file, named after it. Each block keeps its own setup
 * and hooks. Merged 2026-11-11 to cut the file count (CI time).
 */
import './setup.js';
import './helpers/page-names.js';
import { describe, expect, it } from 'vitest';

describe('reporting-term-presets', () => {
  /**
   * Surrey and Campbell River secondary schools' reporting periods as presets
   * (shared/reporting-term-presets.ts; docs/DECISIONS.md "Reporting periods").
   * No school is the default: a new class starts with no terms, and the Class
   * Settings editor fills rows from any listed school.
   */

  const tick = (ms = 20) => new Promise(r => setTimeout(r, ms));
  const IN_YEAR = '2026-10-17';

  describe('report names for the Term Questionnaire picker', () => {
    it("names each report in the school's words when a class uses that school's terms", () => {
      const rows = reportingTermPreset('grandviewheights', IN_YEAR);
      expect(reportingTermReportNames(rows)).toEqual([
        'Nov Report Card',
        'Feb Report Card',
        'Apr Report Card',
        'Jun Report Card',
      ]);
    });

    it('leaves a term with no published report blank', () => {
      const rows = reportingTermPreset('earlmarriott', IN_YEAR);
      expect(reportingTermReportNames(rows)).toEqual([
        'Nov Learning Update',
        '',
        'Apr Learning Update',
        'Jun Learning Update',
      ]);
    });

    it('every report name starts with its month and the month is when the term ends or just after', () => {
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      REPORTING_TERM_PRESETS.schools.forEach(school => {
        school.terms.forEach(t => {
          if (!t.report) return;
          const m = months.indexOf(t.report.slice(0, 3));
          const end = Number(t.ends_on.slice(5, 7)) - 1;
          expect([end, (end + 1) % 12], school.id + ' ' + t.report).toContain(m);
        });
      });
    });

    it('returns null for terms that match no school', () => {
      const rows = reportingTermPreset('grandviewheights', IN_YEAR);
      rows[0] = Object.assign({}, rows[0], { ends_on: '2026-10-30' });
      expect(reportingTermReportNames(rows)).toBeNull();
      expect(reportingTermReportNames([])).toBeNull();
    });
  });

  describe('the preset data', () => {
    it('covers 2026-2027, by district, with no school as the default', () => {
      expect(REPORTING_TERM_PRESETS.schoolYear).toBe('2026-2027');
      expect(REPORTING_TERM_PRESETS.defaultSchool).toBeUndefined();
      const schools = reportingTermSchools();
      expect(schools.length).toBeGreaterThanOrEqual(5);
      // Grouped by district in the presets' order; by name inside each.
      expect([...new Set(schools.map(s => s.district))]).toEqual(['surrey', 'campbellriver']);
      REPORTING_TERM_PRESETS.districts.forEach(d => {
        const names = schools.filter(s => s.district === d.id).map(s => s.name);
        expect(names, d.id).toEqual(names.slice().sort());
      });
    });

    it('every school has two or four valid, non-overlapping terms inside its district’s school year', () => {
      REPORTING_TERM_PRESETS.schools.forEach(school => {
        const district = reportingTermDistrict(school.district);
        expect(district, school.id).not.toBeNull();
        const rows = reportingTermPreset(school.id, IN_YEAR);
        expect([2, 4], school.id).toContain(rows.length);
        expect(reportingTermsError(rows), school.id).toBeNull();
        expect(rows.map(r => r.ordinal)).toEqual(rows.map((r, i) => i + 1));
        expect(rows[0].starts_on).toBe(district.firstDay);
        expect(rows[rows.length - 1].ends_on >= district.lastDay).toBe(true);
        for (let i = 1; i < rows.length; i++) {
          // Consecutive: each term starts the day after the previous one ends.
          const prev = new Date(rows[i - 1].ends_on + 'T12:00:00Z');
          prev.setUTCDate(prev.getUTCDate() + 1);
          expect(rows[i].starts_on, school.id + ' term ' + (i + 1)).toBe(prev.toISOString().slice(0, 10));
        }
      });
    });

    it('Grandview Heights ends Term 1 on Nov 27 and starts Semester 2 on Jan 27', () => {
      const rows = reportingTermPreset('grandviewheights', IN_YEAR);
      expect(rows.map(r => [r.starts_on, r.ends_on])).toEqual([
        ['2026-09-08', '2026-11-27'],
        ['2026-11-28', '2027-01-26'],
        ['2027-01-27', '2027-04-23'],
        ['2027-04-24', '2027-06-24'],
      ]);
    });

    it('Timberline runs four terms from its published term starts', () => {
      const rows = reportingTermPreset('timberline', IN_YEAR);
      expect(rows.map(r => [r.starts_on, r.ends_on])).toEqual([
        ['2026-09-09', '2026-11-13'],
        ['2026-11-14', '2027-01-29'],
        ['2027-01-30', '2027-04-16'],
        ['2027-04-17', '2027-06-29'],
      ]);
      expect(semesterTwoStart(rows)).toBe('2027-01-30');
    });

    it('Carihi has one term per semester, and Term 2 starts Semester 2', () => {
      const rows = reportingTermPreset('carihi', IN_YEAR);
      expect(rows.map(r => [r.label, r.starts_on, r.ends_on])).toEqual([
        ['Term 1', '2026-09-09', '2027-01-29'],
        ['Term 2', '2027-01-30', '2027-06-29'],
      ]);
      const sem2 = semesterTwoStart(rows);
      expect(sem2).toBe('2027-01-30');
      expect(termsInSpan(rows, 's1', sem2).map(t => t.ordinal)).toEqual([1]);
      expect(termsInSpan(rows, 's2', sem2).map(t => t.ordinal)).toEqual([2]);
      // A Semester 2 class carrying only Term 2 still reads as Carihi's.
      expect(semesterTwoStart(rows.slice(1))).toBe('2027-01-30');
      expect(reportingTermReportNames(rows)).toEqual(['', '']);
    });

    it('says how each district’s terms end', () => {
      const surrey = reportingTermsSchoolMatch(reportingTermPreset('salish', IN_YEAR));
      expect(surrey.district.termRule).toBe('Each term ends the day its report is published.');
      const cr = reportingTermsSchoolMatch(reportingTermPreset('timberline', IN_YEAR));
      expect(cr.district.name).toBe('Campbell River');
      expect(cr.district.termRule).not.toContain('report');
    });

    it('knows the school year a date falls in and refuses other years', () => {
      expect(reportingSchoolYear('2026-08-01')).toBe('2026-2027');
      expect(reportingSchoolYear('2027-06-30')).toBe('2026-2027');
      expect(reportingSchoolYear('2027-08-01')).toBe('2027-2028');
      expect(reportingSchoolYear('')).toBeNull();
      expect(reportingTermPreset('grandviewheights', '2027-09-01')).toBeNull();
      expect(reportingTermPreset('no-such-school', IN_YEAR)).toBeNull();
      expect(reportingTermPreset(null, IN_YEAR)).toBeNull();
    });
  });
});

describe('reporting-terms-config', () => {
  /**
   * Reporting terms live on the course row (migrations/20261017_course_reporting_terms.sql)
   * and travel in the course config like the grading scale: saveReportingTerms
   * sends them through update_course, get_class_bundle brings them back, and
   * the rules the server's check constraint enforces are checked here first.
   */

  const CID = 'e0000000-0000-4000-8000-00000000007e';

  const QUARTERS = [
    { ordinal: 1, label: 'Term 1', starts_on: '2026-09-01', ends_on: '2026-11-15' },
    { ordinal: 2, label: 'Term 2', starts_on: '2026-11-16', ends_on: '2027-01-31' },
  ];

  function fakeServer() {
    var server = { patches: [] };
    server.client = function () {
      return {
        rpc(name, payload) {
          if (name === 'update_course') {
            server.patches.push(payload.p_patch);
            return Promise.resolve({ data: null, error: null });
          }
          return Promise.resolve({ data: null, error: null });
        },
      };
    };
    return server;
  }

  describe('reportingTermsError', () => {
    it('accepts an empty list and a valid list', () => {
      expect(reportingTermsError([])).toBeNull();
      expect(reportingTermsError(QUARTERS)).toBeNull();
    });
    it('names the problem in plain words', () => {
      expect(reportingTermsError(QUARTERS.concat([{}, {}, {}, {}, {}]))).toMatch(/up to 6/);
      expect(reportingTermsError([{ ordinal: 0, label: 'x', starts_on: '2026-09-01', ends_on: '2026-09-02' }])).toMatch(
        /1 to 6/,
      );
      expect(reportingTermsError([QUARTERS[0], Object.assign({}, QUARTERS[1], { ordinal: 1 })])).toMatch(/same number/);
      expect(reportingTermsError([{ ordinal: 1, label: ' ', starts_on: '2026-09-01', ends_on: '2026-09-02' }])).toMatch(
        /needs a name/,
      );
      expect(reportingTermsError([{ ordinal: 1, label: 'T', starts_on: '2026-09-01', ends_on: '' }])).toMatch(
        /end date/,
      );
      expect(reportingTermsError([{ ordinal: 1, label: 'T', starts_on: '2026-09-09', ends_on: '2026-09-01' }])).toMatch(
        /ends before it starts/,
      );
      expect(
        reportingTermsError([
          QUARTERS[0],
          { ordinal: 2, label: 'Term 2', starts_on: '2026-11-15', ends_on: '2027-01-31' },
        ]),
      ).toMatch(/overlap/);
    });
  });
});

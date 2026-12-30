/** On a report card: the name as it prints (printedStudentName), and the overall level from its parts (rollUpSectionLevels). */
import './setup.js';
import { afterEach, describe, expect, it } from 'vitest';

describe('report-blocks-calc', () => {
  const CID = 'report-calc';
  const SID = 'stu-1';
  const STUDENT = { id: SID, firstName: 'Noor', lastName: 'Khan' };

  function seed({ assessments, scores, statuses = {}, overrides = {}, sections, groups, categories = [] }) {
    COURSES[CID] = { id: CID, name: 'Socials 10', gradingSystem: 'proficiency' };
    _cache.students[CID] = [STUDENT];
    _cache.learningMaps[CID] = {
      subjects: [],
      sections: sections || [{ id: 'sec-1', name: 'Inquiry', tags: [{ id: 't1', label: 'Inquiry' }] }],
      competencyGroups: groups || [],
      _customized: true,
      _version: 1,
    };
    _cache.categories[CID] = categories;
    _cache.assessments[CID] = assessments;
    _cache.scores[CID] = { [SID]: scores };
    _cache.statuses[CID] = statuses;
    _cache.rubrics[CID] = [];
    _cache.overrides[CID] = overrides;
    _cache.courseConfigs[CID] = { calcMethod: 'average' };
    clearProfCache();
  }
  const sc = (assessmentId, score, extra) => ({ assessmentId, tagId: 't1', score, date: '2026-10-10', ...extra });

  describe('rollUpSectionLevels', () => {
    afterEach(() => delete COURSES[CID]);

    it('rolls up through groups exactly as the overall level does', () => {
      seed({
        sections: [
          { id: 's1', name: 'S1', groupId: 'g', tags: [{ id: 't1' }] },
          { id: 's2', name: 'S2', groupId: 'g', tags: [{ id: 't2' }] },
          { id: 's3', name: 'S3', tags: [{ id: 't3' }] },
        ],
        groups: [{ id: 'g', name: 'G' }],
        assessments: [{ id: 'a', title: 'a', tagIds: ['t1', 't2', 't3'] }],
        scores: [sc('a', 2), sc('a', 4, { tagId: 't2' }), sc('a', 1, { tagId: 't3' })],
      });
      // group (2 + 4) / 2 = 3, then (3 + 1) / 2 = 2; a flat mean would be 2.33
      expect(getOverallProficiency(CID, SID)).toBe(2);
      const then = { s1: 2, s2: 4, s3: 1 };
      expect(rollUpSectionLevels(CID, sec => then[sec.id])).toBe(2);
      expect(rollUpSectionLevels(CID, () => 0)).toBe(0);
    });
  });
});

describe('report-card-name', () => {
  /**
   * The name at the top of a report card (the Letterhead block) and a printed
   * rubric: the preferred name or the first name, always with the last name
   * (printedStudentName in shared/data.ts).
   */

  const NORA = { id: 'st-nora', firstName: 'Eleanor', preferred: 'Nora', lastName: 'Kim' };

  describe('printed student name', () => {
    it('is the preferred name, or the first name, then the last name', () => {
      expect(printedStudentName(NORA, 'preferred')).toBe('Nora Kim');
      expect(printedStudentName(NORA, 'first')).toBe('Eleanor Kim');
      expect(printedStudentName(NORA)).toBe('Nora Kim');
    });

    it('falls back to the first name when there is no preferred name', () => {
      expect(printedStudentName({ firstName: 'Alan', lastName: 'Turing' }, 'preferred')).toBe('Alan Turing');
    });
  });
});

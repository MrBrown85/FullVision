/**
 * Missing Counts as 0 (course.missing_counts_zero; DECISIONS "Missing Counts as 0", 2026-11-30). On, the default,
 * is the old math exactly: work marked Missing counts as 0 in the course %, the column averages, and as a 0 level
 * in a Letter class. Off, it still reads Missing (its status is untouched) but counts for nothing, as ungraded
 * work does. migrations/2026113001_missing_counts_zero.sql.
 */
import './setup.js';
import { beforeEach, describe, expect, it } from 'vitest';

const CID = 'e0000000-0000-4000-8000-00000000d001';
const B = 'e0000000-0000-4000-8000-00000000d002';

function setUpClass(gradingSystem) {
  localStorage.clear();
  _useSupabase = false;
  saveCourses({
    [CID]: { id: CID, name: 'English 12', gradingSystem: gradingSystem, calcMethod: 'average', gradeLevel: '12' },
    [B]: { id: B, name: 'English 12 B', gradingSystem: gradingSystem, calcMethod: 'average', gradeLevel: '12' },
  });
  _cache.courseConfigs[CID] = { calcMethod: 'average' };
  _cache.courseConfigs[B] = { calcMethod: 'average' };
  saveStudents(CID, [{ id: 'st1', firstName: 'Amara', lastName: 'Osei', enrolledDate: '2026-09-01' }]);
  _cache.learningMaps[CID] = {
    _customized: true,
    subjects: [{ id: 'ela', name: 'English Studies 12', color: '#2563eb' }],
    sections: [{ id: 's1', name: 'Comprehend', subject: 'ela', tags: [{ id: 't1', label: 'Comprehend' }] }],
  };
  _cache.categories[CID] = [];
  // Three points pieces out of 10: 8, Missing, 6. A proficiency piece at Proficient (3).
  _cache.assessments[CID] = [
    { id: 'a0', title: 'Essay 1', scoreMode: 'points', maxPoints: 10, tagIds: ['t1'], date: '2026-10-01' },
    { id: 'a1', title: 'Essay 2', scoreMode: 'points', maxPoints: 10, tagIds: ['t1'], date: '2026-10-02' },
    { id: 'a2', title: 'Essay 3', scoreMode: 'points', maxPoints: 10, tagIds: ['t1'], date: '2026-10-03' },
  ];
  _cache.scores[CID] = {
    st1: [
      { assessmentId: 'a0', tagId: 't1', score: 8, date: '2026-10-01' },
      { assessmentId: 'a2', tagId: 't1', score: 6, date: '2026-10-03' },
    ],
  };
  _cache.statuses[CID] = { 'st1:a1': 'NS' };
  clearProfCache();
}

function turnOff() {
  _cache.courseConfigs[CID].missingCountsZero = false;
  clearProfCache();
}

describe('the course %', () => {
  beforeEach(() => setUpClass('letter'));

  it('counts Missing as 0 when nothing is set', () => {
    expect(getMissingCountsZero(CID)).toBe(true);
    expect(getCourseLetterData(CID, 'st1').R).toBe(47); // 14 / 30, shown whole in grade 12;
  });

  it('leaves Missing out when off, as an ungraded piece is', () => {
    turnOff();
    expect(getCourseLetterData(CID, 'st1').R).toBeCloseTo(70, 6);
    // The same as the piece never marked at all.
    _cache.courseConfigs[CID] = { calcMethod: 'average' };
    _cache.statuses[CID] = {};
    clearProfCache();
    expect(getCourseLetterData(CID, 'st1').R).toBeCloseTo(70, 6);
  });

  it('keeps the piece Missing: its status and the Missing list do not change', () => {
    turnOff();
    expect(getAssignmentStatuses(CID)['st1:a1']).toBe('NS');
    expect(getAssessmentOverallScore(CID, 'st1', 'a1')).toBe(null);
  });

  it('leaves Missing out of the column average when off', () => {
    var a1 = getAssessments(CID)[1];
    expect(columnCountedValue(CID, 'st1', { assessment: a1 })).toEqual({ earned: 0, possible: 10 });
    turnOff();
    expect(columnCountedValue(CID, 'st1', { assessment: a1 })).toBe(null);
  });

  it('works the change out without saving it (withMissingCountsZero)', () => {
    var off = withMissingCountsZero(CID, false, function () {
      return getCourseLetterData(CID, 'st1').R;
    });
    expect(off).toBeCloseTo(70, 6);
    expect('missingCountsZero' in getCourseConfig(CID)).toBe(false);
    expect(getCourseLetterData(CID, 'st1').R).toBe(47); // 14 / 30, shown whole in grade 12;
  });

  it('counts the students whose course % would change', () => {
    var fx = CmPctMissing.effects(CID, false);
    expect(fx).toMatchObject({ pctMoves: 1, total: 1 });
    expect(fx.letters).toBe(1);
    expect(CmPctMissing.effects(CID, true).pctMoves).toBe(0);
  });
});

describe('a Proficiency class', () => {
  beforeEach(() => setUpClass('proficiency'));

  it('asks nothing: it shows no course %', () => {
    expect(CmPctMissing.effects(CID, false).pctMoves).toBe(0);
  });
});

describe('saving and loading', () => {
  beforeEach(() => setUpClass('letter'));

  it('reads the class value from a bundle, and a bundle from before the column as on', () => {
    _applyBundleCourseConfig(CID, {}, { missing_counts_zero: false });
    expect(getMissingCountsZero(CID)).toBe(false);
    _applyBundleCourseConfig(CID, {}, { missing_counts_zero: true });
    expect('missingCountsZero' in getCourseConfig(CID)).toBe(false);
    _applyBundleCourseConfig(CID, {}, { missing_counts_zero: false });
    _applyBundleCourseConfig(CID, {}, {});
    expect(getMissingCountsZero(CID)).toBe(false);
  });

  it('sends the class value with update_course, and only when it changed', () => {
    var originalGetSupabase = getSupabase;
    var patches = [];
    _useSupabase = true;
    globalThis.getSupabase = function () {
      return {
        rpc(name, payload) {
          if (name === 'update_course') patches.push(payload.p_patch);
          return Promise.resolve({ data: null, error: null });
        },
      };
    };
    try {
      saveCourseConfig(CID, { calcMethod: 'average', missingCountsZero: false });
      saveCourseConfig(CID, { calcMethod: 'average', missingCountsZero: false, roundPercent: true });
    } finally {
      globalThis.getSupabase = originalGetSupabase;
      _useSupabase = false;
    }
    expect(patches[0]).toMatchObject({ missing_counts_zero: false });
    expect('missing_counts_zero' in (patches[1] || {})).toBe(false);
  });
});

describe('Copy Grading Setup', () => {
  beforeEach(() => setUpClass('letter'));

  it('copies it with the Course %', async () => {
    turnOff();
    var plan = GradingSetupCopy.planSetup(CID, B, { roundPercent: true });
    expect(plan.changes).toEqual([
      { key: 'roundPercent', label: 'Course %', lines: ['Missing counts as 0 → Missing not counted.'] },
    ]);
    await GradingSetupCopy.applySetup(plan, {});
    expect(getMissingCountsZero(B)).toBe(false);
  });
});

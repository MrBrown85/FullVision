import './setup.js';
import { beforeEach, describe, expect, it } from 'vitest';

const CID = 'cOV';
const STUDENTS = [
  { id: 's1', firstName: 'Ava', lastName: 'Test', designations: [] },
  { id: 's2', firstName: 'Ben', lastName: 'Test', designations: [] },
];
const pts = (id, title, max, date) => ({
  id,
  title,
  scoreMode: 'points',
  maxPoints: max,
  tagIds: ['T1'],
  date,
  type: 'summative',
});
const ASSESSMENTS = [
  pts('q1', 'Quiz One', 10, '2026-10-01'),
  pts('q2', 'Quiz Two', 10, '2026-10-05'),
  pts('m1', 'Short Response', 10, '2026-10-10'),
  pts('m2', 'Source Essay', 20, '2026-10-20'),
];
const entry = (aid, score) => ({ assessmentId: aid, tagId: 'T1', score, date: '2026-10-10', note: '' });

function seed(gradingSystem, statuses, scores) {
  COURSES[CID] = { id: CID, name: 'History 12', gradingSystem, gradeLevel: '12' };
  _cache.students[CID] = STUDENTS;
  _cache.assessments[CID] = ASSESSMENTS;
  _cache.scores[CID] = scores || { s1: [entry('q1', 9), entry('q2', 7)], s2: [entry('q1', 5), entry('q2', 5)] };
  _cache.statuses[CID] = statuses || { 's1:m1': 'NS', 's1:m2': 'NS', 's2:m1': 'NS' };
  _cache.courseConfigs[CID] = {};
  clearProfCache();
}

/* ── 1. calc.js ──────────────────────────────────────────────── */

describe('withMissingLeftOut', () => {
  beforeEach(() => {
    localStorage.clear();
    seed('letter');
  });

  it('counts Missing as 0 normally, and leaves it out inside', () => {
    // 16 of 50 points with both Missing pieces at 0.
    expect(getCourseLetterData(CID, 's1').R).toBe(32);
    const all = withMissingLeftOut('s1', null, () => getCourseLetterData(CID, 's1'));
    expect(all.R).toBe(80); // 16 of 20
    const one = withMissingLeftOut('s1', ['m1'], () => getCourseLetterData(CID, 's1'));
    expect(one.R).toBe(40); // 16 of 40: the essay still counts as 0
  });

  it('gives the same grade as marking those pieces Excused', () => {
    const left = withMissingLeftOut('s1', null, () => getCourseLetterData(CID, 's1'));
    seed('letter', { 's1:m1': 'EXC', 's1:m2': 'EXC', 's2:m1': 'NS' });
    expect(getCourseLetterData(CID, 's1')).toEqual(left);
  });

  it('moves only the student named', () => {
    const ben = getCourseLetterData(CID, 's2').R;
    const inside = withMissingLeftOut('s1', null, () => getCourseLetterData(CID, 's2').R);
    expect(inside).toBe(ben);
  });

  it('shares no cached number with the real grade, and puts the state back', () => {
    withMissingLeftOut('s1', null, () => getCourseLetterData(CID, 's1'));
    expect(getCourseLetterData(CID, 's1').R).toBe(32);
    expect(() =>
      withMissingLeftOut('s1', null, () => {
        throw new Error('boom');
      }),
    ).toThrow('boom');
    expect(getCourseLetterData(CID, 's1').R).toBe(32);
  });

  it('refuses work that does not finish at once', () => {
    expect(() => withMissingLeftOut('s1', null, () => Promise.resolve(1))).toThrow(/does not finish at once/);
    expect(getCourseLetterData(CID, 's1').R).toBe(32);
  });
});

/* ── 2. The tab ──────────────────────────────────────────────── */

describe('gradeOverYear', () => {
  beforeEach(() => seed('letter'));
  it('reads the grade as it stood on each day, in the class’s grading style', () => {
    const [d1, d2, none] = gradeOverYear(CID, 's1', ['2026-10-01', '2026-10-05', '2026-09-01']);
    expect(d1).toMatchObject({ day: '2026-10-01', value: 90 });
    expect(d1.text).toContain('90%');
    expect(d2.value).toBe(80);
    expect(none.value).toBeNull();
  });

  it('on today, gives the grade the page shows now, in either grading style', () => {
    const today = courseToday(CID);
    expect(gradeOverYear(CID, 's1', [today])[0].value).toBe(getCourseLetterData(CID, 's1').R);
    seed('proficiency');
    const v = getOverallProficiency(CID, 's1');
    const [p] = gradeOverYear(CID, 's1', [today]);
    expect(p.value).toBe(v > 0 ? v : null);
    if (v > 0) expect(p.text).toBe(formatLevel(CID, v));
  });
});

/* ── 4. Your Competencies at a glance ────────────────────────── */

/**
 * A student's own total on a points score (G2 of the Quiz Answers Board
 * build; docs/decisions/2026-12-05-quiz-grading-math.md). Colin, Dec 5:
 * "teachers would expect that student's score to be out of whatever was
 * taken off. that student, yes, has a different total than the rest of the
 * class." A question that doesn't count for one student takes its points off
 * their total: 8 of their 9 is 8 / 9 (88.9%), never 8 / 10 (80%) and never
 * scaled to 8.889 / 10.
 *
 * Golden cases for every path in shared/calc.js that turns points into a
 * percent, a level, a letter or a course total, each beside the same score
 * with no own total, so a regression shows as the two reading the same.
 * tests/golden-grades.test.js (no own totals anywhere) stays unchanged.
 */
import './setup.js';
import { beforeEach, describe, expect, it } from 'vitest';

const CID = 'course-own-total';
const SID = 'stu-1';
const SID2 = 'stu-2';
const TAG = 'tag-1';

const points = (id, max, extra) => ({
  id,
  title: id,
  scoreMode: 'points',
  maxPoints: max,
  tagIds: [TAG],
  type: 'summative',
  ...extra,
});
const score = (assessmentId, value, outOf) =>
  Object.assign(
    { assessmentId, tagId: TAG, score: value, date: '2026-10-10', type: 'summative' },
    outOf ? { outOf } : {},
  );

function seed({ assessments, scores, scores2, gradingSystem = 'letter', statuses = {} }) {
  _cache.categories[CID] = [];
  _cache.assessments[CID] = assessments;
  _cache.scores[CID] = { [SID]: scores, [SID2]: scores2 || [] };
  _cache.statuses[CID] = statuses;
  _cache.courseConfigs[CID] = { gradingSystem, roundPercent: false };
  COURSES[CID] = { id: CID, name: 'Own Totals', gradingSystem };
  clearProfCache();
}

describe('the student’s own total', () => {
  beforeEach(() => localStorage.clear());

  it('pointsOwnTotal and pointsPossibleFor read it, and only on points work with a score', () => {
    const a = points('q', 10);
    const c = { id: 'c', title: 'c', scoreMode: 'complete', maxPoints: 1, tagIds: [TAG], type: 'summative' };
    seed({ assessments: [a, c], scores: [score('q', 8, 9), score('c', 1, 9)], scores2: [score('q', 8)] });
    expect(pointsOwnTotal(CID, SID, a)).toBe(9);
    expect(pointsPossibleFor(CID, SID, a)).toBe(9);
    expect(pointsOwnTotal(CID, SID2, a)).toBe(null);
    expect(pointsPossibleFor(CID, SID2, a)).toBe(10);
    // Complete/Incomplete work has no own total.
    expect(pointsOwnTotal(CID, SID, c)).toBe(null);
    expect(pointsPossibleFor(CID, SID, c)).toBe(COMPLETE_MAX_POINTS);
    // 0, below 0 and text are no own total.
    seed({ assessments: [a], scores: [score('q', 8, 0)], scores2: [{ ...score('q', 8), outOf: 'x' }] });
    expect(pointsOwnTotal(CID, SID, a)).toBe(null);
    expect(pointsOwnTotal(CID, SID2, a)).toBe(null);
  });

  it('the course % counts 8 / 9, not 8 / 10', () => {
    seed({
      assessments: [points('q', 10), points('t', 10)],
      scores: [score('q', 8, 9), score('t', 7)],
      scores2: [score('q', 8), score('t', 7)],
    });
    // (8 + 7) / (9 + 10) = 78.947…%, shown to one decimal
    expect(getCourseLetterData(CID, SID).R).toBe(78.9);
    // (8 + 7) / 20 = 75%
    expect(getCourseLetterData(CID, SID2).R).toBe(75);
  });

  it('the letter follows the course %', () => {
    seed({ assessments: [points('q', 10)], scores: [score('q', 8, 9)], scores2: [score('q', 8)] });
    // 88.9% is an A; 80% a B.
    expect(getCourseLetterData(CID, SID).S).toBe('A');
    expect(getCourseLetterData(CID, SID2).S).toBe('B');
  });

  it('the piece’s level reads 8 / 9 through the class’s Points to Proficiency table', () => {
    seed({ assessments: [points('q', 10)], scores: [score('q', 8, 9)], scores2: [score('q', 8)] });
    // 88.9% is Extending (4); 80% is Proficient (3).
    expect(getAssessmentOverallScore(CID, SID, 'q')).toBe(4);
    expect(getAssessmentOverallScore(CID, SID2, 'q')).toBe(3);
  });

  it('the competency’s evidence and level read 8 / 9', () => {
    seed({ assessments: [points('q', 10)], scores: [score('q', 8, 9)], scores2: [score('q', 8)] });
    const mine = getTagScores(CID, SID, TAG);
    expect(mine.map(s => [s.rawPoints, s.score])).toEqual([[8, 4]]);
    expect(getTagScores(CID, SID2, TAG).map(s => [s.rawPoints, s.score])).toEqual([[8, 3]]);
    expect(getTagProficiency(CID, SID, TAG)).toBe(4);
    expect(getTagProficiency(CID, SID2, TAG)).toBe(3);
  });

  it('the gradebook cell carries the own total and its level', () => {
    const a = points('q', 10);
    seed({ assessments: [a], scores: [score('q', 8, 9)], scores2: [score('q', 8)] });
    const mine = assessmentCellValue(CID, SID, a);
    expect([mine.kind, mine.value, mine.outOf, mine.level, mine.text]).toEqual(['points', 8, 9, 4, '8']);
    const theirs = assessmentCellValue(CID, SID2, a);
    expect([theirs.kind, theirs.value, theirs.outOf, theirs.level]).toEqual(['points', 8, null, 3]);
  });

  it('extra credit is capped at twice the student’s own total', () => {
    const a = points('q', 10);
    expect(isScoreOutOfRange(a, 19)).toBe(false);
    expect(isScoreOutOfRange(a, 19, 9)).toBe(true);
    expect(isScoreOutOfRange(a, 18, 9)).toBe(false);
    expect(isScoreOutOfRange(a, 19, null)).toBe(false);
    seed({ assessments: [a], scores: [score('q', 19, 9)], scores2: [score('q', 19)] });
    expect(assessmentCellValue(CID, SID, a).outOfRange).toBe(true);
    expect(assessmentCellValue(CID, SID2, a).outOfRange).toBe(false);
    // The course % holds it at 18 / 9.
    expect(getCourseLetterData(CID, SID).R).toBe(200);
    expect(getCourseLetterData(CID, SID2).R).toBe(190);
  });

  it('Missing counts 0 out of the piece’s total; Excused leaves it out', () => {
    seed({
      assessments: [points('q', 10), points('t', 10)],
      scores: [score('t', 9, 9)],
      statuses: { [SID + ':q']: 'NS' },
    });
    // 9 / (10 + 9)
    expect(getCourseLetterData(CID, SID).R).toBe(47.4);
    seed({
      assessments: [points('q', 10), points('t', 10)],
      scores: [score('t', 9, 9)],
      statuses: { [SID + ':q']: 'EXC' },
    });
    expect(getCourseLetterData(CID, SID).R).toBe(100);
  });

  it('the class average pools earned over each student’s own possible', () => {
    const a = points('q', 10);
    seed({ assessments: [a], scores: [score('q', 8, 9)], scores2: [score('q', 8)] });
    const res = classColumnAverage(CID, [{ id: SID }, { id: SID2 }], { assessment: a });
    expect(res.avg).toBe(8);
    expect(res.pct).toBeCloseTo((16 / 19) * 100, 9);
    expect(res.count).toBe(2);
    const spread = classColumnSpread(CID, [{ id: SID }, { id: SID2 }], { assessment: a });
    expect(spread.values.map(v => [v.sid, v.possible])).toEqual([
      [SID, 9],
      [SID2, 10],
    ]);
  });

  it('studentGradeSummary shows the grade from 8 / 9 in a Letter class', () => {
    seed({ assessments: [points('q', 10)], scores: [score('q', 8, 9)], scores2: [score('q', 8)] });
    expect(studentGradeSummary(CID, SID)).toEqual({ text: 'A 88.9%', level: 4 });
    expect(studentGradeSummary(CID, SID2)).toEqual({ text: 'B 80%', level: 3 });
  });

  it('the shown % of one score uses the own total', () => {
    const a = points('q', 10);
    seed({ assessments: [a], scores: [score('q', 8, 9)], scores2: [score('q', 8)] });
    const mine = assessmentCellValue(CID, SID, a);
    expect(formatPointsPercent(mine.value, pointsPossibleFor(CID, SID, a))).toBe('89%');
    expect(formatPointsPercent(8, pointsPossibleFor(CID, SID2, a))).toBe('80%');
  });
});

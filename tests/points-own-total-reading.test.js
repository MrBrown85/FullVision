/**
 * A student's points score read out of their own total (docs/decisions/2026-12-05-quiz-grading-math.md; calc.js
 * studentPointsReading, classColumnAverageText, classColumnSpread and what reads it). Golden cases worked out by
 * hand on one ten-point quiz where Ben has a question out, so his total is 9: Ava 9 / 10, Ben 8 / 9, Cy 5 / 10.
 * Work with no own total reads as it always has (tests/golden-grades.test.js, unchanged).
 */
import './setup.js';
import { beforeEach, describe, expect, it } from 'vitest';

const CID = 'cOwnTotal';
const STUDENTS = [
  { id: 's1', firstName: 'Ava', lastName: 'Test' },
  { id: 's2', firstName: 'Ben', lastName: 'Test' },
  { id: 's3', firstName: 'Cy', lastName: 'Test' },
];
const quiz = { id: 'a1', title: 'Quiz', scoreMode: 'points', maxPoints: 10, date: '2026-10-10', type: 'summative' };
const entry = (score, outOf) =>
  Object.assign(
    { assessmentId: 'a1', tagId: 'a1', score, date: '2026-10-10', type: 'summative' },
    outOf ? { outOf } : {},
  );

function seed(withOwn) {
  COURSES[CID] = { id: CID, name: 'Science 8', gradingSystem: 'proficiency' };
  _cache.students[CID] = STUDENTS;
  _cache.assessments[CID] = [quiz];
  _cache.scores[CID] = {
    s1: [entry(9)],
    s2: [entry(8, withOwn ? 9 : 0)],
    s3: [entry(5)],
  };
  _cache.statuses[CID] = {};
  _cache.courseConfigs[CID] = {};
  clearProfCache();
}

describe('studentPointsReading', () => {
  beforeEach(() => seed(true));

  it('reads 8 / 9 · 89% for a student with an own total of 9', () => {
    expect(studentPointsReading(CID, 's2', quiz, 8)).toEqual({
      score: '8',
      outOf: '9',
      percent: '89%',
      text: '8 / 9 · 89%',
    });
  });

  it('reads the piece’s total for a student with none', () => {
    expect(studentPointsReading(CID, 's1', quiz, 9)).toEqual({
      score: '9',
      outOf: '10',
      percent: '90%',
      text: '9 / 10 · 90%',
    });
  });

  it('reads the piece’s total once the own total is off (Undo)', () => {
    seed(false);
    expect(studentPointsReading(CID, 's2', quiz, 8).text).toBe('8 / 10 · 80%');
  });
});

describe('a class average and spread over different totals', () => {
  beforeEach(() => seed(true));

  it('pools earned over possible: 22 of 29 is 76%, and reads as that %', () => {
    const avg = getClassPointsAverage(CID, STUDENTS, quiz);
    expect(avg.pct).toBeCloseTo((22 / 29) * 100, 6);
    expect(avg.mixed).toBe(true);
    expect(classColumnAverageText(CID, quiz, avg)).toBe('76%');
  });

  it('keeps the points text when every total is the piece’s', () => {
    seed(false);
    const avg = getClassPointsAverage(CID, STUDENTS, quiz);
    expect(avg.mixed).toBeUndefined();
    expect(classColumnAverageText(CID, quiz, avg)).toBe('7.3/10 · 73%');
  });

  it('gives the spread’s median, lowest and highest as each student’s %', () => {
    const spread = classColumnSpread(CID, STUDENTS, { assessment: quiz });
    expect(spread.mixed).toBe(true);
    expect([spread.lowPct, spread.highPct]).toEqual([50, 90]);
    expect(classSpreadFigureText(CID, quiz, spread, 'median')).toBe('89%');
    expect(classSpreadFigureText(CID, quiz, spread, 'low')).toBe('50%');
    expect(classSpreadFigureText(CID, quiz, spread, 'high')).toBe('90%');
    expect(classSpreadRangeText(CID, quiz, spread)).toBe('50–90%');
  });

  it('keeps the points figures when every total is the piece’s', () => {
    seed(false);
    const spread = classColumnSpread(CID, STUDENTS, { assessment: quiz });
    expect(spread.mixed).toBeUndefined();
    expect(classSpreadFigureText(CID, quiz, spread, 'median')).toBe('8/10');
    expect(classSpreadRangeText(CID, quiz, spread)).toBe('5–9/10');
  });

  it('bands each score at the points its % comes to on the piece’s total', () => {
    const bands = pointsBands(CID, STUDENTS, quiz, 1).bands;
    const at = sid => bands.findIndex(b => b.ids.includes(sid));
    // Ben's 8 / 9 is 88.9%: 8.9 of 10, in the 8-point band; not the 8 / 10 an unscaled read gives.
    expect(at('s2')).toBe(8);
    expect(at('s1')).toBe(9);
    expect(at('s3')).toBe(5);
  });
});

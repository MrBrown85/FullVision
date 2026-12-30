/**
 * A grade: what one mark reads as is the same on every screen a teacher has it on. Worked by hand. 36.98 of 43 is 86, where a
 * computer's own sum is a hair under; 13 of their own 16 is 81.25; 12 of 10 is 120. A 4 and a 3− are 3.33 together, 83.3% of 4.
 */
import { expect, it, onTestFinished, vi } from 'vitest';
import { readStudentCard } from '../door/card.ts';
import { noteChoice } from '../door/changes.ts';
import { levelBar } from '../door/commentFacts.ts';
import { readScoreBox, scoreTyped } from '../door/grading.ts';
import { readLedger } from '../door/ledger.ts';
import { openFor } from '../door/parts.ts';
import { readPieceGroups } from '../door/pieceGroups.ts';
import { readPrintedClass } from '../door/printGrades.ts';
import { pointsRead } from '../door/quizModel.ts';
import { readReportCard } from '../door/reportCard.ts';
import { readReportFeedback } from '../door/reportFeedback.ts';
import { pointsTyped, readPointsShown, readRowShown } from '../door/rowGrades.ts';
import { readSheets } from '../door/rubricSheets.ts';
import { readPieces } from '../door/studentPieces.ts';
import { CID, dice, oddClass } from './helpers/odd-graded-class.js';
import { heldOf, openClass } from './helpers/student-beside-teacher.js';

const row = (key, points = [1, 2, 3, 4]) => ({ key, weight: 1, points, competencies: [] });
/** Work in one category. `rows`: it is graded on a rubric of them. */
const work = (id, { rows, whole = [], ...more }) => ({
  ...{ id, made: 1, date: '2026-12-01', isDraft: false, scoring: 'levels', dropped: 0, outOf: null, factor: 1 },
  ...{ category: 'k0', competencies: [], rubric: rows ? { competencies: whole, rows } : null, ...more },
});
const level = (criterion, on, sign = 0) => ({ part: 'level', criterion, put: { level: on, sign } });
const score = (points, outOf = null) => ({ part: 'score', put: { points, outOf } });
/** All of it returned, with a comment, so that the report has it too. */
const marked = (...given) => {
  const all = [...given, { part: 'comment', put: 'Clear work.' }];
  return { parts: Object.fromEntries(all.map((each, at) => [at, each])), returned: { given: all } };
};

async function open(style, pieces, marks) {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-15T12:00:00-08:00') });
  onTestFinished(() => vi.useRealTimers());
  const { settings } = oddClass(dice(1));
  const held = heldOf(CID, ['s1'], {
    settings: {
      ...{ ...settings, style, method: 'average', isWholePercent: true },
      categories: [{ id: 'k0', weight: 100, counting: 'points' }],
      competencies: [{ id: 't0', folder: null, course: 'c1' }],
    },
    ...{ pieces, marks, set: {}, scale: undefined },
  });
  openFor({ ...(await openClass(CID, held)), classes: { read: () => [], refresh: async () => {} } });
  noteChoice();
}

it.each([
  ['36.98 of 43', score(36.98), 43, '86%'],
  ['13 of 16, their own total', score(13, 16), 20, '81%'],
  ['12 of 10', score(12), 10, '120%'],
  ['0 of 10', score(0), 10, '0%'],
])('a score as a percent: %s', async (_, given, outOf, percent) => {
  await open('letter', [work('a0', { scoring: 'points', outOf })], { 's1/a0': marked(given) });
  const cell = { classId: CID, studentId: 's1', assessmentId: 'a0' };
  const { points, outOf: own } = given.put;
  const whole = text => `${Math.round(Number.parseFloat(text))}%`;
  const said = {
    grader: readScoreBox(CID, 's1', 'a0').percent,
    graderTyped: scoreTyped(cell, String(points)).percent,
    gradebook: whole(readPointsShown(CID, 's1', 'a0').percent),
    gradebookTyped: whole(pointsTyped(cell, String(points)).percent),
    overview: readPieces(CID, 's1')[0].score,
    printGrades: readPrintedClass(CID, 'percent', 'year').students[0].scores.a0.text,
    scoreSheet: readSheets(CID, 'a0', ['s1'], 'preferred')[0].mark.word,
    quizGrading: pointsRead({ cid: CID, aid: 'a0' }, 's1', points, own ?? outOf).percent,
    report: readReportCard(CID, 's1', 0).card.work[0].percent,
    reportFeedback: readReportFeedback(CID, 's1', 0).pieces[0].percent,
    ...(own === null && { ledger: readLedger(CID, 'a0').figures.average }),
  };
  expect(said).toEqual(Object.fromEntries(Object.keys(said).map(screen => [screen, percent])));
});

it('how full a bar is: a percent as it is and never past full, and a level as its part of 4', async () => {
  const rows = [row('r0'), row('r1')];
  const pieces = [work('a0', { rows, whole: ['t0'] })];
  await open('proficiency', pieces, { 's1/a0': marked(level('r0', 4), level('r1', 3, -1)) });
  expect(readPieceGroups(CID, 's1', 'category')[0].fill).toBeCloseTo(83.333, 2);
  expect(readRowShown(CID, 's1', 'a0', 't0').wholePercent).toBe('83%');
  expect([0, 1, 3, 4, 5].map(levelBar)).toEqual([0, 0.25, 0.75, 1, 1]);

  await open('letter', [work('a0', { scoring: 'points', outOf: 10 })], { 's1/a0': marked(score(12)) });
  expect([readPieceGroups(CID, 's1', 'category')[0].fill, readStudentCard(CID, 's1').categories[0].fill]).toEqual([
    100, 100,
  ]);
});

/**
 * A grade: what one mark reads as is the same on every screen a teacher has it on. Worked by hand. 36.98 of 43 is 86, where a
 * computer's own sum is a hair under; 13 of their own 16 is 81.25; 12 of 10 is 120. A 4 and a 3− are 3.33 together, 83.3% of 4.
 */
import { expect, it, onTestFinished, vi } from 'vitest';
import { rowSource } from '../data-api/allMyDataRows.ts';
import { readStudentCard } from '../data-api/card.ts';
import { noteChoice } from '../data-api/changes.ts';
import { levelBar } from '../data-api/commentFacts.ts';
import { readCellShown } from '../data-api/grades.ts';
import { readScoreBox, scoreTyped } from '../data-api/grading.ts';
import { readLedger } from '../data-api/ledger.ts';
import { readRowAverage } from '../data-api/overall.ts';
import { openFor } from '../data-api/parts.ts';
import { readPieceFeedback } from '../data-api/pieceFeedback.ts';
import { readPieceGroups } from '../data-api/pieceGroups.ts';
import { readPrintedClass } from '../data-api/printGrades.ts';
import { pointsRead } from '../data-api/quizModel.ts';
import { readReportCard } from '../data-api/reportCard.ts';
import { readReportFeedback } from '../data-api/reportFeedback.ts';
import { readResultRows } from '../data-api/resultRows.ts';
import { readRevision } from '../data-api/revisions.ts';
import { pointsTyped, readPointsShown, readRowShown } from '../data-api/rowGrades.ts';
import { readSheets } from '../data-api/rubricSheets.ts';
import { workedOn } from '../data-api/sheetMarks.ts';
import { readPieces } from '../data-api/studentPieces.ts';
import { readRubricLevels } from '../data-api/studentRubrics.ts';
import { readWholeWallRows } from '../data-api/workWall.ts';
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

async function open(style, pieces, marks, { scale, handedIn = [] } = {}) {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-15T12:00:00-08:00') });
  onTestFinished(() => vi.useRealTimers());
  const { settings } = oddClass(dice(1));
  const held = heldOf(CID, ['s1'], {
    settings: {
      ...{ ...settings, style, method: 'average', isWholePercent: true },
      categories: [{ id: 'k0', weight: 100, counting: 'points' }],
      competencies: [{ id: 't0', folder: null, course: 'c1' }],
    },
    ...{ pieces, marks, set: {}, scale },
  });
  for (const { thing, fields } of held.things) if (thing === 'assessment') fields.takes = ['photo'];
  held.things.find(({ thing }) => thing === 'class').fields.sendWork = true;
  held.things.push(...handedIn);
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

const NAMES = ['', 'Emerging', 'Developing', 'Proficient', 'Extending'];
it.each([
  ['worth 5, 6, 7 and 8', [5, 6, 7, 8], [1, 0], 'Emerging', '1.0'],
  ['worth 5, 6, 7 and 8, with a +', [5, 6, 7, 8], [2, 1], 'Developing +', '2.3'],
  ['worth 2, 5, 8 and 10', [2, 5, 8, 10], [3, -1], 'Proficient −', '2.7'],
  ['worth nothing', [0, 0, 0, 0], [3, 0], 'Proficient', '3.0'],
])('a rubric row is named by the level given on it: %s', async (_, points, given, word, figure) => {
  await open('proficiency', [work('a0', { rows: [row('r0', points)] })], { 's1/a0': marked(level('r0', ...given)) });
  const cell = { classId: CID, studentId: 's1', assessmentId: 'a0' };
  const [name] = word.split(' ');
  const results = readResultRows(CID, 'a0', 'rubric')[0];
  const [wall] = readWholeWallRows(CID, 'a0', 'r0');
  const tab = readRubricLevels(CID, 's1')[0].criteria[0];
  expect({
    grader: readRowShown(CID, 's1', 'a0', 'r0').word,
    report: readReportFeedback(CID, 's1', 0).pieces[0].rubric.rows[0].levelName,
    printedRubric: NAMES[workedOn(cell).rows[0].level],
    overview: readPieceFeedback(CID, 's1', 'a0').rows[0].score,
    rubricsTab: [NAMES[tab.cells[0].level], tab.cells[0].full, tab.average.text],
    workWall: [NAMES[wall.level], wall.mark],
    classResults: results.levels.find(({ students }) => students.length).name,
    classAverages: [readRowAverage(CID, 'a0', 'r0').text, results.average.text],
    download: rowSource.rows(CID).rubric[0][5],
  }).toEqual({
    ...{ grader: word, report: word, printedRubric: name, overview: word, rubricsTab: [name, figure, figure] },
    ...{ workWall: [name, figure], classResults: name, classAverages: [figure, figure], download: word },
  });
});

/** The BC letter bands, worked by hand: a 4 is 100, a 2 is 63 and a 1 is 45, so 4 and 2 come to 81.5. Of the levels' own mean, 3,
    the band says 80. */
it.each([
  ['2 and 1, then 4 and 2', [2, 1], [4, 2], '54%', '82%'],
  ['4 and 2, then 4 and 4', [4, 2], [4, 4], '82%', '100%'],
])('Before and After on a second try are the Gradebook’s percents: %s', async (_, first, now, before, after) => {
  const on = levels => levels.map((each, at) => level(`r${at}`, each));
  const mark = marked(...on(now));
  const asked = { whatToFix: 'x', reviseBy: null, criteria: [], version: 1, first: on(first), isDone: true };
  mark.parts.revision = { part: 'revision', put: asked };
  const handedIn = [1, 2].map(version => ({
    ...{ thing: 'handin', id: `h${version}` },
    fields: { student: 's1', work: 'a0', isByStudent: true, version },
  }));
  const scale = { percents: { 1: 45, 2: 63, 3: 80, 4: 100 } };
  await open('letter', [work('a0', { rows: [row('r0'), row('r1')] })], { 's1/a0': mark }, { scale, handedIn });
  expect({ ...readRevision(CID, 's1', 'a0').result, gradebook: readCellShown(CID, 's1', 'a0').text }).toEqual({
    ...{ before, after, gradebook: after, isDraft: false },
  });
});

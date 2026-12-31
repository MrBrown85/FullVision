/**
 * Grade: a class average by rubric row and by competency in Class Results is the Gradebook's Class Average for that row,
 * whoever is Missing. Missing is 0% in a Letter class (docs/decisions/2026-12-18-class-averages-in-percent.md, 2 and 3)
 * and no evidence of a level in a Both class (docs/DECISIONS.md, "Class Averages and statuses" 7). Worked by hand: 4, 3
 * and 2 count as 100%, 80% and 60%.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { noteChoice } from '../data-api/changes.ts';
import { readRowAverage } from '../data-api/overall.ts';
import { openFor } from '../data-api/parts.ts';
import { readResultRows } from '../data-api/resultRows.ts';
import { readClassFigure } from '../data-api/results.ts';
import { CID, dice, oddClass } from './helpers/odd-graded-class.js';
import { heldOf, openClass } from './helpers/student-beside-teacher.js';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-15T12:00:00-08:00'));
});
afterEach(() => vi.useRealTimers());

const ROWS = [
  { key: 'r0', weight: 1, points: [1, 2, 3, 4], competencies: ['t0'] },
  { key: 'r1', weight: 1, points: [1, 2, 3, 4], competencies: ['t1'] },
];
const KEYS = { rubric: ['r0', 'r1'], competency: ['t0', 't1'] };

/** What each student has: a status, and their level on each of the two. One Missing keeps the levels given before. */
const CLASSES = {
  'one Missing': [[null, 4, 2], ['missing', 4, 4], ['excused', 1, 1], [null]],
  'several Missing': [[null, 4, 2], ['late', 3, 3], ['missing'], ['missing', 4, 4], ['excused'], [null]],
  'everyone Missing': [['missing'], ['missing', 4, 4]],
  'nobody Missing': [[null, 4, 2], [null, 3, 3], ['excused', 1, 1], [null]],
};

function markOf([status, ...levels], isOnRows) {
  const parts = levels.map((level, at) => {
    const about = isOnRows ? { criterion: `r${at}` } : { competency: `t${at}` };
    return [`level/${at}`, { part: 'level', ...about, put: { level, sign: 0 } }];
  });
  return {
    parts: Object.fromEntries([...parts, ...(status ? [['status/', { part: 'status', put: status }]] : [])]),
    returned: {},
  };
}

async function open(style, isOnRows, students) {
  const piece = {
    ...{ id: 'a0', made: 1, date: '2026-12-01', isDraft: false, scoring: 'levels', dropped: 0, outOf: null, factor: 1 },
    ...{ category: null, competencies: isOnRows ? [] : KEYS.competency },
    rubric: isOnRows ? { competencies: [], rows: ROWS } : null,
  };
  const competencies = KEYS.competency.map(id => ({ id, folder: null, course: 'c1' }));
  const boundaries = [86, 73, 50, 0].map((min, at) => ({ min, proficiency: 4 - at }));
  const ids = students.map((_, at) => `s${at}`);
  const held = heldOf(CID, ids, {
    settings: { ...oddClass(dice(1)).settings, style, categories: [], competencies },
    pieces: [piece],
    marks: Object.fromEntries(students.map((each, at) => [`s${at}/a0`, markOf(each, isOnRows)])),
    set: {},
    scale: { boundaries, percents: { 4: 100, 3: 80, 2: 60, 1: 40 } },
  });
  openFor({ ...(await openClass(CID, held)), classes: { read: () => [], refresh: async () => {} } });
  noteChoice();
}

it.each([
  ['letter', 'one Missing', ['50%', '30%'], '40%'],
  ['letter', 'several Missing', ['45%', '35%'], '40%'],
  ['letter', 'everyone Missing', ['0%', '0%'], '0%'],
  ['letter', 'nobody Missing', ['90%', '70%'], '80%'],
  ['both', 'one Missing', ['4.0 · 100%', '2.0 · 60%'], '3.0 · 80%'],
  ['both', 'several Missing', ['3.5 · 90%', '2.5 · 70%'], '3.0 · 80%'],
  ['both', 'everyone Missing', ['', ''], ''],
  ['both', 'nobody Missing', ['3.5 · 90%', '2.5 · 70%'], '3.0 · 80%'],
])('%s, %s: Class Results gives the Gradebook’s Class Average', async (style, who, rows, whole) => {
  const students = CLASSES[who];
  for (const isOnRows of [true, false]) {
    await open(style, isOnRows, students);
    for (const by of isOnRows ? ['rubric', 'competency'] : ['competency']) {
      const shown = readResultRows(CID, 'a0', by);
      const gradebook = KEYS[by].map(key => readRowAverage(CID, 'a0', key));
      const what = JSON.stringify({ isOnRows, by });
      expect(
        gradebook.map(({ text }) => text),
        what,
      ).toEqual(rows);
      expect(
        shown.map(({ average }) => average),
        what,
      ).toEqual(gradebook);
      // Missing is in the average, and never among the students with a level.
      const levelled = students.flatMap(([status, level], at) =>
        level && !['missing', 'excused'].includes(status) ? [`s${at}`] : [],
      );
      expect(shown[0].levels.flatMap(each => each.students).sort(), what).toEqual(levelled);
    }
    expect(readClassFigure(CID, 'a0').text).toBe(whole);
  }
});

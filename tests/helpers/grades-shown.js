/** Every figure and word a class's grades are shown as (layer/grades/), in one shape, for tests/kept-grades.test.js. */
import { STUDENTS } from './odd-graded-class.js';
import { cellOf, givenOn } from '../../layer/grades/cell.ts';
import * as column from '../../layer/grades/column.ts';
import { exampleOf } from '../../layer/grades/evidence.ts';
import { keysOf } from '../../layer/grades/graded-class.ts';
import * as overall from '../../layer/grades/overall.ts';
import * as time from '../../layer/grades/over-time.ts';
import { accuracyOf, classReadings, mazeScore, readingLevel } from '../../layer/grades/reading.ts';
import * as results from '../../layer/grades/results.ts';
import * as words from '../../layer/grades/words.ts';
import { sharesOfCategory, shareOfCourse, worthOf } from '../../layer/grades/worth.ts';

/** As two sums are the same on paper: a third is never held exactly. */
export const paper = value => (typeof value === 'number' ? Number(value.toPrecision(11)) : (value ?? null));

const DAYS = ['2026-10-10', '2026-11-20', '2026-12-15'];
const BASES = ['grade', 'ie', 'language_goals'];
const LEVELS = [0, 0.8, 1, 1.65, 2.44, 2.5, 8 / 3, 3, 10 / 3, 3.87, 4];
const shownPercent = value => Math.round(value * 230) / 10;
const bandsOf = by => Object.fromEntries([1, 2, 3, 4].map(level => [level, by(level)]));
const levelIds = each =>
  bandsOf(level =>
    each
      .filter(one => one.level === level)
      .map(one => one.student)
      .sort(),
  );

/* ── Levels as words ── */

export const wordsShown = ({ of }) =>
  LEVELS.map((value, i) => {
    const next = LEVELS[(i * 5 + 3) % LEVELS.length];
    return {
      shown: words.levelText(of, value),
      word: [words.classWord(of, value), words.wordOf(value)],
      step: [words.stepText(value), words.stepName(value)],
      bar: paper(words.barOf(of, value)),
      student: [words.forStudents.level(of, value), words.forStudents.mark(of, value)],
      change: [words.forStudents.change(of, value, next), words.changeText(of, value, next)],
      percent: [
        words.percentChangeText(shownPercent(value), shownPercent(next)),
        words.percentChangeText(null, shownPercent(next)),
      ],
      share: [words.shareText(value / 7, true), words.shareText(value / 500, false)],
      column: column.averageLevelText(of, value, value * 23),
    };
  });

/* ── One student ── */

export function studentShown({ settings }, grades, student, viewed) {
  const month = viewed === null ? time.monthChange(grades, student) : null;
  const { level, letter } = overall.rosterParts(grades, student);
  return {
    bases: BASES.map(on => {
      const basis = grades.of.style === 'proficiency' ? 'grade' : on;
      const parts = overall.overallParts(grades, student, basis);
      const lines = [overall.overallShown, overall.overallForStudents].map(read => read(grades, student, basis));
      return [parts.level, parts.letter, ...lines];
    }),
    roster: [level, letter].map(part => part && [part.text, part.level]),
    sorts: paper(overall.overallValue(grades, student)),
    groups: settings.categories.map(({ id, counting }) => {
      const work = grades.work.filter(({ category }) => category === id);
      const grade = overall.gradeOn(grades, student, work, counting);
      const { text, level: colour } = overall.groupShown(grades, grade);
      return [text, colour, overall.groupForStudents(grades, grade)];
    }),
    month,
    year: time
      .gradeOn(grades, student, DAYS)
      .map(({ day, value, level: at, text }) => [day, paper(value), paper(at), text]),
    byWork: settings.competencies.map(({ id }) =>
      time
        .levelsByWork(grades, student, id)
        .map(({ work, value }) => [work, paper(value)])
        .sort(),
    ),
    runs: settings.competencies.map(({ id }) => time.levelRun(grades, student, id)),
  };
}

/* ── One piece of work ── */

function cellShown(grades, piece, student, read = cellOf) {
  const cell = read(grades, student, piece);
  if (cell.kind === 'points') return [cell.kind, paper(cell.points), cell.outOf, cell.level, cell.text];
  if (cell.kind === 'level') return [cell.kind, paper(cell.value), paper(cell.percent), cell.level, cell.text];
  return [cell.kind];
}

const columnShown = average =>
  average && [paper(average.value), paper(average.percent), average.count, average.isMixed];

function spreadShown(grades, piece) {
  const spread = column.columnSpread(grades, STUDENTS, { piece });
  if (!spread) return null;
  return {
    values: spread.each.map(({ value, percent }) => [paper(value), paper(percent)]),
    ends: ['median', 'low', 'high'].map(which => column.spreadText(grades.of, spread, which)),
    range: column.rangeText(grades.of, spread),
    levels: levelIds(spread.each),
  };
}

const rowsShown = rows =>
  rows.map(({ row, competency, each, average, percent }) => [
    ...[row ?? competency, levelIds(each), paper(average), paper(percent)],
  ]);

function readingsShown(grades, piece) {
  const { periods, moved } = classReadings(grades, STUDENTS, piece);
  const went = way => moved.filter(({ dir }) => dir === way).map(({ student, from, to }) => [student, from, to]);
  return {
    periods: periods.map(({ each, words: right, accuracy }) => [each.length, right, accuracy]),
    moved: [1, 0, -1].map(way => went(way).sort()),
  };
}

function worthShown(grades, piece) {
  const worth = worthOf(grades.of, piece);
  const shares = sharesOfCategory(grades.of, piece);
  return {
    worth: worth && [worth.kind, paper(worth.points), paper(worth.base)],
    shares: shares && shares.map(({ work, share }) => [work, paper(share)]).sort(),
    ofCourse: shareOfCourse(grades.of, grades.work, piece),
  };
}

export function pieceShown(grades, id) {
  const { of } = grades;
  const piece = of.work.find(each => each.id === id);
  const average = column.columnAverage(grades, STUDENTS, { piece });
  const has = results.whoHasWhat(grades, STUDENTS, piece);
  const bands = piece.scoring === 'points' ? column.pointsBands(grades, STUDENTS, piece) : null;
  const row = key => columnShown(column.columnAverage(grades, STUDENTS, { piece, row: key }));
  return {
    cells: STUDENTS.map(student => cellShown(grades, piece, student)),
    given: STUDENTS.map(student => cellShown(grades, piece, student, givenOn)),
    points: STUDENTS.map(student => {
      const cell = cellOf(grades, student, piece);
      if (cell.kind !== 'points') return null;
      const outOf = cell.outOf ?? piece.outOf;
      return [words.pointsRead(cell.points, outOf), words.factored(piece, cell.points, outOf)];
    }),
    average: columnShown(average),
    inLevels: grades.work.includes(piece)
      ? columnShown(column.columnAverage(grades, STUDENTS, { piece, isInLevels: true }))
      : null,
    rows: [...keysOf(piece), 't0'].map(row),
    texts: [column.averageText(of, average), column.averageText(of, average, 'short')],
    spread: spreadShown(grades, piece),
    bands: bands && bands.map(({ from, to, students }) => [from, to, students.map(({ student }) => student).sort()]),
    ranges: bands && column.levelPoints(of, piece),
    byRow: rowsShown(results.byRow(grades, STUDENTS, piece)),
    byCompetency: rowsShown(results.byCompetency(grades, STUDENTS, piece)),
    has: [has.scored.length, has.missing, has.excused, has.late, has.unmarked],
    earlier: column
      .earlierLikeIt(grades, STUDENTS, piece)
      .map(({ work, average: its }) => [work, column.averageText(of, its)]),
    ...worthShown(grades, piece),
    readings: piece.scoring === 'reading' ? readingsShown(grades, piece) : null,
  };
}

/* ── The whole class ── */

const MOVES = [
  [],
  [{ before: 0, now: 2 }],
  [{ before: 2, now: 2 }, { before: 3, now: 2.6 }, { before: 3.4, now: 3 }, { before: 0, now: 1 }], // prettier-ignore
];
const idsIn = (work, isIn) =>
  work
    .filter(isIn)
    .map(({ id }) => id)
    .sort();
const spanOf = (...pairs) => pairs.map(([day, value]) => ({ day, value }));
const SPANS = [
  spanOf([5, 3]),
  spanOf([1, 2], [14, 3]),
  spanOf([1, 2], [15, 3], [8, 4]),
  spanOf([1, 1], [29, 2], [30, 3], [70, 4], [41, 1]),
];
const WORDS_RIGHT = [90, 116, 131, 155, 156];

export function classShown({ settings }, grades, viewed) {
  const { of } = grades;
  const term = of.terms.find(({ number }) => number === viewed);
  const spreadOn = on => {
    const { levels, level, percent } = overall.classLevels(grades, STUDENTS, on);
    const each = levels.map(({ student, value }) => ({ student, level: words.wordLevel(value) }));
    return [level === null ? words.NONE : words.levelText(of, level, percent), levelIds(each)];
  };
  const before = time.reportBefore(of, viewed);
  const change = before && overall.classChange(grades, grades.as({ until: before.ends }), STUDENTS);
  const group = overall.groupShown(grades, overall.classGradeOn(grades, STUDENTS, grades.work));
  const moves = changes => [time.whatMoves(grades, grades.as({}, changes), STUDENTS).length, STUDENTS.length];
  return {
    shown: overall.classShown(grades, STUDENTS),
    group: [group.text, group.level],
    change: change && [change.text, change.dir, `Report ${before.number}`],
    inTerm: idsIn(grades.work, piece => viewed === null || time.isInTerm(piece, term)),
    moved: MOVES.map(rows => [time.biggestChange(rows)?.row, time.biggestChange(rows)?.hasMoved]),
    startAndNow: SPANS.map(time.startAndNow),
    reading: WORDS_RIGHT.map((right, i) => [
      ...[accuracyOf(right, i ? i : null), mazeScore(right, i ? i * 7 : null)],
      ...[readingLevel('words', 'middle', right), readingLevel('maze', 'end', right / 4)],
    ]),
    bands: overall.classBands(grades, STUDENTS).map(({ text, level, students }) => [text, level, students]),
    on: [...settings.competencies.map(({ id }) => ({ competency: id })), { folder: 'f1' }].map(spreadOn),
    method: words.methodText(of),
    example: paper(exampleOf([2, 4, 3, 3, 10 / 3], of)),
    previews: [
      moves({ method: 'highest', decay: 0.5, recentLimit: 2 }),
      moves({ coursesEqual: !settings.coursesEqual }),
    ],
  };
}

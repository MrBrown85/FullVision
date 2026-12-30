/**
 * Every figure and word a class's grades are shown as, read from today's grade code and from the new one in one shape, for
 * tests/new-grades-same-as-today.test.js.
 */
import { CID, STUDENTS } from './odd-graded-class.js';
import * as calc from '../../shared/calc.ts';
import { dibelsAccuracy, dibelsLevel, dibelsMazeAdjusted, factoredPoints } from '../../shared/constants.ts';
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
const roster = STUDENTS.map(id => ({ id }));
const bandsOf = by => Object.fromEntries([1, 2, 3, 4].map(level => [level, by(level)]));
const levelIds = each =>
  bandsOf(level =>
    each
      .filter(one => one.level === level)
      .map(one => one.student)
      .sort(),
  );
const sorted = ids => bandsOf(level => [...ids[level]].sort());

/* ── Levels as words ── */

export const todaysWords = () =>
  LEVELS.map((value, i) => {
    const next = LEVELS[(i * 5 + 3) % LEVELS.length];
    return {
      shown: calc.formatLevel(CID, value),
      word: [calc.levelWord(CID, value), calc.anyLevelWord(value)],
      step: [calc.nearestScoreLevel(value).text, calc.nearestScoreLevelName(value)],
      bar: paper(calc.levelBarPercent(CID, value)),
      student: [calc.studentLevelText(CID, value), calc.studentMarkText(CID, value)],
      change: [calc.studentLevelChange(CID, value, next), calc.levelChangeAs(CID, value, next)],
      percent: [
        calc.coursePercentChange(shownPercent(value), shownPercent(next)),
        calc.coursePercentChange(null, shownPercent(next)),
      ],
      share: [calc.formatShare(value / 7, true), calc.formatShare(value / 500, false)],
      column: calc.formatColumnAverageLevel(CID, value, value * 23),
    };
  });

export const newWords = ({ of }) =>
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

const todaysPart = part => part && { text: part.text, level: part.level };

export function todaysStudent({ settings }, student, viewed) {
  const all = calc._scopedAssessments(CID);
  const group = (work, mode) => calc.assessmentGroupGrade(CID, student, work, mode);
  const inOne = grade => [grade?.text ?? '', grade?.level ?? 0, calc.studentGroupGradeText(CID, grade)];
  const month = viewed === null ? calc.gradeMonthChange(CID, student, courseToday(CID)) : null;
  return {
    bases: BASES.map(basis => {
      _cache.termRatings[CID] = { [student]: { 'term-1': { reportingBasis: basis } } };
      const { prof, letter } = calc.studentGradeBadges(CID, student, 'term-1');
      const lines = [calc.studentGradeSummary(CID, student, 'term-1'), calc.studentGradeText(CID, student, 'term-1')];
      return [todaysPart(prof), todaysPart(letter), ...lines];
    }),
    roster: Object.values(calc.studentRosterBadges(CID, student)).map(part => part && [part.text, part.level]),
    sorts: paper(calc.studentOverallSortValue(CID, student)),
    groups: settings.categories.map(({ id, counting }) =>
      inOne(
        group(
          all.filter(a => a.categoryId === id),
          counting,
        ),
      ),
    ),
    month: month && { from: month.from, dir: month.dir, since: month.since },
    year: calc
      .gradeOverYear(CID, student, DAYS)
      .map(({ day, value, level, text }) => [day, paper(value), paper(level), text]),
    byWork: settings.competencies.map(({ id }) =>
      Object.entries(calc.competencyMarksByAssessment(CID, student, [id]))
        .map(([work, value]) => [work, paper(value)])
        .sort(),
    ),
    runs: settings.competencies.map(({ id }) => {
      const run = calc.evidenceChange(calc.sectionCountedEvidence(CID, student, id));
      return run && { first: run.first, last: run.last, isSame: run.same, count: run.count };
    }),
  };
}

export function newStudent({ settings }, grades, student, viewed) {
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

const TODAYS_KIND = { NS: 'missing', EXC: 'excused' };

function todaysCell(piece, student, isWhatever) {
  const cell = calc.assessmentCellValue(CID, student, piece, isWhatever);
  const kind = cell.kind === 'status' ? TODAYS_KIND[cell.status] : (cell.mark ?? cell.kind);
  if (kind === 'points') return [kind, paper(cell.value), cell.outOf, cell.level, cell.text];
  if (kind === 'level') return [kind, paper(cell.value), paper(cell.percent), cell.level, cell.text];
  return [kind === 'dibels' ? 'none' : kind];
}

function newCell(grades, piece, student, read = cellOf) {
  const cell = read(grades, student, piece);
  if (cell.kind === 'points') return [cell.kind, paper(cell.points), cell.outOf, cell.level, cell.text];
  if (cell.kind === 'level') return [cell.kind, paper(cell.value), paper(cell.percent), cell.level, cell.text];
  return [cell.kind];
}

function todaysColumn(piece, options) {
  const average = calc.classColumnAverage(CID, roster, { assessment: piece, ...options });
  return average && [paper(average.avg), paper(average.pct ?? average.percent), average.count, Boolean(average.mixed)];
}
const newColumn = average => average && [paper(average.value), paper(average.percent), average.count, average.isMixed];

function todaysSpread(piece) {
  const spread = calc.classColumnSpread(CID, roster, { assessment: piece });
  if (!spread) return null;
  return {
    values: spread.values.map(({ value, pct }) => [paper(value), paper(pct)]),
    ends: ['median', 'low', 'high'].map(which => calc.classSpreadFigureText(CID, piece, spread, which)),
    range: calc.classSpreadRangeText(CID, piece, spread),
    levels: sorted(calc.classColumnLevelCounts(CID, roster, { assessment: piece }).ids),
  };
}

function newSpread(grades, piece) {
  const spread = column.columnSpread(grades, STUDENTS, { piece });
  if (!spread) return null;
  return {
    values: spread.each.map(({ value, percent }) => [paper(value), paper(percent)]),
    ends: ['median', 'low', 'high'].map(which => column.spreadText(grades.of, spread, which)),
    range: column.rangeText(grades.of, spread),
    levels: levelIds(spread.each),
  };
}

/** Today's app left Missing out of a Letter class's averages by row and by competency. It is 0%, as in the Gradebook
    (docs/decisions/2026-12-18-class-averages-in-percent.md, 2 and 3), so its average is put over them too. */
const todaysRows = (grid, missing) =>
  (grid?.rows ?? []).map(({ id, ids, avg, percent }) => {
    const levelled = Object.values(ids).flat().length;
    const zeros = COURSES[CID].gradingSystem === 'letter' ? missing.length : 0;
    const over = value => paper(zeros ? ((value ?? 0) * levelled) / (levelled + zeros) : value);
    return [id, sorted(ids), over(avg), over(percent)];
  });
const newRows = rows =>
  rows.map(({ row, competency, each, average, percent }) => [
    ...[row ?? competency, levelIds(each), paper(average), paper(percent)],
  ]);

/** Not as today's app: it named a rubric row with points of its own by its share of them. A row is named by the level given. */
function asGiven({ pieces, marks }, id, grid) {
  const rows = pieces.find(each => each.id === id).rubric?.rows ?? [];
  const ownRows = rows.filter(({ points }) => `${points}` !== '1,2,3,4').map(({ key }) => key);
  const levelsOn = key =>
    STUDENTS.flatMap(student => {
      const { parts } = marks[`${student}/${id}`];
      const put = ['missing', 'excused'].includes(parts['status/']?.put) ? null : parts[`level/${key}`]?.put;
      if (!put) return [];
      const isPlain = (put.level === 1 && put.sign < 0) || (put.level === 4 && put.sign > 0);
      return [{ student, level: put.level, value: put.level + (isPlain ? 0 : put.sign / 3) }];
    });
  const meanOf = values => values.reduce((total, value) => total + value, 0) / values.length;
  const named = row => {
    const each = ownRows.includes(row.id) ? levelsOn(row.id) : [];
    if (!each.length) return row;
    const values = each.map(({ value }) => value);
    const percent = meanOf(values.map(value => calc.levelToPercent(CID, value)));
    return { id: row.id, ids: levelIds(each), avg: meanOf(values), percent };
  };
  return { rows: (grid?.rows ?? []).map(named) };
}

function todaysReadings(piece) {
  const { periods, moved } = calc.dibelsClassResults(CID, roster, piece);
  const tested = ['boy', 'moy', 'eoy'].filter(period => periods[period].tested);
  return {
    periods: tested.map(period => [periods[period].tested, periods[period].medianWrc, periods[period].medianAccuracy]),
    moved: ['up', 'same', 'down'].map(way => moved[way].map(({ sid, from, to }) => [sid, from, to]).sort()),
  };
}

function newReadings(grades, piece) {
  const { periods, moved } = classReadings(grades, STUDENTS, piece);
  const went = way => moved.filter(({ dir }) => dir === way).map(({ student, from, to }) => [student, from, to]);
  return {
    periods: periods.map(({ each, words: right, accuracy }) => [each.length, right, accuracy]),
    moved: [1, 0, -1].map(way => went(way).sort()),
  };
}

function todaysWorth(piece) {
  const worth = calc.assessmentCourseWorth(CID, piece);
  const shares = calc.assessmentCategoryShare(CID, piece);
  return {
    worth: worth && [worth.kind, paper(worth.points), paper(worth.base)],
    shares: shares?.parts ? shares.parts.map(({ id, share }) => [id, paper(share)]).sort() : null,
    ofCourse: calc.assessmentCourseShare(CID, piece),
  };
}

function newWorth(grades, piece) {
  const worth = worthOf(grades.of, piece);
  const shares = sharesOfCategory(grades.of, piece);
  return {
    worth: worth && [worth.kind, paper(worth.points), paper(worth.base)],
    shares: shares && shares.map(({ work, share }) => [work, paper(share)]).sort(),
    ofCourse: shareOfCourse(grades.of, grades.work, piece),
  };
}

export function todaysPiece(odd, id) {
  const piece = getAssessments(CID).find(a => a.id === id);
  const average = calc.classColumnAverage(CID, roster, { assessment: piece });
  const counts = calc.classColumnStatusCounts(CID, roster, piece);
  const bands = piece.scoreMode === 'points' ? calc.pointsBands(CID, roster, piece) : null;
  return {
    cells: STUDENTS.map(student => todaysCell(piece, student)),
    given: STUDENTS.map(student => todaysCell(piece, student, true)),
    points: STUDENTS.map(student => {
      const { kind, value } = calc.assessmentCellValue(CID, student, piece);
      if (kind !== 'points') return null;
      const factored = factoredPoints(piece, value, calc.pointsPossibleFor(CID, student, piece));
      const times = factored && { points: factored.points, outOf: factored.outOf };
      return [calc.studentPointsReading(CID, student, piece, value).text, times];
    }),
    average: todaysColumn(piece),
    // Today's gives no level to work outside the report in view.
    inLevels: calc._scopedAssessments(CID).includes(piece) ? todaysColumn(piece, { measure: 'level' }) : null,
    rows: [...scoreTagIds(piece, CID), 't0'].map(key => todaysColumn(piece, { tagIds: [key] })),
    texts: [calc.classColumnAverageText(CID, piece, average), calc.classColumnAverageShortText(CID, piece, average)],
    spread: todaysSpread(piece),
    bands: bands && bands.bands.map(({ lo, hi, ids }) => [lo, hi, [...ids].sort()]),
    ranges: bands && bands.levelRanges,
    byRow: todaysRows(asGiven(odd, id, calc.classRubricGrid(CID, roster, piece)), counts.missing),
    byCompetency: todaysRows(asGiven(odd, id, calc.classCompetencyGrid(CID, roster, piece)), counts.missing),
    has: [counts.scored, counts.missing, counts.excused, counts.late, counts.unmarked],
    earlier: (calc.earlierInCategory(CID, piece) ?? []).map(({ assessment, text }) => [assessment.id, text]),
    ...todaysWorth(piece),
    readings: piece.scoreMode === 'dibels' ? todaysReadings(piece) : null,
  };
}

export function newPiece(grades, id) {
  const { of } = grades;
  const piece = of.work.find(each => each.id === id);
  const average = column.columnAverage(grades, STUDENTS, { piece });
  const has = results.whoHasWhat(grades, STUDENTS, piece);
  const bands = piece.scoring === 'points' ? column.pointsBands(grades, STUDENTS, piece) : null;
  const row = key => newColumn(column.columnAverage(grades, STUDENTS, { piece, row: key }));
  return {
    cells: STUDENTS.map(student => newCell(grades, piece, student)),
    given: STUDENTS.map(student => newCell(grades, piece, student, givenOn)),
    points: STUDENTS.map(student => {
      const cell = cellOf(grades, student, piece);
      if (cell.kind !== 'points') return null;
      const outOf = cell.outOf ?? piece.outOf;
      return [words.pointsRead(cell.points, outOf), words.factored(piece, cell.points, outOf)];
    }),
    average: newColumn(average),
    inLevels: grades.work.includes(piece)
      ? newColumn(column.columnAverage(grades, STUDENTS, { piece, isInLevels: true }))
      : null,
    rows: [...keysOf(piece), 't0'].map(row),
    texts: [column.averageText(of, average), column.averageText(of, average, 'short')],
    spread: newSpread(grades, piece),
    bands: bands && bands.map(({ from, to, students }) => [from, to, students.map(({ student }) => student).sort()]),
    ranges: bands && column.levelPoints(of, piece),
    byRow: newRows(results.byRow(grades, STUDENTS, piece)),
    byCompetency: newRows(results.byCompetency(grades, STUDENTS, piece)),
    has: [has.scored.length, has.missing, has.excused, has.late, has.unmarked],
    earlier: column
      .earlierLikeIt(grades, STUDENTS, piece)
      .map(({ work, average: its }) => [work, column.averageText(of, its)]),
    ...newWorth(grades, piece),
    readings: piece.scoring === 'reading' ? newReadings(grades, piece) : null,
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

export function todaysClass({ settings }, viewed) {
  const work = calc._scopedAssessments(CID);
  const spreadOn = which => {
    const { text, bands } = calc.competencyDistribution(CID, STUDENTS, which);
    return [text, Object.fromEntries(bands.map(({ level, ids }) => [level, ids]))];
  };
  const change = calc.classGradeChange(CID, STUDENTS);
  const moves = ({ changed, total }) => [changed, total];
  const group = calc.classAssessmentGroupGrade(CID, STUDENTS, work, 'points');
  return {
    shown: calc.classGradeSummary(CID, STUDENTS),
    group: [group?.text ?? '', group?.level ?? 0],
    change: change && [change.text, change.dir, change.since],
    inTerm: idsIn(work, piece => viewed === null || calc.assessmentInTermWindow(CID, piece)),
    moved: MOVES.map(rows => [calc.biggestLevelChange(rows)?.row, calc.biggestLevelChange(rows)?.moved]),
    startAndNow: SPANS.map(span => {
      const said = calc.startAndNow(span.map(({ day, value }) => ({ t: day, v: value })));
      return said && { start: said.start, now: said.now };
    }),
    reading: WORDS_RIGHT.map((right, i) => [
      ...[dibelsAccuracy(right, i ? i : null), dibelsMazeAdjusted(right, i ? i * 7 : null)],
      ...[dibelsLevel('orf', 'moy', right), dibelsLevel('maze', 'eoy', right / 4)],
    ]),
    bands: calc.classGradeDistribution(CID, STUDENTS).map(({ label, level, ids }) => [label, level, ids]),
    on: [...settings.competencies.map(({ id }) => ({ sectionId: id })), { groupId: 'f1' }].map(spreadOn),
    method: calc.describeCalcMethod(CID),
    example: paper(calc.calcMethodExample([2, 4, 3, 3, 10 / 3], settings.method, settings.decay, settings.recentLimit)),
    previews: [
      moves(calc.previewCalcMethodChange(CID, 'highest', 0.5, 2)),
      moves(calc.previewCoursesEqualChange(CID, !settings.coursesEqual)),
    ],
  };
}

export function newClass({ settings }, grades, viewed) {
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

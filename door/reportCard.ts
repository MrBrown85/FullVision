// What a student's printed report says of their grades, as of the report's last day and from returned grades only. Every
// figure and grade word is layer/grades', and a family reads all of it, so nothing private is here: that a level was changed
// by hand, and why, is left out.
import type { ReportCard, ReportCardRead, ReportCardState, ReportWork } from '../data-api/reportCard.ts';
import { cellOf } from '../layer/grades/cell.ts';
import type { Piece } from '../layer/grades/graded-class.ts';
import { gradeOn, groupForStudents, overallForStudents } from '../layer/grades/overall.ts';
import { isInTerm } from '../layer/grades/over-time.ts';
import { outOfFor } from '../layer/grades/piece.ts';
import { levelRead, pointsPercent } from '../layer/grades/scale.ts';
import { figure, percentText, pointsText, stepName, wordOf as anyWordOf } from '../layer/grades/words.ts';
import { printedStudentName } from '../shared/data-utilities.ts';
import { kept } from './changes.ts';
import { readToday } from './classObservations.ts';
import { readClassState } from './classes.ts';
import type { ClassId, CompetencyId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { headerOf } from './printGrades.ts';
import { reportGrades, termOf } from './reportGrades.ts';
import type { Reported, Standings } from './reportStandings.ts';
import { levelFor, rankedWork, standingsOf, wordOf } from './reportStandings.ts';

export type * from '../data-api/reportCard.ts';

type Row = ReturnType<ReturnType<typeof layer>['students']['list']>[number];
const studentOf = (classId: ClassId, studentId: StudentId): Row | undefined =>
  layer()
    .students.list(classId)
    .find(({ id }) => id === studentId);

function stateOf(classId: ClassId, studentId: StudentId): ReportCardState {
  const state = readClassState(classId);
  if (state === 'coming' || studentOf(classId, studentId)) return state;
  // A copy still being checked may be missing a student just added.
  return state === 'here' || state === 'offline' ? 'not found' : state;
}

function headerFor(classId: ClassId, student: Row | undefined, report: number): ReportCard['header'] {
  const { preferred = '', firstName = '', schoolNumber = '' } = student ?? {};
  return {
    ...headerOf(classId),
    preferredName: printedStudentName(student),
    firstName: printedStudentName(student, 'first'),
    calledPreferred: preferred || firstName,
    calledFirst: firstName || preferred,
    studentNumber: schoolNumber,
    term: termOf(classId, report),
    hasStudentPage: layer().things.read(classId, 'class', classId)?.studentPage ?? false,
  };
}

function competenciesOf(
  classId: ClassId,
  { grades, student }: Reported,
  standings: Standings,
): Pick<ReportCard, 'folders' | 'loose'> {
  const { things } = layer();
  const { style, foldersAsOne, folders } = grades.of;
  const levelOf = (name: string, level: number) => ({
    name,
    now: levelFor(grades, level),
    word: wordOf(grades, level),
    sortsBy: level > 0 ? (style === 'letter' ? level : levelRead(level)) : null,
    ranksBy: level > 0 ? (style === 'proficiency' ? levelRead(level) : level) : null,
  });
  const rows = things.list(classId, 'competency').map(({ id, name, heading, iCan: [first = ''] }) => ({
    id,
    ...levelOf(name || (heading ?? ''), grades.competency(student, id)),
    ...standings.of(id),
    iCan: first.trim(),
  }));
  const rowsIn = (folder: unknown) => {
    const ids = new Set<CompetencyId>(
      grades.of.competencies.filter(each => each.folder === folder).map(({ id }) => id),
    );
    return rows.filter(({ id }) => ids.has(id));
  };
  const named = things.list(classId, 'folder').map(({ id, name, isOne }) => {
    const level = grades.folder(student, id);
    const own = rowsIn(id);
    return {
      id,
      ...levelOf(name, level),
      ...standings.together(
        own.map(each => each.id),
        level,
      ),
      countsAsOne: foldersAsOne && isOne && folders.some(each => each.id === id),
      competencies: own,
    };
  });
  return { folders: named.filter(({ competencies }) => competencies.length), loose: rowsIn(null) };
}

/** Only those with work so far. */
const categoriesOf = (classId: ClassId, { grades, student }: Reported): ReportCard['categories'] =>
  layer()
    .things.list(classId, 'category')
    .flatMap(({ id, name, weight, counting }) => {
      const work = grades.work.filter(({ category }) => category === id);
      if (!work.length) return [];
      return [{ id, name, weight, grade: groupForStudents(grades, gradeOn(grades, student, work, counting)) }];
    });

type Mark = Pick<ReportWork, 'score' | 'outOf' | 'percent' | 'word'>;
const NO_MARK: Mark = { score: '', outOf: '', percent: '', word: '' };

function markOf({ grades, student }: Reported, piece: Piece): Mark {
  const { style } = grades.of;
  const cell = cellOf(grades, student, piece);
  switch (cell.kind) {
    case 'complete':
    case 'incomplete':
      return { ...NO_MARK, score: cell.kind === 'complete' ? 'Complete' : 'Incomplete' };
    case 'points': {
      const total = outOfFor(piece, grades.mark(student, piece));
      return {
        score: pointsText(cell.points),
        outOf: pointsText(total),
        percent: style === 'proficiency' ? '' : percentText(pointsPercent(cell.points, total)),
        word: style === 'letter' ? anyWordOf(cell.level) : '',
      };
    }
    case 'level': {
      const percent = percentText(cell.percent);
      return style === 'letter'
        ? { score: figure(cell.value), outOf: '4', percent, word: anyWordOf(cell.value) }
        : { ...NO_MARK, score: stepName(cell.value), percent: style === 'both' ? percent : '' };
    }
    case 'none':
    case 'missing':
    case 'excused':
      return NO_MARK;
  }
}

function workOf(classId: ClassId, of: Reported, today: string): Pick<ReportCard, 'work' | 'benchmarks'> {
  const { grades, student, report } = of;
  const term = grades.of.terms.find(({ number }) => number === report);
  const nameOf = (piece: Piece): ReportCard['benchmarks'][number] => ({
    id: piece.id,
    title: layer().work.read(classId, piece.id)?.title ?? '',
    day: piece.date,
    isThisTerm: !term || isInTerm(piece, term),
  });
  const work = grades.work
    .filter(({ scoring }) => scoring !== 'reading')
    .map((piece): ReportWork => {
      const { kind } = cellOf(grades, student, piece);
      return {
        ...nameOf(piece),
        categoryId: piece.category,
        isAssessed: kind !== 'none',
        status: kind === 'missing' || kind === 'excused' ? kind : null,
        isLate: grades.mark(student, piece).status === 'late',
        ...markOf(of, piece),
      };
    });
  return {
    work: work
      .filter(({ isAssessed, day }) => isAssessed || day <= today)
      .sort((one, other) => one.day.localeCompare(other.day) || one.title.localeCompare(other.title)),
    // In the class's own order, as its list has them.
    benchmarks: layer()
      .work.list(classId)
      .flatMap(({ id }) => grades.work.find(piece => piece.id === id && piece.scoring === 'reading') ?? [])
      .map(nameOf),
  };
}

/** `today`: work falls due, and IE turns to F, at midnight with nothing saved. */
const readCard = kept((classId: ClassId, studentId: StudentId, report: string, today: string): ReportCard | null => {
  const grades = reportGrades(classId, Number(report));
  if (!grades) return null;
  const { reports } = layer();
  const basisOf = (number: number) => reports.read(classId, { student: studentId, report: number }).basis;
  const of: Reported = { grades, student: studentId, report: termOf(classId, Number(report))?.number ?? null, basisOf };
  const { style } = grades.of;
  const courseGrade = overallForStudents(grades, studentId, basisOf(Number(report))).text;
  const standings = standingsOf(of);
  return {
    gradingStyle: style,
    header: headerFor(classId, studentOf(classId, studentId), Number(report)),
    courseGrade,
    overall: style === 'proficiency' ? levelFor(grades, grades.overall(studentId)) : courseGrade,
    overallBefore: standings.overall,
    beforeTitle: standings.beforeTitle,
    focus: standings.focus,
    bestFirst: rankedWork(of, 'best'),
    lowestFirst: rankedWork(of, 'lowest'),
    categories: categoriesOf(classId, of),
    ...competenciesOf(classId, of, standings),
    ...workOf(classId, of, today),
    today,
  };
});

const readKept = kept(
  (classId: ClassId, studentId: StudentId, report: string, state: ReportCardState, today: string): ReportCardRead => ({
    state,
    card: studentOf(classId, studentId) ? readCard(classId, studentId, report, today) : null,
  }),
);

/** `report`: its number, the same as its term's. A class with no terms reads the year so far. */
export const readReportCard = (classId: ClassId, studentId: StudentId, report: number): ReportCardRead =>
  readKept(classId, studentId, String(report), stateOf(classId, studentId), readToday(classId));

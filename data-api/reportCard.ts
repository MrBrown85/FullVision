// What a student's printed report says of their grades, as of the report's last day and from returned grades only. Every
// figure and grade word is layer/grades', and a family reads all of it, so nothing private is here: that a level was changed
// by hand, and why, is left out.
import { cellOf } from '../layer/grades/cell.ts';
import type { Piece } from '../layer/grades/graded-class.ts';
import { gradeOn, groupForStudents, overallForStudents } from '../layer/grades/overall.ts';
import { isInTerm } from '../layer/grades/over-time.ts';
import { outOfFor } from '../layer/grades/piece.ts';
import { levelRead, pointsPercent } from '../layer/grades/scale.ts';
import { figure, percentText, pointsText, stepName, wordOf as anyWordOf } from '../layer/grades/words.ts';
import { printedStudentName } from '../shared/names-and-dates.ts';
import { kept } from './changes.ts';
import { readToday } from './classObservations.ts';
import type { GradingStyle, Term } from './classes.ts';
import { readClassState } from './classes.ts';
import type { ClassId, CompetencyId, StudentId, AssessmentId, CategoryId, FolderId } from './ids.ts';
import { layer } from './parts.ts';
import { headerOf } from './printGrades.ts';
import { reportGrades, termOf } from './reportGrades.ts';
import type { Reported, Standings, CompetencyWork, Earlier, ReportFocus } from './reportStandings.ts';
import { levelFor, rankedWork, standingsOf, wordOf } from './reportStandings.ts';

interface ReportHeader {
  /** '' unless the class's terms are that school's own. */
  readonly school: string;
  readonly className: string;
  /** "Block A". */
  readonly block: string;
  readonly teacher: string;
  readonly preferredName: string;
  readonly firstName: string;
  /** Without the last name, for a line said to or of the student: "Ava". */
  readonly calledPreferred: string;
  readonly calledFirst: string;
  readonly studentNumber: string;
  /** The report's own term. Null in a class with none. */
  readonly term: Term | null;
  readonly hasStudentPage: boolean;
}

/** A level as the class prints it. */
interface ReportLevel extends Earlier {
  readonly name: string;
  /** "Proficient", "Proficient · 80%" or "80%". '' with no evidence. */
  readonly now: string;
  /** `now` as its word alone. A Letter class prints it only with its Proficiency Word on. */
  readonly word: string;
  /** For Lowest First, never to print: it goes by what is printed, so a word's is the whole level. Null with no evidence. */
  readonly sortsBy: number | null;
  /** For naming the highest and lowest, never to print: the level itself where a percent prints, else as `sortsBy`. */
  readonly ranksBy: number | null;
}

export interface ReportCompetency extends ReportLevel, CompetencyWork {
  readonly id: CompetencyId;
  /** Its first I Can statement, '' for none. */
  readonly iCan: string;
}

export interface ReportFolder extends ReportLevel {
  readonly id: FolderId;
  /** The grade counts it as one competency. */
  readonly countsAsOne: boolean;
  readonly competencies: readonly ReportCompetency[];
}

interface ReportCategory {
  readonly id: CategoryId;
  readonly name: string;
  readonly weight: number;
  /** For the year so far, whatever the report lists. '' when the student has none. */
  readonly grade: string;
}

export type ReportWorkStatus = 'missing' | 'excused';

/** What a line says of a piece besides its mark. */
export interface NamedWork {
  readonly id: AssessmentId;
  readonly title: string;
  /** YYYY-MM-DD, '' when undated. */
  readonly day: string;
  readonly isThisTerm: boolean;
}

export interface ReportWork extends NamedWork {
  readonly categoryId: CategoryId | null;
  /** False for work with no mark yet. */
  readonly isAssessed: boolean;
  readonly status: ReportWorkStatus | null;
  readonly isLate: boolean;
  /** "Developing +", "17", "Complete", or in a Letter class a level's "3.2". */
  readonly score: string;
  /** "20". A Letter class's level is out of "4". */
  readonly outOf: string;
  /** '' in a Proficiency class, which prints none. */
  readonly percent: string;
  /** "Proficient": a Letter class's Proficiency Word, for a level or points. '' in any other. */
  readonly word: string;
}

export interface ReportCard {
  readonly gradingStyle: GradingStyle;
  readonly header: ReportHeader;
  /** "Proficient", "B 82%" or "Proficient · B 82%", with IE or No Letter Grade where this report says so. '' for none. */
  readonly courseGrade: string;
  /** The competencies table's own Overall: its competencies together in a Proficiency class, the course grade in any other. */
  readonly overall: string;
  readonly overallBefore: Earlier;
  /** What the earlier level is from: "Report 1", or "Start of Term". */
  readonly beforeTitle: string;
  /** Null when no competency has a level. */
  readonly focus: ReportFocus | null;
  /** The work with a level, in the order Strongest Now names it, and the order Next Focus does. */
  readonly bestFirst: readonly AssessmentId[];
  readonly lowestFirst: readonly AssessmentId[];
  /** Only those with work so far, in the class's order. */
  readonly categories: readonly ReportCategory[];
  /** Only folders with something in them. */
  readonly folders: readonly ReportFolder[];
  /** The competencies in no folder. */
  readonly loose: readonly ReportCompetency[];
  /** Oldest first, undated before it. Work not marked and not yet due is left out. */
  readonly work: readonly ReportWork[];
  /** The DIBELS benchmarks, which only Progress in One Area and Next Steps name, beside the competencies they score. */
  readonly benchmarks: readonly NamedWork[];
  /** The day it is read, where the class is. */
  readonly today: string;
}

/** The class's own (`ClassState`, data-api/classes.ts), or why it has no such report. not found: no such student, said only once the class is known. */
export type ReportCardState = 'coming' | 'here' | 'unchecked' | 'offline' | 'failed' | 'not found';

export interface ReportCardRead {
  readonly state: ReportCardState;
  /** Here whenever the class's grades are, the copy saved on this device included, as today. Null in any other, so nothing
   * can be printed of a class that hasn't loaded. */
  readonly card: ReportCard | null;
}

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

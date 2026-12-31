// The whole Grader in one read, for the web and the Mac: whose grade is open, every card, button, word and spoken label, and
// the grade at the foot. What a press or a key does is act.ts and keys.ts.
import type { Assessment } from '../../../data-api/assessments.ts';
import { printName, readAssessment } from '../../../data-api/assessments.ts';
import { hasQuiz, hidesChecklists, readCountsAs, readLevelWords, readScoreBox } from '../../../data-api/grading.ts';
import type { ScoreBox } from '../../../data-api/grading.ts';
import type { GradeUnit } from '../../../data-api/groups.ts';
import type { Marking } from '../../../data-api/marking.ts';
import { readBoxes, readMarked, readMarking } from '../../../data-api/marking.ts';
import type { Student } from '../../../data-api/students.ts';
import type { Cell, Mark, Status } from '../../../data-api/marks.ts';
import { lookForReadings, readReadings } from '../../../data-api/readings.ts';
import { readReturnLists, readReturnState, readToReturn, returnWords } from '../../../data-api/returns.ts';
import type { ReportNote } from '../../../data-api/reflection.ts';
import { readReflection, readReportNote } from '../../../data-api/reflection.ts';
import { mayRevise, readRevision } from '../../../data-api/revisions.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import { SAVES_AFTER } from './act.ts';
import type { GraderBenchmark } from './benchmark.ts';
import { benchmarkOf } from './benchmark.ts';
import type { GraderGrade } from './grade.ts';
import { GRADE_DOOR, gradeOf } from './grade.ts';
import type { GraderGroup } from './group.ts';
import { goesTo, GROUP_DOOR, groupOf, separateFrom } from './group.ts';
import { boxesOn, rowCard } from './members.ts';
import type { GraderCard } from './cards.ts';
import { cardsOf, hasLevelWords } from './cards.ts';
import { LABELS } from './labels.ts';
import type { GraderPrinted } from './printed.ts';
import { PRINT_DOOR, printedOf } from './printed.ts';
import type { GraderPlace, GraderStep } from './queue.ts';
import { endsOn, openUnit, worksOwner } from './queue.ts';
import type { GraderRevision } from './revision.ts';
import { revisionOf } from './revision.ts';
import type { GraderReflection } from './reflection.ts';
import { reflectionOf } from './reflection.ts';
import type { GraderReturning } from './returning.ts';
import { returningOf } from './returning.ts';
import type { GraderShow } from './show.ts';
import { countShown, showOf, stepsShown } from './show.ts';
import type { WorkShown } from './workShown.ts';
import { NO_WORK, WORK_DOOR, workOf } from './workShown.ts';

const DOOR = {
  ...WORK_DOOR,
  ...GROUP_DOOR,
  ...GRADE_DOOR,
  ...PRINT_DOOR,
  mayRevise,
  hasQuiz,
  hidesChecklists,
  lookForReadings,
  readAssessment,
  readCountsAs,
  readLevelWords,
  readBoxes,
  readMarked,
  readMarking,
  readReadings,
  readReflection,
  readReportNote,
  readReturnLists,
  readReturnState,
  readRevision,
  readScoreBox,
  readToReturn,
  returnWords,
};
export type GraderReads = typeof DOOR;

interface GraderBar {
  /** "Teddy Okafor", or "Group 1". */
  readonly name: string;
  /** Under a group's name, the students this grade goes to. Empty for one student. */
  readonly goesTo: readonly string[];
  /** "3 of 27", beside the name and said with it. The name is cut before it is. '' for the only one. */
  readonly count: string;
  /** The assessment's, which names the window too. */
  readonly title: string;
  /** Under the title. '' in a class with no course %. */
  readonly countsAs: string;
  readonly needsCategory: boolean;
  /** After the name. Null until the student's rubric is printed. */
  readonly printed: GraderPrinted | null;
  readonly previous: GraderStep;
  readonly next: GraderStep;
  /** Done is grey, not blue, while a Return waits: only one button is blue. */
  readonly isDoneGrey: boolean;
}

interface StatusButton {
  readonly status: Status;
  readonly label: string;
  readonly isOn: boolean;
}

interface GraderScore extends ScoreBox {
  readonly spoken: string;
}

interface GraderComment {
  readonly placeholder: string;
  readonly text: string;
  /** How long after the last key it saves, in milliseconds. It saves when it is left too. */
  readonly savesAfter: number;
}

type MarkOn = 'complete' | 'incomplete' | 'neither';

/** Print. The web opens its own box on the student; `page` and `asks` are today's page, for the Mac's link. */
interface GraderPrint {
  /** "Print Rubrics" or "Print Scores". */
  readonly label: string;
  /** Its page, and what its address asks for. */
  readonly page: string;
  readonly asks: Readonly<Record<string, string>>;
}

export interface GraderShown extends WorkShown {
  /** Whose mark is on the page. Everything here is saved for it: a group's goes to every member still with it. */
  readonly cell: Cell;
  /** Whose work is beside it. In a group it can be another member's than `cell`: their pictures and writing open under
      this one, and nothing is saved for it. */
  readonly workCell: Cell;
  /** Whose cell the page behind goes back to when it closes. */
  readonly endsOn: StudentId;
  readonly kind: 'standard' | 'advanced' | 'singlePoint' | 'competencies' | 'points' | 'complete' | 'dibels';
  readonly bar: GraderBar;
  /** Null where there is no Show. */
  readonly show: GraderShow | null;
  /** Over the cards: the rubric's name, or Competencies. '' on work with neither. */
  readonly heading: string;
  /** Why it can't be graded here, said in place of the grading. '' when it can. */
  readonly notHere: string;
  /** Over the grading of a quiz. The web has its line to the answers there, on the Quizzes page. The Mac, which has no such
      page yet, says this: a quiz's answers are not on this page. '' for nothing. The screen asks
      lookForQuizzes as it opens, and again whenever the class's data has changed. */
  readonly note: string;
  /** None for a group. */
  readonly statuses: readonly StatusButton[];
  /** Missing or Excused: the grading is grey and takes nothing. The Overall Comment stays open. */
  readonly isLocked: boolean;
  /** Some of the class is graded in pairs or groups, whose members are listed: theirs is a taller page than one student's. */
  readonly hasGroups: boolean;
  /** For work marked with levels. */
  readonly cards: readonly GraderCard[];
  readonly checklistsOpen: boolean;
  /** On a rubric narrower than this, a checklist's boxes are full-width rows and a level with none is left out. */
  readonly checklistWidth: number;
  /** Each level's words under it. whenWide: on a rubric levelWordsWidth or wider. */
  readonly levelWords: 'always' | 'whenWide' | 'never';
  readonly levelWordsWidth: number;
  /** Whether ⋯ has Level Words. */
  readonly offersLevelWords: boolean;
  readonly score: GraderScore | null;
  /** The Score box takes the keyboard, its score selected, when the Grader opens and after every step. After a step from
      a card, the card with the same rowId takes it. */
  readonly startsOnScore: boolean;
  /** On Complete/Incomplete work: which is on. */
  readonly complete: MarkOn | null;
  /** Under the cards of a group: its students. Null for one student. */
  readonly group: GraderGroup | null;
  /** Over the cards of one graded separately from their group, with Back to Group Grade. '' for anyone else. */
  readonly separateFrom: string;
  readonly benchmark: GraderBenchmark | null;
  /** Null on a reading benchmark, which has none. */
  readonly comment: GraderComment | null;
  /** Null on a reading benchmark, whose foot is benchmark.foot. */
  readonly grade: GraderGrade | null;
  /** The rest of the foot's row. Null where there is nothing to return: students see each save, or there is only a status. */
  readonly returning: GraderReturning | null;
  /** Return for Revision can be asked for. */
  readonly mayRevise: boolean;
  /** Over the cards: another try that has come in. Null for none. */
  readonly revision: GraderRevision | null;
  /** Over them too: what the student said of the feedback, or each member of a group. */
  readonly reflections: readonly GraderReflection[];
  /** Under them. It saves when it is left (reportNoteLeft). */
  readonly reportNote: ReportNote | null;
  /** In ⋯. Null on a reading benchmark. */
  readonly print: GraderPrint | null;
}

const WIDTHS = { checklistWidth: 640, levelWordsWidth: 560 } as const;

const STATUSES = [
  { status: 'missing', label: LABELS.missing },
  { status: 'excused', label: LABELS.excused },
  { status: 'late', label: LABELS.late },
] as const;

function barOf(
  place: GraderPlace,
  unit: GradeUnit,
  piece: Assessment,
  students: readonly Student[],
  door: GraderReads,
): Omit<GraderBar, 'isDoneGrey'> {
  const [previous, next] = stepsShown(place, door);
  const cell = { classId: place.classId, studentId: unit.studentId, assessmentId: piece.id };
  return {
    name: unit.group || (students.find(({ id }) => id === unit.studentId)?.name ?? ''),
    goesTo: goesTo(cell, unit, students, door),
    count: countShown(place, door),
    title: piece.title || LABELS.untitled,
    countsAs: door.readCountsAs(place.classId, piece.id),
    printed: printedOf(cell, unit, door),
    needsCategory: piece.needsCategory && piece.scoring !== 'dibels',
    previous,
    next,
  };
}

const WORDS_SHOWN = { auto: 'whenWide', show: 'always', hide: 'never' } as const;

/** Whose grade is open, and the place it is at. */
interface Open {
  readonly place: GraderPlace;
  readonly cell: Cell;
  readonly unit: GradeUnit;
  readonly students: readonly Student[];
  readonly student: Student;
}

/** On group work graded two ways each row says whose it is. */
function cardsFor({ place, cell, unit, students, student }: Open, marking: Marking, mark: Mark, door: GraderReads) {
  const { classId, studentId, assessmentId } = cell;
  const rows = unit.group ? door.readRowsApart(classId, assessmentId) : null;
  const shownId = worksOwner(place, unit);
  if (rows) return marking.rows.map(row => rowCard({ cell, unit, rows, marking, students, shownId }, row, door));
  const marked = boxesOn(cell, door);
  // Beside a recording sent again, but not the first one looked back at.
  const isOutlined = !place.isFirst && Boolean(door.readRecording(classId, studentId, assessmentId)?.first);
  const revision = door.readRevision(classId, studentId, assessmentId);
  return cardsOf(marking, mark, marked, student.shortName, revision, isOutlined);
}

/** The part that differs from one kind of work to the next. */
function gradingOf(open: Open, piece: Assessment, mark: Mark, door: GraderReads) {
  const { classId, studentId, assessmentId } = open.cell;
  const words = { levelWords: 'never', offersLevelWords: false } as const;
  const none = { heading: '', cards: [], ...words, score: null, complete: null, benchmark: null } as const;
  if (piece.scoring === 'points') {
    const box = door.readScoreBox(classId, studentId, assessmentId);
    return { ...none, kind: 'points', score: { ...box, spoken: `${LABELS.score}, out of ${box.outOf}` } } as const;
  }
  if (piece.scoring === 'complete') {
    const complete = mark.complete === null ? 'neither' : mark.complete ? 'complete' : 'incomplete';
    return { ...none, kind: 'complete', complete } as const;
  }
  if (piece.scoring === 'dibels') {
    door.lookForReadings(classId);
    const benchmark = benchmarkOf(door.readReadings(classId, studentId, assessmentId));
    return { ...none, kind: 'dibels', benchmark } as const;
  }
  const marking = door.readMarking(classId, assessmentId);
  if (!marking) return { ...none, kind: 'competencies' } as const;
  const offersLevelWords = hasLevelWords(marking);
  return {
    ...none,
    kind: marking.kind,
    heading: marking.kind === 'competencies' ? LABELS.competencies : marking.name || LABELS.rubric,
    cards: cardsFor(open, marking, mark, door),
    offersLevelWords,
    levelWords: offersLevelWords ? WORDS_SHOWN[door.readLevelWords()] : 'never',
  } as const;
}

function printOf({ classId, studentId, assessmentId }: Cell, { scoring }: Assessment): GraderPrint | null {
  const label = printName(scoring);
  const asks = { course: classId, student: studentId, print: assessmentId };
  return label ? { label, page: '/assignments', asks } : null;
}

const nameIn = (students: readonly Student[], id: StudentId): string =>
  students.find(student => student.id === id)?.shortName ?? '';

/** What stands with the student: the foot's Return, another try, and what they said of the feedback. */
function standsOf(cell: Cell, unit: GradeUnit, students: readonly Student[], door: GraderReads) {
  const { classId, studentId, assessmentId } = cell;
  const name = nameIn(students, studentId);
  const ids = [classId, studentId, assessmentId] as const;
  const revision = unit.group ? null : door.readRevision(...ids);
  const isByGroup = unit.group !== '' && Boolean(door.readRecording(...ids)?.parts.length);
  const standing = { state: door.readReturnState(...ids), revision, mayRevise: door.mayRevise(...ids) };
  return {
    returning: returningOf(standing, unit.group || name, isByGroup ? unit.members.length : 0),
    mayRevise: standing.mayRevise,
    revision: revisionOf(revision, name),
    reflections: unit.members.flatMap(
      id =>
        reflectionOf(
          { ...cell, studentId: id },
          door.readReflection(classId, id, assessmentId),
          nameIn(students, id),
        ) ?? [],
    ),
    reportNote: door.readReportNote(...ids),
  };
}

/** Where a piece can't be graded here. */
const NOT_HERE = { mayRevise: false, returning: null, revision: null, reflections: [], reportNote: null } as const;

/** Null once the assessment, the student or the group is gone, which closes it. */
export function readGrader(place: GraderPlace, door: GraderReads = DOOR): GraderShown | null {
  const { classId, assessmentId } = place;
  const piece = door.readAssessment(classId, assessmentId);
  const unit = openUnit(place, door);
  const students = door.readStudents(classId, 'lastName');
  const student = students.find(({ id }) => id === unit?.studentId);
  if (!piece || !unit || !student) return null;
  const cell = { classId, assessmentId, studentId: unit.studentId };
  const workCell = { ...cell, studentId: worksOwner(place, unit) };
  const mark = door.readMark(cell);
  const isBenchmark = piece.scoring === 'dibels';
  const notHere = unit.group && door.readRowsApart(classId, assessmentId)?.isUnknown ? LABELS.rowsUnknown : '';
  const group = notHere ? null : groupOf(cell, unit, students, door);
  const isSplit = unit.group !== '' && door.readRowsApart(classId, assessmentId) !== null;
  const stands = notHere ? NOT_HERE : standsOf(cell, unit, students, door);
  const statuses = unit.group ? [] : STATUSES.filter(({ status }) => !isBenchmark || status !== 'late');
  return {
    cell,
    workCell,
    endsOn: endsOn(place, unit),
    bar: { ...barOf(place, unit, piece, students, door), isDoneGrey: stands.returning?.button?.isMain === true },
    show: showOf(place, door),
    ...(isBenchmark || notHere ? NO_WORK : workOf(place, workCell, unit, students, door)),
    notHere,
    note: door.hasQuiz(classId, assessmentId) ? LABELS.quizAnswers : '',
    statuses: statuses.map(each => ({ ...each, isOn: each.status === mark.status })),
    isLocked: mark.locked,
    hasGroups: piece.together !== null,
    checklistsOpen: !door.hidesChecklists(),
    ...WIDTHS,
    startsOnScore: piece.scoring === 'points' && !mark.locked,
    ...gradingOf({ place, cell, unit, students, student }, piece, mark, door),
    comment: isBenchmark
      ? null
      : {
          placeholder: `Add an overall comment for ${unit.group || student.shortName}`,
          text: door.readBoxes(classId, unit.studentId, assessmentId).comment,
          savesAfter: SAVES_AFTER,
        },
    // Each student of a group graded two ways has their own, in the list.
    grade: isBenchmark || isSplit ? null : gradeOf(cell, mark, door),
    group,
    separateFrom: separateFrom(door.readGroupOf(classId, unit.studentId, assessmentId), unit.studentId),
    ...stands,
    print: printOf(cell, piece),
    ...(notHere && { cards: [], comment: null, grade: null }),
  };
}

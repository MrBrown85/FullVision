// The whole Grader in one read, for the web and the Mac: whose grade is open, every card, button, word and spoken label, and
// the grade at the foot. What a press or a key does is act.ts and keys.ts.
import type { Assessment } from '../../../data-api/assessments.ts';
import { printName, readAssessment } from '../../../data-api/assessments.ts';
import {
  hasQuiz,
  hidesChecklists,
  readCountsAs,
  readGiven,
  readLevelWords,
  readScoreBox,
} from '../../../data-api/grading.ts';
import type { ScoreBox } from '../../../data-api/grading.ts';
import type { GradeUnit } from '../../../data-api/groups.ts';
import type { UnsubmitAsk } from '../../../data-api/handIn.ts';
import { readPaperLevels, readSamePhoto, readUnsubmit } from '../../../data-api/handIn.ts';
import { hasRowsApart, readGradeUnits } from '../../../data-api/groups.ts';
import { readMarked, readMarking } from '../../../data-api/marking.ts';
import type { Cell, Mark, Status } from '../../../data-api/marks.ts';
import { readMark } from '../../../data-api/marks.ts';
import { lookForReadings, readReadings } from '../../../data-api/readings.ts';
import { readReturnLists, readReturnState, readToReturn, returnWords } from '../../../data-api/returns.ts';
import { mayRevise, readRevision } from '../../../data-api/revisions.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import { readStudents } from '../../../data-api/students.ts';
import { didWorkFail, readStudentWork, whatIsIn } from '../../../data-api/studentWork.ts';
import type { GraderBenchmark } from './benchmark.ts';
import { benchmarkOf } from './benchmark.ts';
import type { GraderCard } from './cards.ts';
import { cardsOf, hasLevelWords } from './cards.ts';
import { LABELS } from './labels.ts';
import type { GraderPlace, GraderStep } from './queue.ts';
import { endsOn, openUnit, studentsOf, worksOwner } from './queue.ts';
import type { GraderRevision } from './revision.ts';
import { revisionOf } from './revision.ts';
import type { GraderReturning } from './returning.ts';
import { returningOf } from './returning.ts';
import type { GraderShow } from './show.ts';
import { countShown, showOf, stepsShown } from './show.ts';
import type { GraderWorkSide } from './studentWork.ts';
import { workSideOf } from './studentWork.ts';

const DOOR = {
  didWorkFail,
  mayRevise,
  hasQuiz,
  hasRowsApart,
  hidesChecklists,
  lookForReadings,
  readAssessment,
  readCountsAs,
  readGiven,
  readGradeUnits,
  readLevelWords,
  readMark,
  readMarked,
  readMarking,
  readPaperLevels,
  readReadings,
  readReturnLists,
  readReturnState,
  readRevision,
  readSamePhoto,
  readScoreBox,
  readStudents,
  readStudentWork,
  readToReturn,
  readUnsubmit,
  returnWords,
  whatIsIn,
};
export type GraderReads = typeof DOOR;

interface GraderBar {
  /** "Teddy Okafor", or "Group 1". */
  readonly name: string;
  /** "3 of 27", beside the name and said with it. The name is cut before it is. '' for the only one. */
  readonly count: string;
  /** The assessment's, which names the window too. */
  readonly title: string;
  /** Under the title. '' in a class with no course %. */
  readonly countsAs: string;
  readonly needsCategory: boolean;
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

/** The grade at the foot. */
interface GraderGrade {
  /** "Developing (1.7)", "Excused · 7 of 10", "Not Graded". */
  readonly words: string;
  /** level: the colour of `level`. ink: points. muted: nothing given, or Excused. */
  readonly tone: 'level' | 'ink' | 'muted';
  readonly level: number;
}

/** Print, in today's FullVision. */
export interface GraderPrint {
  /** "Print Rubrics" or "Print Scores". */
  readonly label: string;
  /** Its page, and what its address asks for. */
  readonly page: string;
  readonly asks: Readonly<Record<string, string>>;
}

export interface GraderShown {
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
  /** Null where there is no work to show beside the grading. The screen asks lookForHandIns once. */
  readonly work: GraderWorkSide | null;
  /** Said over the grading, with Try Again, where there is no such side and work may be in all the same. '' for nothing. */
  readonly workFailed: string;
  /** With no such side, said where the page keeps its room: it opened before the class's list came. '' until that is here. */
  readonly noWork: string;
  /** Over the cards: the rubric's name, or Competencies. '' on work with neither. */
  readonly heading: string;
  /** Why it can't be graded here, said in place of the grading. '' when it can. */
  readonly notHere: string;
  /** Said over the grading: a quiz's answers are not on this page. '' for nothing. The screen asks
      lookForQuizzes as it opens, and again whenever the class's data has changed. */
  readonly note: string;
  /** None for a group. */
  readonly statuses: readonly StatusButton[];
  /** Missing or Excused: the grading is grey and takes nothing. The Overall Comment stays open. */
  readonly isLocked: boolean;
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
  readonly benchmark: GraderBenchmark | null;
  /** Null on a reading benchmark, which has none. */
  readonly comment: GraderComment | null;
  /** Null on a reading benchmark, whose foot is benchmark.foot. */
  readonly grade: GraderGrade | null;
  /** The rest of the foot's row. Null where there is nothing to return: students see each save, or there is only a status. */
  readonly returning: GraderReturning | null;
  /** Over the cards: another try that has come in. Null for none. */
  readonly revision: GraderRevision | null;
  /** In ⋯: what it asks, before `unsubmitted`. Null where there is no work of one student's own to put back. */
  readonly unsubmit: UnsubmitAsk | null;
  /** In ⋯. Null on a reading benchmark. */
  readonly print: GraderPrint | null;
}

const SAVES_AFTER = 800;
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
  name: string,
  door: GraderReads,
): Omit<GraderBar, 'isDoneGrey'> {
  const [previous, next] = stepsShown(place, door);
  return {
    name: unit.group || name,
    count: countShown(place, door),
    title: piece.title || LABELS.untitled,
    countsAs: door.readCountsAs(place.classId, piece.id),
    needsCategory: piece.needsCategory && piece.scoring !== 'dibels',
    previous,
    next,
  };
}

function gradeOf({ classId, studentId, assessmentId }: Cell, { status }: Mark, door: GraderReads): GraderGrade {
  const given = door.readGiven(classId, studentId, assessmentId);
  if (status === 'missing' || status === 'excused') {
    const word = LABELS[status];
    const tone = status === 'missing' ? 'level' : 'muted';
    return { words: given ? `${word} · ${given.words}` : word, tone, level: status === 'missing' ? 1 : 0 };
  }
  if (!given) return { words: LABELS.notGraded, tone: 'muted', level: 0 };
  return { words: given.words, tone: given.kind === 'points' ? 'ink' : 'level', level: given.level };
}

const WORDS_SHOWN = { auto: 'whenWide', show: 'always', hide: 'never' } as const;

/** The part that differs from one kind of work to the next. */
function gradingOf(cell: Cell, piece: Assessment, mark: Mark, firstName: string, door: GraderReads) {
  const { classId, studentId, assessmentId } = cell;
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
    cards: cardsOf(
      marking,
      mark,
      door.readMarked(classId, studentId, assessmentId),
      firstName,
      door.readRevision(classId, studentId, assessmentId),
    ),
    offersLevelWords,
    levelWords: offersLevelWords ? WORDS_SHOWN[door.readLevelWords()] : 'never',
  } as const;
}

function printOf({ classId, studentId, assessmentId }: Cell, { scoring }: Assessment): GraderPrint | null {
  const label = printName(scoring);
  const asks = { course: classId, student: studentId, print: assessmentId };
  return label ? { label, page: '/assignments', asks } : null;
}

/** A recording or a link of anyone in the group is not nothing. */
function noWorkOf(each: readonly ReturnType<GraderReads['whatIsIn']>[]): string {
  if (each.includes('unknown')) return '';
  return each.includes('recording') ? LABELS.mayBeOther : LABELS.nothingIn;
}

/** The work's side, with its own student's status, and what is said when work that takes none here may have some in. */
function workOf(place: GraderPlace, cell: Cell, unit: GradeUnit, students: readonly Student[], door: GraderReads) {
  const { classId, assessmentId, studentId } = cell;
  const work = door.readStudentWork(classId, studentId, assessmentId);
  if (!work) {
    const workFailed = door.didWorkFail(classId) ? LABELS.workFailed : '';
    const each = unit.members.map(id => door.whatIsIn({ ...cell, studentId: id }));
    return { work, workFailed, noWork: noWorkOf(each), unsubmit: null };
  }
  const isIn = (id: StudentId) => {
    const theirs = door.readStudentWork(classId, id, assessmentId);
    return theirs !== null && (theirs.sent !== null || theirs.isOtherIn);
  };
  const isInGroup = unit.members.length > 1;
  const each = isInGroup && !work.isTogether ? unit.members : [];
  const whose = {
    students,
    isInGroup,
    each,
    areOthersIn: each.some(id => id !== studentId && isIn(id)),
    addFor: (work.isTogether && unit.group) || (students.find(({ id }) => id === studentId)?.shortName ?? ''),
    // A level here is the whole group's.
    paperLevels: each.length ? [] : door.readPaperLevels(classId, studentId, assessmentId),
    samePhotos: work.sent ? door.readSamePhoto(classId, studentId, assessmentId, studentsOf(place, door)) : [],
  };
  return {
    work: workSideOf(work, door.readMark(cell).status, whose, place.isFirst),
    workFailed: '',
    noWork: '',
    unsubmit: work.sent && !place.isFirst ? door.readUnsubmit(classId, studentId, assessmentId) : null,
  };
}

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
  const notHere = door.hasRowsApart(classId, assessmentId) ? LABELS.rowsApart : '';
  const revision = unit.group ? null : door.readRevision(classId, unit.studentId, assessmentId);
  const standing = {
    state: door.readReturnState(classId, unit.studentId, assessmentId),
    revision,
    mayRevise: door.mayRevise(classId, unit.studentId, assessmentId),
  };
  const returning = notHere ? null : returningOf(standing, unit.group || student.shortName);
  const statuses = unit.group ? [] : STATUSES.filter(({ status }) => !isBenchmark || status !== 'late');
  return {
    cell,
    workCell,
    endsOn: endsOn(place, unit),
    bar: { ...barOf(place, unit, piece, student.name, door), isDoneGrey: returning?.button?.isMain === true },
    show: showOf(place, door),
    ...workOf(place, workCell, unit, students, door),
    notHere,
    note: door.hasQuiz(classId, assessmentId) ? LABELS.quizAnswers : '',
    statuses: statuses.map(each => ({ ...each, isOn: each.status === mark.status })),
    isLocked: mark.locked,
    checklistsOpen: !door.hidesChecklists(),
    ...WIDTHS,
    startsOnScore: piece.scoring === 'points' && !mark.locked,
    ...gradingOf(cell, piece, mark, student.shortName, door),
    comment: isBenchmark
      ? null
      : {
          placeholder: `Add an overall comment for ${unit.group || student.shortName}`,
          text: mark.comment,
          savesAfter: SAVES_AFTER,
        },
    grade: isBenchmark ? null : gradeOf(cell, mark, door),
    returning,
    revision: revisionOf(revision, student.shortName),
    print: printOf(cell, piece),
    ...(isBenchmark && { workFailed: '' }),
    ...(notHere && { work: null, unsubmit: null, workFailed: '', noWork: '', cards: [], comment: null, grade: null }),
  };
}

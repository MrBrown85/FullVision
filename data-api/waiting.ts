// What is waiting for the teacher in a class whose students have a page: work to grade, grades to return, and questions.
import { formatShortDate } from '../shared/names-and-dates.ts';
import { readAssessments } from './assessments.ts';
import { kept, keptForStudent } from './changes.ts';
import { dayOfMoment } from './classClock.ts';
import { readGradeUnits } from './groups.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import type { Cell } from './marks.ts';
import { layer } from './parts.ts';
import { isLocked } from './pressed.ts';
import { quizWaiting } from './quizWaiting.ts';
import { markOn } from './separate.ts';
import { givenNow, holdsGrades, isReturnable, revisionState, standOf, takesRevisions } from './standing.ts';
import { everyone } from './students.ts';
import { wordsOf } from './whatCame.ts';

/** One kind of waiting, over the students and assessments asked about. */
export interface Count {
  readonly total: number;
  readonly students: readonly StudentId[];
  readonly assessments: readonly AssessmentId[];
}

/** Null for a kind the class doesn't use. */
export interface Waiting {
  /** Work in and not graded. A pair or group graded together counts once. */
  readonly toGrade: Count | null;
  /** Grades the students can't see yet. */
  readonly toReturn: Count | null;
  readonly questions: Count | null;
}

/** What a student handed in. */
export interface CameIn {
  readonly how: 'paper' | 'teacher' | 'student';
  /** "Oct 30". */
  readonly day: string;
  readonly photos: number;
  /** "2 photos", "Writing · 1 photo", "Pages File". */
  readonly what: string;
}

/** The marks beside a score. */
export interface CellWaiting {
  /** Graded, and not returned. */
  readonly draft: boolean;
  readonly toGrade: boolean;
  /** Sent back for another try, and nothing in yet. */
  readonly revising: boolean;
  /** The day the student asked a question that has no answer yet, '' if it has none. Null when there is no question. */
  readonly asked: string | null;
  readonly cameIn: CameIn | null;
}

export { holdsGrades, takesRevisions };

/** Whether students hand in work for this piece. */
export const takesWork = kept((classId: ClassId, assessmentId: AssessmentId): boolean => {
  const work = layer().work.read(classId, assessmentId);
  if (!work || work.isDraft || work.scoring === 'reading') return false;
  return takesRevisions(classId) && work.takes.length > 0;
});

/** The class's own day: an evening in BC is already the next day in the time the server keeps. */
export const shortDay = (classId: ClassId, at: string | null | undefined): string =>
  at ? formatShortDate(dayOfMoment(classId, at)) : '';

interface Question {
  readonly studentId: StudentId;
  readonly assessmentId: AssessmentId;
  readonly asked: string;
}

/** Null while the class takes no questions. */
const readQuestions = kept((classId: ClassId): readonly Question[] | null => {
  const its = layer().things.read(classId, 'class', classId);
  if (!its?.studentPage || !its.reflect) return null;
  return layer()
    .feedback.list(classId)
    .flatMap(({ isWaiting, student, work, sentAt, followUp, followUpAnswer, followUpAt }) => {
      if (!isWaiting || !student || !work) return [];
      return {
        studentId: student,
        assessmentId: work,
        asked: shortDay(classId, (followUp && !followUpAnswer && followUpAt) || sentAt),
      };
    });
});

/** What came in on a student's work, their group's too, the latest first. */
const allIn = ({ classId, studentId, assessmentId }: Cell) =>
  layer().handins.of(classId, { student: studentId, work: assessmentId });

/** What the student handed in themselves, the latest. */
function ownWork({ classId, studentId }: Cell, all: ReturnType<typeof allIn>): CameIn | null {
  const sent = all.find(({ student }) => student === studentId);
  if (!sent) return null;
  const by = sent.isByStudent ? 'student' : 'teacher';
  const photos = sent.files.filter(({ kind }) => kind === 'page').length;
  return {
    how: sent.onPaper ? 'paper' : by,
    day: shortDay(classId, sent.at),
    photos: sent.onPaper ? 0 : photos,
    what: wordsOf([sent]).join(' · ') || '0 photos',
  };
}

/** Where a student's work is, for the counts: each is in at most one. Null: in none. */
export type WorkState = 'toGrade' | 'toReturn' | 'returned' | 'notIn' | null;

function stateOf(
  cell: Cell,
  revision: ReturnType<typeof revisionState>,
  stands: ReturnType<typeof standOf>,
  all: ReturnType<typeof allIn>,
): WorkState {
  const { classId, studentId, assessmentId } = cell;
  // Sent back, it is with the student, and its grade is kept.
  if (revision) return ({ open: 'returned', sent: 'toGrade', grading: 'toReturn' } as const)[revision];
  if (quizWaiting(classId, assessmentId, studentId)) return 'toGrade';
  if (stands) return stands === 'draft' ? 'toReturn' : 'returned';
  if (!takesWork(classId, assessmentId) || layer().work.read(classId, assessmentId)?.quiz) return null;
  const hasBegun = givenNow(cell).length > 0;
  if (all.some(({ student }) => student === studentId)) return hasBegun ? null : 'toGrade';
  // A group-mate's work is the group's. Group grading leaves out a member marked Missing or Excused.
  if (all.length) return hasBegun || isLocked(cell) ? null : 'toGrade';
  return markOn(cell).parts['status/']?.put === 'excused' ? null : 'notIn';
}

interface OwnCell {
  readonly cell: CellWaiting;
  readonly state: WorkState;
}

/** Every cell of one student, by assessment. */
const readOwn = keptForStudent((classId: ClassId, studentId: StudentId): Readonly<Record<AssessmentId, OwnCell>> => {
  const holds = holdsGrades(classId) && everyone(classId).some(({ id }) => id === studentId);
  const questions = readQuestions(classId)?.filter(each => each.studentId === studentId);
  const ownCell = (assessmentId: AssessmentId): OwnCell => {
    const at = { classId, studentId, assessmentId };
    const revision = revisionState(at);
    const stands = standOf(at);
    const all = allIn(at);
    const state = stateOf(at, revision, stands, all);
    const cameIn = takesWork(classId, assessmentId) ? ownWork(at, all) : null;
    const cell = {
      draft: holds && isReturnable(at, revision, stands),
      toGrade: cameIn !== null && state === 'toGrade',
      revising: revision === 'open',
      asked: questions?.find(each => each.assessmentId === assessmentId)?.asked ?? null,
      cameIn,
    };
    return { cell, state };
  };
  return Object.fromEntries(readAssessments(classId).map(({ id }) => [id, ownCell(id)]));
});

/** Where one student's work is. */
export const workStateOf = (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): WorkState =>
  readOwn(classId, studentId)[assessmentId]?.state ?? null;

/** Those of `studentIds` with a draft on the work. */
export function draftsAmong(classId: ClassId, assessmentId: AssessmentId, studentIds: readonly StudentId[]) {
  return studentIds.filter(id => readOwn(classId, id)[assessmentId]?.cell.draft);
}

/** Those of `studentIds` whose work is there. */
export const thoseAt = (
  classId: ClassId,
  assessmentId: AssessmentId,
  studentIds: readonly StudentId[],
  state: WorkState,
): readonly StudentId[] => studentIds.filter(id => readOwn(classId, id)[assessmentId]?.state === state);

/** How many of a quiz's students have an answer to grade. 0 for other work. */
export const readQuizToGrade = kept(
  (classId: ClassId, assessmentId: AssessmentId): number =>
    everyone(classId).filter(({ id }) => quizWaiting(classId, assessmentId, id)).length,
);

/** Those with nothing in on work that takes some, by last name: not one marked Excused, nor one whose group has sent. */
export const readNotIn = kept((classId: ClassId, assessmentId: AssessmentId): readonly StudentId[] =>
  thoseAt(
    classId,
    assessmentId,
    everyone(classId).map(({ id }) => id),
    'notIn',
  ),
);

/** Adds up one kind: `find` gives the students waiting on an assessment, and how many that counts as. */
function countOf(
  assessmentIds: readonly AssessmentId[],
  find: (assessmentId: AssessmentId) => { readonly students: readonly StudentId[]; readonly count?: number },
): Count {
  const found = assessmentIds.map(id => ({ id, ...find(id) })).filter(({ students }) => students.length);
  return {
    total: found.reduce((sum, { students, count }) => sum + (count ?? students.length), 0),
    students: [...new Set(found.flatMap(({ students }) => students))],
    assessments: found.map(({ id }) => id),
  };
}

/** A pair or group graded together counts once. */
export function unitsOf(classId: ClassId, assessmentId: AssessmentId, students: readonly StudentId[]): number {
  const units = students.length ? readGradeUnits(classId, assessmentId) : null;
  return units?.filter(({ members }) => members.some(id => students.includes(id))).length ?? students.length;
}

/** Counted over these students and assessments alone: the ones a page is showing. */
export const readWaiting = kept(
  (classId: ClassId, studentIds: readonly StudentId[], assessmentIds: readonly AssessmentId[]): Waiting => {
    const questions = readQuestions(classId);
    return {
      toGrade: takesRevisions(classId)
        ? countOf(assessmentIds, id => {
            const students = thoseAt(classId, id, studentIds, 'toGrade');
            return { students, count: unitsOf(classId, id, students) };
          })
        : null,
      toReturn: holdsGrades(classId)
        ? countOf(assessmentIds, id => ({ students: draftsAmong(classId, id, studentIds) }))
        : null,
      questions:
        questions &&
        countOf(assessmentIds, id => ({
          students: studentIds.filter(sid => questions.some(q => q.studentId === sid && q.assessmentId === id)),
        })),
    };
  },
);

const NOTHING: CellWaiting = { draft: false, toGrade: false, revising: false, asked: null, cameIn: null };

export const readCellWaiting = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): CellWaiting =>
    readOwn(classId, studentId)[assessmentId]?.cell ?? NOTHING,
);

/** A quiz's answers come with the class, so there is nothing to ask for. */
export const lookForQuizzes = (_classId: ClassId): void => undefined;

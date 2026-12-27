// What is waiting for the teacher in a class whose students have a page: work to grade, grades to return, and questions.
import type { CameIn, CellWaiting, Count, Waiting } from '../data-api/waiting.ts';
import { copyOf } from '../layer/view.ts';
import { formatShortDate } from '../shared/data-utilities.ts';
import { readAssessments } from './assessments.ts';
import { kept, keptForStudent } from './changes.ts';
import { dayOfMoment } from './classClock.ts';
import { readGradeUnits } from './groups.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import type { Cell } from './marks.ts';
import { layer } from './parts.ts';
import { isLocked } from './pressed.ts';
import { markOn } from './separate.ts';
import { holdsGrades, isReturnable, isUnassessed, revisionState, standOf, takesRevisions } from './standing.ts';
import { everyone } from './students.ts';

export { holdsGrades, takesRevisions };
export type { CameIn, CellWaiting, Count, Waiting } from '../data-api/waiting.ts';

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

type Handin = ReturnType<ReturnType<typeof layer>['handins']['of']>[number];

/** A document handed in as it is, by the end of its type. */
const DOCUMENTS = [
  ['vnd.apple.pages', 'Pages File'],
  ['msword', 'Older Word File'],
  ['presentationml.presentation', 'PowerPoint File'],
  ['ms-powerpoint', 'Older PowerPoint File'],
  ['spreadsheetml.sheet', 'Excel File'],
  ['ms-excel', 'Older Excel File'],
  ['vnd.apple.keynote', 'Keynote File'],
  ['vnd.apple.numbers', 'Numbers File'],
] as const;

function whatCame({ files, writing, onPaper }: Handin): Pick<CameIn, 'photos' | 'what'> {
  const photos = files.filter(({ kind }) => kind === 'page').length;
  const isAsItIs = !photos && !writing;
  const own = files.flatMap(({ kind, type }) => {
    const name = DOCUMENTS.find(([ends]) => type.endsWith(ends))?.[1];
    return isAsItIs && kind === 'original' && name ? [name] : [];
  });
  const said = [...(writing ? ['Writing'] : []), ...own];
  const count = `${photos} ${photos === 1 ? 'photo' : 'photos'}`;
  return { photos: onPaper ? 0 : photos, what: [...said, ...(photos || !said.length ? [count] : [])].join(' · ') };
}

/** What the student handed in themselves, the latest. */
function ownWork({ classId, studentId, assessmentId }: Cell): CameIn | null {
  const sent = layer()
    .handins.of(classId, { student: studentId, work: assessmentId })
    .find(({ student }) => student === studentId);
  if (!sent) return null;
  const by = sent.isByStudent ? 'student' : 'teacher';
  return { how: sent.onPaper ? 'paper' : by, day: shortDay(classId, sent.at), ...whatCame(sent) };
}

/** Where a student's work is, for the counts: each is in at most one. Null: in none. */
export type WorkState = 'toGrade' | 'toReturn' | 'returned' | 'notIn' | null;

function stateOf(cell: Cell): WorkState {
  const { classId, studentId, assessmentId } = cell;
  // Sent back, it is with the student, and its grade is kept.
  const revision = revisionState(cell);
  if (revision) return ({ open: 'returned', sent: 'toGrade', grading: 'toReturn' } as const)[revision];
  if (isUnassessed(classId, assessmentId, studentId)) return 'toGrade';
  const stands = standOf(cell);
  if (stands) return stands === 'draft' ? 'toReturn' : 'returned';
  if (!takesWork(classId, assessmentId) || layer().work.read(classId, assessmentId)?.quiz) return null;
  const all = layer().handins.of(classId, { student: studentId, work: assessmentId });
  const hasBegun = copyOf(markOn(cell)).length > 0;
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
    const state = stateOf(at);
    const cameIn = takesWork(classId, assessmentId) ? ownWork(at) : null;
    const cell = {
      draft: holds && isReturnable(at),
      toGrade: cameIn !== null && state === 'toGrade',
      revising: revisionState(at) === 'open',
      asked: questions?.find(each => each.assessmentId === assessmentId)?.asked ?? null,
      cameIn,
    };
    return { cell, state };
  };
  return Object.fromEntries(readAssessments(classId).map(({ id }) => [id, ownCell(id)]));
});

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
function unitsOf(classId: ClassId, assessmentId: AssessmentId, students: readonly StudentId[]): number {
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

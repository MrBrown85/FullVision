// Whose work each assessment is waiting on, for the Assignments page's Show: sent in, to grade, to return, and not in.
import { readAssessments } from './assessments.ts';
import { kept } from './changes.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { isLocked } from './pressed.ts';
import { draftsAmong, holdsGrades, takesRevisions, thoseAt, unitsOf } from './waiting.ts';

export interface ShowLists {
  readonly submitted: readonly StudentId[];
  readonly toGrade: readonly StudentId[];
  /** A pair or group graded together counts once. */
  readonly toGradeCount: number;
  readonly toReturn: readonly StudentId[];
  /** Nothing in, where work is taken. Excused students are left out. */
  readonly notIn: readonly StudentId[];
}

/** Whether students send work in this class, so there is work to show. */
export const classTakesWork = takesRevisions;

const NONE: ShowLists = { submitted: [], toGrade: [], toGradeCount: 0, toReturn: [], notIn: [] };

/** Their own work is in, or their group's: one marked Missing or Excused is not part of that. */
export function isIn(classId: ClassId, assessmentId: AssessmentId, studentId: StudentId): boolean {
  const all = layer().handins.of(classId, { student: studentId, work: assessmentId });
  return (
    all.some(({ student }) => student === studentId) ||
    (all.length > 0 && !isLocked({ classId, studentId, assessmentId }))
  );
}

/** For each assessment that is not a Draft, over these students. */
export const readShowLists = kept(
  (classId: ClassId, studentIds: readonly StudentId[]): Readonly<Record<AssessmentId, ShowLists>> => {
    const [holds, takes] = [holdsGrades(classId), classTakesWork(classId)];
    if (!holds && !takes) return {};
    const listsOf = ({ id, scoring }: ReturnType<typeof readAssessments>[number]): ShowLists => {
      const toReturn = holds ? draftsAmong(classId, id, studentIds) : [];
      if (!takes) return { ...NONE, toReturn };
      const toGrade = thoseAt(classId, id, studentIds, 'toGrade');
      return {
        submitted: scoring === 'dibels' ? [] : studentIds.filter(student => isIn(classId, id, student)),
        toGrade,
        toGradeCount: unitsOf(classId, id, toGrade),
        toReturn,
        notIn: thoseAt(classId, id, studentIds, 'notIn'),
      };
    };
    return Object.fromEntries(readAssessments(classId).map(each => [each.id, listsOf(each)]));
  },
);

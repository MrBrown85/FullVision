// Whose work each assessment is waiting on, for the Assignments page's Show: sent in, to grade, to return, and not in.
// The rules are shared/grader.ts's (GraderWork), so every screen counts the same.
import { readAssignments } from './classAssignments.ts';
import { kept } from './changes.ts';
import { listOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import { GraderWork } from '../shared/grader.ts';
import { holdsGrades } from './waiting.ts';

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
export const classTakesWork = kept((classId: ClassId): boolean => Boolean(GraderWork.workOnInClass(classId)));

const NONE: ShowLists = { submitted: [], toGrade: [], toGradeCount: 0, toReturn: [], notIn: [] };

/** For each assessment that is not a Draft, over these students. */
export const readShowLists = kept(
  (classId: ClassId, studentIds: readonly StudentId[]): Readonly<Record<AssessmentId, ShowLists>> => {
    const [holds, takes] = [holdsGrades(classId), classTakesWork(classId)];
    if (!holds && !takes) return {};
    const listsOf = (id: AssessmentId): ShowLists => {
      const toReturn = holds ? listOf(GraderWork.draftsIn(classId, id, [...studentIds])).map(toStudentId) : [];
      if (!takes) return { ...NONE, toReturn };
      const { ids, tograde } = GraderWork.workCounts(classId, id, [...studentIds]);
      return {
        submitted: listOf(GraderWork.workInIds(classId, id, [...studentIds])).map(toStudentId),
        toGrade: listOf(ids['tograde']).map(toStudentId),
        toGradeCount: tograde,
        toReturn,
        notIn: listOf(ids['notin']).map(toStudentId),
      };
    };
    return Object.fromEntries(
      readAssignments(classId).flatMap(({ id, isDraft }) => (isDraft ? [] : [[id, listsOf(id)]])),
    );
  },
);

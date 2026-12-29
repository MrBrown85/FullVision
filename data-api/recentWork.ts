// A class's assessments as the Dashboard lists them: the newest, with how many students are assessed, and the next due.
import { readAssessments } from './assessments.ts';
import { kept } from './changes.ts';
import { handBack } from './check.ts';
import { readToday } from './classObservations.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import './layer.ts';
import { hasScoreOrFeedback } from '../shared/data-scoring.ts';
import { getCourseSendWork } from '../shared/data-student-work.ts';
import { GraderWork } from '../shared/grader.ts';
import { pieceOf } from './piece.ts';
import { everyone } from './students.ts';

/** Whether its students can send work: the Student Page and Send Work are both on. */
export const takesSentWork = (classId: ClassId): boolean => Boolean(GraderWork.workOnInClass(classId));
export const hasSendWork = (classId: ClassId): boolean => getCourseSendWork(classId).send_work;

export interface RecentWork {
  readonly id: AssessmentId;
  readonly title: string;
  /** Students with a score or feedback, of the class. */
  readonly assessed: number;
  readonly students: number;
}

/** The newest first, by the day assigned. */
export const readRecentWork = kept((classId: ClassId, most: string): readonly RecentWork[] => {
  const students = everyone(classId);
  return [...readAssessments(classId)]
    .reverse()
    .sort((a, b) => b.assigned.localeCompare(a.assigned))
    .slice(0, Number(most))
    .map(({ id, title }) => ({
      id,
      title,
      assessed: students.filter(student => hasScoreOrFeedback(classId, student.id, id)).length,
      students: students.length,
    }));
});

export interface DueWork {
  readonly id: AssessmentId;
  readonly title: string;
  /** YYYY-MM-DD. */
  readonly due: string;
  /** How many have sent theirs, of those who were to. 0 of 0 where none is taken. */
  readonly isIn: number;
  readonly of: number;
  /** Students can still send work on it. */
  readonly takesWork: boolean;
}

/** Everything due today or later, the nearest first. */
export const readDueWork = kept((classId: ClassId): readonly DueWork[] => {
  const today = readToday(classId);
  const ids = everyone(classId).map(({ id }) => id);
  return readAssessments(classId)
    .filter(({ due }) => due && due >= today)
    .sort((a, b) => a.due.localeCompare(b.due))
    .map(({ id, title, due }) => {
      const { tograde, toreturn, returned, notin } = GraderWork.workCounts(classId, id, ids);
      const isIn = tograde + toreturn + returned;
      const takesWork = takesSentWork(classId) && Boolean(GraderWork.workOn(classId, handBack(pieceOf(classId, id))));
      return { id, title, due, isIn, of: isIn + notin, takesWork };
    });
});

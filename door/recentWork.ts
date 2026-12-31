// A class's assessments as the Dashboard lists them: the newest, with how many students are assessed, and the next due.
import { readAssessments } from './assessments.ts';
import { scoredOn } from './assessmentEdit.ts';
import { kept } from './changes.ts';
import type { ClassId, AssessmentId } from './ids.ts';
import { idsIn } from './overall.ts';
import { layer } from './parts.ts';
import { takesRevisions, takesWork } from './waiting.ts';
import { countsOn } from './workCounts.ts';

export interface RecentWork {
  readonly id: AssessmentId;
  readonly title: string;
  /** Students with a score or feedback, of the class. */
  readonly assessed: number;
  readonly students: number;
}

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

/** Whether its students can send work: the Student Page and Send Work are both on. */
export const takesSentWork = takesRevisions;

export const hasSendWork = (classId: ClassId): boolean =>
  layer().things.read(classId, 'class', classId)?.sendWork ?? false;

/** The newest first, by the day assigned. */
export const readRecentWork = kept((classId: ClassId, most: string): readonly RecentWork[] =>
  [...readAssessments(classId)]
    .reverse()
    .sort((a, b) => b.assigned.localeCompare(a.assigned))
    .slice(0, Number(most))
    .map(({ id, title }) => ({ id, title, assessed: scoredOn(classId, id), students: idsIn(classId).length })),
);

/** Everything due today or later, the nearest first. */
export const readDueWork = kept((classId: ClassId): readonly DueWork[] => {
  const today = layer().today(classId);
  return readAssessments(classId)
    .filter(({ due }) => due && due >= today)
    .sort((a, b) => a.due.localeCompare(b.due))
    .map(({ id, title, due }) => {
      const { toGrade, toReturn, returned, notIn } = countsOn(classId, id);
      const isIn = toGrade + toReturn + returned;
      return { id, title, due, isIn, of: isIn + notIn.length, takesWork: takesWork(classId, id) };
    });
});

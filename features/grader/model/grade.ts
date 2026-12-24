// A student's grade on the piece, in words: at the foot, and beside each student of a group graded on their own.
import { readGiven } from '../../../data-api/grading.ts';
import type { Cell, Mark } from '../../../data-api/marks.ts';
import { LABELS } from './labels.ts';

export const GRADE_DOOR = { readGiven };

/** The grade at the foot. */
export interface GraderGrade {
  /** "Developing (1.7)", "Excused · 7 of 10", "Not Graded". */
  readonly words: string;
  /** level: the colour of `level`. ink: points. muted: nothing given, or Excused. */
  readonly tone: 'level' | 'ink' | 'muted';
  readonly level: number;
}

/** Missing and Excused come first, with the grade under them. */
export function gradeOf({ classId, studentId, assessmentId }: Cell, { status }: Mark, door = GRADE_DOOR): GraderGrade {
  const given = door.readGiven(classId, studentId, assessmentId);
  if (status === 'missing' || status === 'excused') {
    const word = LABELS[status];
    const tone = status === 'missing' ? 'level' : 'muted';
    return { words: given ? `${word} · ${given.words}` : word, tone, level: status === 'missing' ? 1 : 0 };
  }
  if (!given) return { words: LABELS.notGraded, tone: 'muted', level: 0 };
  return { words: given.words, tone: given.kind === 'points' ? 'ink' : 'level', level: given.level };
}

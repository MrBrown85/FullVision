// What giving a mark needs to know of the work it is on. The Assessments part of the layer answers it.
import type { AssessmentId, StudentId } from './ids.ts';

/** One student's place on one piece of work. */
export interface Cell {
  readonly student: StudentId;
  readonly work: AssessmentId;
}

export interface Work {
  readonly scoring: 'levels' | 'points' | 'complete' | 'reading';
  /** What a score is out of, unless a student has a total of their own. */
  readonly total: number | null;
  /** Its rubric has levels of its own: only then is there one above Extending or below Emerging. */
  readonly hasOwnLevels: boolean;
  /** The criteria of its rubric, or its competencies. */
  readonly rows: readonly string[];
  /** On rubric work, the competencies no part of its rubric scores. Each takes a level, which no grade counts. */
  readonly besides: readonly string[];
  /** The criterion each checkbox is under. */
  readonly boxes: Readonly<Record<string, string>>;
  /** Pairs or groups. None: each student works alone. */
  readonly groups: readonly (readonly StudentId[])[];
  /** Those in a group students made themselves, with a code. Not said: nobody. */
  readonly byStudents?: readonly StudentId[];
  /** One who works alone can be in a group without the teacher saving it: students may make their own, or their partner is
      off the roster and can be put back. Not said: no. */
  readonly mayGroup?: boolean;
  /** The rows graded for each student, not for the group. */
  readonly eachStudent: readonly string[];
}

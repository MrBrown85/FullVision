// What the top of the Dashboard says of a class's marks: its average with the level's word, and what is Missing or Late.
import { kept } from './changes.ts';
import { textOf } from './check.ts';
import type { Shown } from './grades.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import './layer.ts';
import { levelWord } from '../shared/calc.ts';
import { getAssignmentStatus } from '../shared/data-scoring.ts';
import { readAssessments } from './assessments.ts';
import { readClassOverall } from './overall.ts';
import { everyone } from './students.ts';

export interface ClassGrade extends Shown {
  /** "Proficient". '' in a Letter class, and with no grades yet. */
  readonly word: string;
}

/** The class's average in its grading style. */
export const readClassGrade = kept((classId: ClassId): ClassGrade => {
  const shown = readClassOverall(classId);
  return { ...shown, word: textOf(levelWord(classId, shown.level)) };
});

/** Work marked Missing or Late, one for each student and assessment. */
export interface MissingLate {
  readonly missing: number;
  readonly late: number;
  readonly students: readonly StudentId[];
  readonly assessments: readonly AssessmentId[];
}

/** Only what a teacher marked: a cell left empty past its due day is neither. */
export const readMissingLate = kept((classId: ClassId): MissingLate => {
  const students = everyone(classId);
  const marked = readAssessments(classId).flatMap(({ id: assessmentId }) =>
    students.flatMap(({ id: studentId }) => {
      const status: unknown = getAssignmentStatus(classId, studentId, assessmentId);
      return status === 'NS' || status === 'LATE' ? [{ studentId, assessmentId, isLate: status === 'LATE' }] : [];
    }),
  );
  const late = marked.filter(({ isLate }) => isLate).length;
  return {
    missing: marked.length - late,
    late,
    students: [...new Set(marked.map(({ studentId }) => studentId))],
    assessments: [...new Set(marked.map(({ assessmentId }) => assessmentId))],
  };
});

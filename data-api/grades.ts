// Grades as the class shows them. All of it comes from shared/calc.ts, in the class's grading style: a screen draws these
// words and never works out or formats a grade.
import { kept } from './changes.ts';
import { fieldsOf, listOf, numberOf, oneOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { assessmentCellValue, getAssignedAssessments, studentGradeSummary } from './layer.ts';

/** A grade's words, and the level from 0 to 4 its colour comes from (0: none). */
export interface Shown {
  readonly text: string;
  readonly level: number;
}

const KINDS = ['none', 'level', 'points', 'complete', 'status', 'dibels'] as const;

export interface CellShown extends Shown {
  readonly kind: (typeof KINDS)[number];
  readonly late: boolean;
}

/** The student's grade in the class, for the term on screen. '' when they have none yet. */
export const readGrade = kept((classId: ClassId, studentId: StudentId): Shown => {
  const grade = fieldsOf(studentGradeSummary(classId, studentId));
  return { text: textOf(grade['text']), level: numberOf(grade['level']) ?? 0 };
});

/** What the Gradebook shows for one student on one assessment. */
export const readCellShown = kept((classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): CellShown => {
  const piece = listOf(getAssignedAssessments(classId)).find(a => fieldsOf(a)['id'] === assessmentId);
  if (!piece) return { kind: 'none', text: '', level: 0, late: false };
  const cell = fieldsOf(assessmentCellValue(classId, studentId, fieldsOf(piece)));
  return {
    kind: oneOf(cell['kind'], KINDS) ?? 'none',
    text: textOf(cell['text']),
    level: numberOf(cell['level']) ?? 0,
    late: cell['late'] === true,
  };
});

// The level an Advanced rubric's ticked boxes come to, for the Assignments page. The Grader shows none (Colin, Nov 29 2026).
import { RubricChecks } from '../shared/rubric-checks.ts';
import { keptForStudent } from './changes.ts';
import type { AssessmentId, ClassId, RowId, StudentId } from './ids.ts';
import { ticksOf } from './marking.ts';
import { rubricOf } from './rubricOf.ts';

/** By row, the key of the level: 0 until all of a level's boxes are ticked. Rows with no boxes are left out. */
export const readSuggested = keptForStudent(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): Readonly<Record<RowId, number>> => {
    const ticked = ticksOf({ classId, studentId, assessmentId });
    return Object.fromEntries(
      (rubricOf(classId, assessmentId)?.rows ?? [])
        .filter(row => RubricChecks.hasChecks(row))
        .map(row => [row.id, RubricChecks.suggestedLevel(row, ticked) ?? 0]),
    );
  },
);

// The level an Advanced rubric's ticked boxes come to, for the Assignments page. The Grader shows none (Colin, Nov 29 2026).
import { keptForStudent } from './changes.ts';
import { listOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, RowId, StudentId } from './ids.ts';
import './layer.ts';
import { getRubricCheckIds } from '../shared/data-rubrics.ts';
import { RubricChecks } from '../shared/rubric-checks.ts';
import { rubricOf } from './marking.ts';

/** By row, the key of the level: 0 until all of a level's boxes are ticked. Rows with no boxes are left out. */
export const readSuggested = keptForStudent(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): Readonly<Record<RowId, number>> => {
    const ticked = listOf(getRubricCheckIds(classId, studentId, assessmentId)).map(textOf);
    return Object.fromEntries(
      rubricOf(classId, assessmentId)
        .criteria.filter(criterion => RubricChecks.hasChecks(criterion))
        .map(criterion => [textOf(criterion.id), RubricChecks.suggestedLevel(criterion, ticked) ?? 0]),
    );
  },
);

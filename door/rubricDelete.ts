// Deleting a rubric: the assessments that used it stay, with no rubric, and so do the copies in other classes. The levels,
// comments and ticks given on it are there again when it is put back from Recently Deleted.
import { may } from './access.ts';
import { kept } from './changes.ts';
import type { AssessmentId, ClassId, RubricId } from './ids.ts';
import { layer } from './parts.ts';
import { readRubricUses, readScoredOn } from './wholeRubric.ts';

/** How many students have a level on it, drafts too, on each assessment that uses it. */
export const readScoredByWork = kept((classId: ClassId, rubricId: RubricId): Readonly<Record<AssessmentId, number>> =>
  Object.fromEntries(readRubricUses(classId, rubricId).map(({ id }) => [id, readScoredOn(classId, rubricId, [id])])),
);

/** Whether a deleted rubric can be restored. */
export const areRubricsKept = (_classId: ClassId): boolean => true;

export function deleteRubric(classId: ClassId, rubricId: RubricId): void {
  const { rubrics } = layer();
  if (may(classId, 'edit') && rubrics.read(classId, rubricId)) rubrics.remove(classId, rubricId);
}

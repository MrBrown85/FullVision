// The rubrics in the class's Recently Deleted, with the scores given on them (docs/decisions/2026-12-23-how-the-other-pages-work.md,
// Assignments 10). Restoring an assessment there brings its rubric back too (layer/assessments.ts).
import type { DeletedRubric } from '../data-api/deletedRubrics.ts';
import { may } from './access.ts';
import type { ClassId, RubricId } from './ids.ts';
import { layer } from './parts.ts';
import { dayDeleted, daysLeft, wentAt } from './recentlyDeleted.ts';

export type { DeletedRubric } from '../data-api/deletedRubrics.ts';

/** Newest first. */
export async function readDeletedRubrics(classId: ClassId): Promise<readonly DeletedRubric[]> {
  const { things } = layer();
  const needed = new Set(things.deleted(classId, 'assessment').map(({ rubric }) => rubric));
  return Promise.resolve(
    things
      .deleted(classId, 'rubric')
      .map(({ id, name, goneAt }) => ({ id, title: name, isNeeded: needed.has(id), ...wentAt(goneAt) }))
      .sort((one, other) => other.deletedAt.localeCompare(one.deletedAt))
      .map(({ goneAfter, ...each }) => ({ ...each, day: dayDeleted(each.deletedAt), left: daysLeft(goneAfter) })),
  );
}

/** Puts it back on the assessments it was on, with its scores. False when it was gone for good. */
export async function restoreRubric(classId: ClassId, id: RubricId): Promise<boolean> {
  const { rubrics, things } = layer();
  const isThere = things.deleted(classId, 'rubric').some(each => each.id === id);
  if (!may(classId, 'edit') || !isThere) return Promise.resolve(false);
  rubrics.putBack(classId, id);
  return Promise.resolve(rubrics.read(classId, id) !== null);
}

/** Colin hasn't said what goes for good in the new database, so nothing does. */
export const deleteRubricForever = async (_classId: ClassId, _rubric: DeletedRubric): Promise<void> =>
  Promise.reject(new Error('Delete Forever is not in the new layer yet.'));

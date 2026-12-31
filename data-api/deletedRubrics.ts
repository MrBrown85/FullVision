// The rubrics in the class's Recently Deleted, with the scores given on them (docs/decisions/2026-12-23-how-the-other-pages-work.md,
// Assignments 10). Restoring an assessment there brings its rubric back too (layer/assessments.ts).
import { may } from './access.ts';
import type { ClassId, RubricId } from './ids.ts';
import { layer } from './parts.ts';
import { dayDeleted, daysLeft, wentAt } from './recentlyDeleted.ts';

export interface DeletedRubric {
  readonly id: RubricId;
  readonly title: string;
  /** The moment, by which Delete Forever takes only the one listed. */
  readonly deletedAt: string;
  /** "Dec 16" */
  readonly day: string;
  /** "27 days left" */
  readonly left: string;
  /** An assessment in Recently Deleted is on it, so it can't be deleted for good yet. */
  readonly isNeeded: boolean;
}

/** Newest first. */
export async function readDeletedRubrics(classId: ClassId): Promise<readonly DeletedRubric[]> {
  const { things, rubrics } = layer();
  return Promise.resolve(
    things
      .deleted(classId, 'rubric')
      .map(({ id, name, goneAt }) => ({ id, title: name, isNeeded: rubrics.isNeeded(classId, id), ...wentAt(goneAt) }))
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

/** Deletes one in the list for good. */
export function deleteRubricForever(classId: ClassId, { id }: DeletedRubric): Promise<void> {
  if (may(classId, 'edit')) layer().rubrics.deleteForGood(classId, id);
  return Promise.resolve();
}

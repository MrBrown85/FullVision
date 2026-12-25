// The rubrics in the class's Recently Deleted, each kept 30 days with the scores given on it, and longer while an
// assessment there is on it (docs/decisions/2026-12-23-how-the-other-pages-work.md, Assignments 10). Restoring that
// assessment brings its rubric back too (recentlyDeleted.ts).
import { may } from './access.ts';
import { noteChoice } from './changes.ts';
import type { ClassId, RubricId } from './ids.ts';
import { toRubricId } from './ids.ts';
import './layer.ts';
import { dayDeleted } from './recentlyDeleted.ts';
import { DeletedRubrics } from '../shared/data-recently-deleted-rubrics.ts';
import { RecentlyDeleted } from '../shared/data-recently-deleted.ts';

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

/** Newest first. Null when they can't be read without a connection. */
export async function readDeletedRubrics(classId: ClassId): Promise<readonly DeletedRubric[] | null> {
  const rows = await DeletedRubrics.list(classId, RecentlyDeleted.rubricsHeld(classId));
  return (
    rows &&
    rows.map(({ id, name, deletedAt, goneAfter, needed }) => ({
      id: toRubricId(id),
      title: name,
      deletedAt,
      day: dayDeleted(deletedAt),
      left: RecentlyDeleted.daysLeft(goneAfter),
      isNeeded: needed,
    }))
  );
}

/** Puts it back on the assessments it was taken from, with its scores. False when it was gone for good. */
export async function restoreRubric(classId: ClassId, id: RubricId): Promise<boolean> {
  if (!may(classId, 'edit')) return false;
  const answer = DeletedRubrics.restore(classId, id);
  noteChoice();
  const isRestored = await answer;
  noteChoice();
  return isRestored;
}

/** Deletes one in the list for good. */
export async function deleteRubricForever(classId: ClassId, rubric: DeletedRubric): Promise<void> {
  const { id, deletedAt } = rubric;
  if (!may(classId, 'edit')) return;
  const answer = DeletedRubrics.forever(classId, { id, deletedAt });
  noteChoice();
  await answer;
}

// Deleting an assessment into the class's Recently Deleted, and putting it back with every score, comment, hand-in and
// linked observation it had (docs/decisions/2026-12-17-recently-deleted.md).
import { remember } from '../data-api/undo.ts';
import { may } from './access.ts';
import { kept } from './changes.ts';
import type { AssessmentId, ChangeId, ClassId } from './ids.ts';
import { layer } from './parts.ts';

export interface DeletedWork {
  readonly id: AssessmentId;
  readonly title: string;
  /** The moment, by which Delete Forever takes only the one listed. */
  readonly deletedAt: string;
  readonly goneAfter: string;
  /** "Dec 16" */
  readonly day: string;
  /** "27 days left" */
  readonly left: string;
}

const DAY = 86_400_000;

/** How long one stays there. */
const KEPT = 30 * DAY;

const SHORT = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });

/** "Dec 16" */
export const dayDeleted = (deletedAt: string): string => SHORT.format(new Date(deletedAt));

export function daysLeft(goneAfter: string): string {
  const left = Math.max(0, Math.ceil((Date.parse(goneAfter) - Date.now()) / DAY));
  return left === 1 ? '1 day left' : `${left} days left`;
}

/** When one deleted then goes for good. One not sent yet was deleted just now. */
export function wentAt(goneAt: string | null) {
  const deletedAt = goneAt ?? new Date().toISOString();
  return { deletedAt, goneAfter: new Date(Date.parse(deletedAt) + KEPT).toISOString() };
}

/** Moves it there, with everything under it. Null when it is gone, or the class can only be looked at. `isAmongScores`:
 * deleted on a page of scores, where ⌘Z takes it back in its turn. */
export function deleteWork(classId: ClassId, id: AssessmentId, isAmongScores = false): ChangeId | null {
  const { work } = layer();
  if (!may(classId, 'edit') || !work.read(classId, id)) return null;
  work.remove(classId, [id]);
  return remember({
    classId,
    cell: null,
    ...(!isAmongScores && { isApart: true }),
    stands: () => layer().work.read(classId, id) === null,
    takeBack: () => {
      layer().work.putBack(classId, id);
      return () => false;
    },
  });
}

/** Whether there is anything there to open. */
export const hasDeleted = kept(
  (classId: ClassId): boolean =>
    layer().work.deleted(classId).length > 0 || layer().things.deleted(classId, 'rubric').length > 0,
);

/** Newest first. */
export async function readDeleted(classId: ClassId): Promise<readonly DeletedWork[]> {
  const all = layer().work.deleted(classId);
  return Promise.resolve(
    all
      .map(({ id, title, goneAt }) => ({ id, title, ...wentAt(goneAt) }))
      .sort((one, other) => other.deletedAt.localeCompare(one.deletedAt))
      .map(each => ({ ...each, day: dayDeleted(each.deletedAt), left: daysLeft(each.goneAfter) })),
  );
}

/** Puts it back, with its rubric if that was deleted too. False when it was gone for good. */
export async function restoreDeleted(classId: ClassId, id: AssessmentId): Promise<boolean> {
  const { work } = layer();
  const isThere = work.deleted(classId).some(each => each.id === id);
  if (!may(classId, 'edit') || !isThere) return Promise.resolve(false);
  work.putBack(classId, id);
  return Promise.resolve(work.read(classId, id) !== null);
}

/** Deletes one in the list for good. */
export function deleteForever(classId: ClassId, { id }: DeletedWork): Promise<void> {
  if (may(classId, 'edit')) layer().work.deleteForGood(classId, id);
  return Promise.resolve();
}

// Deleting an assessment into the class's Recently Deleted, putting it back with every score, comment, hand-in and linked
// observation it had, and Delete Forever (docs/decisions/2026-12-17-recently-deleted.md). What is taken and what is kept
// is the data layer's (shared/data-recently-deleted.ts), the same as today's page.
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import { listOf } from './check.ts';
import type { AssessmentId, ChangeId, ClassId } from './ids.ts';
import { toAssessmentId } from './ids.ts';
import './layer.ts';
import { remember } from './undo.ts';
import { DeletedRubrics } from '../shared/data-recently-deleted-rubrics.ts';
import { RecentlyDeleted } from '../shared/data-recently-deleted.ts';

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

/** Moves it there, with everything under it. Null when it is gone, or the class can only be looked at. `isAmongScores`:
 * deleted on a page of scores, where ⌘Z takes it back in its turn. */
export function deleteWork(classId: ClassId, id: AssessmentId, isAmongScores = false): ChangeId | null {
  if (!may(classId, 'edit') || !RecentlyDeleted.remove(classId, id)) return null;
  noteChoice();
  return remember({
    classId,
    cell: null,
    ...(!isAmongScores && { isApart: true }),
    stands: () => RecentlyDeleted.canUndo(classId, id),
    takeBack: () => {
      restoreDeleted(classId, id).catch(() => undefined); // the sync dot says so
      return () => false;
    },
  });
}

/** Deletes one in the list for good. */
export async function deleteForever(classId: ClassId, work: DeletedWork): Promise<void> {
  if (!may(classId, 'edit')) return;
  const { id, title, deletedAt, goneAfter } = work;
  const answer = RecentlyDeleted.forever(classId, { id, title, deletedAt, goneAfter });
  noteChoice();
  await answer;
}

/** Whether there is anything there to open. */
export const hasDeleted = kept(
  (classId: ClassId): boolean => RecentlyDeleted.shown(classId) || DeletedRubrics.count(classId) > 0,
);

const DAY = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });

/** "Dec 16" */
export const dayDeleted = (deletedAt: string): string => DAY.format(new Date(deletedAt));

/** Newest first. Null when it can't be read without a connection. */
export async function readDeleted(classId: ClassId): Promise<readonly DeletedWork[] | null> {
  const { rows, offline } = await RecentlyDeleted.list(classId);
  if (offline) return null;
  return listOf(rows).length
    ? rows.map(({ id, title, deletedAt, goneAfter }) => ({
        id: toAssessmentId(id),
        title,
        deletedAt,
        goneAfter,
        day: dayDeleted(deletedAt),
        left: RecentlyDeleted.daysLeft(goneAfter),
      }))
    : [];
}

/** Puts it back, with its rubric if that was deleted too. False when it was gone for good. */
export async function restoreDeleted(classId: ClassId, id: AssessmentId): Promise<boolean> {
  if (!may(classId, 'edit')) return false;
  const rubricId = RecentlyDeleted.rubricOf(classId, id);
  const answer = RecentlyDeleted.restore(classId, id);
  DeletedRubrics.back(classId, rubricId); // the server brings its own back with the work
  noteChoice();
  const { restored } = await answer;
  noteChoice();
  return restored;
}

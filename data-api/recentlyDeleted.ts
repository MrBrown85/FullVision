// The class's Recently Deleted, and putting an assessment back from it with every score, comment and hand-in it had
// (docs/decisions/2026-12-17-recently-deleted.md). Deleting, and Delete Forever, are not here: they wait for Colin's
// review (CLAUDE.md, rule 2).
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import { listOf } from './check.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import { toAssessmentId } from './ids.ts';
import './layer.ts';
import { RecentlyDeleted } from '../shared/data-recently-deleted.ts';

export interface DeletedWork {
  readonly id: AssessmentId;
  readonly title: string;
  /** "Dec 16" */
  readonly day: string;
  /** "27 days left" */
  readonly left: string;
}

/** Whether there is anything there to open. */
export const hasDeleted = kept((classId: ClassId): boolean => RecentlyDeleted.shown(classId));

const DAY = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });

/** Newest first. Null when it can't be read without a connection. */
export async function readDeleted(classId: ClassId): Promise<readonly DeletedWork[] | null> {
  const { rows, offline } = await RecentlyDeleted.list(classId);
  if (offline) return null;
  return listOf(rows).length
    ? rows.map(({ id, title, deletedAt, goneAfter }) => ({
        id: toAssessmentId(id),
        title,
        day: DAY.format(new Date(deletedAt)),
        left: RecentlyDeleted.daysLeft(goneAfter),
      }))
    : [];
}

/** Puts it back. False when it was gone for good. */
export async function restoreDeleted(classId: ClassId, id: AssessmentId): Promise<boolean> {
  if (!may(classId, 'edit')) return false;
  const answer = RecentlyDeleted.restore(classId, id);
  noteChoice();
  const { restored } = await answer;
  noteChoice();
  return restored;
}

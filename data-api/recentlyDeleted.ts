// The class's Recently Deleted: assessments, and the rubrics deleted (rubricDelete.ts). Deleting an assessment into it, putting it back with every score, comment, hand-in and linked
// observation it had, and Delete Forever (docs/decisions/2026-12-17-recently-deleted.md). What is taken and what is kept
// is the data layer's (shared/data-recently-deleted.ts), the same as today's page.
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import type { AssessmentId, ChangeId, ClassId, RubricId } from './ids.ts';
import { toAssessmentId, toRubricId } from './ids.ts';
import './layer.ts';
import { remember } from './undo.ts';
import { DeletedRubrics } from '../shared/data-recently-deleted-rubrics.ts';
import { RecentlyDeleted } from '../shared/data-recently-deleted.ts';

/** An assessment, or a rubric. */
export interface Deleted {
  readonly id: AssessmentId | RubricId;
  readonly kind: 'work' | 'rubric';
  readonly title: string;
  /** The moment, by which Delete Forever takes only the one listed. */
  readonly deletedAt: string;
  readonly goneAfter: string;
  /** "Dec 16" */
  readonly day: string;
  /** "27 days left" */
  readonly left: string;
  /** A rubric that an assessment in the list is on: it can't be deleted for good while that is there. */
  readonly isNeeded: boolean;
}

/** Moves it there, with everything under it. Null when it is gone, or the class can only be looked at. */
export function deleteWork(classId: ClassId, id: AssessmentId): ChangeId | null {
  if (!may(classId, 'edit') || !RecentlyDeleted.remove(classId, id)) return null;
  noteChoice();
  return remember({
    classId,
    cell: null,
    isApart: true,
    stands: () => RecentlyDeleted.canUndo(classId, id),
    takeBack: () => {
      restoreDeleted(classId, id).catch(() => undefined); // the sync dot says so
      return () => false;
    },
  });
}

/** Deletes one in the list for good. */
export async function deleteForever(
  classId: ClassId,
  { id, kind, title, deletedAt, goneAfter }: Deleted,
): Promise<void> {
  if (!may(classId, 'edit')) return;
  const row = { id, title, deletedAt, goneAfter };
  const answer = kind === 'rubric' ? DeletedRubrics.forever(classId, row) : RecentlyDeleted.forever(classId, row);
  noteChoice();
  await answer;
}

/** Whether there is anything there to open. */
export const hasDeleted = kept(
  (classId: ClassId): boolean => RecentlyDeleted.shown(classId) || DeletedRubrics.count(classId) > 0,
);

const DAY = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });

interface Listed {
  readonly deletedAt: string;
  readonly goneAfter: string;
}

const when = ({ deletedAt, goneAfter }: Listed) => ({
  deletedAt,
  goneAfter,
  day: DAY.format(new Date(deletedAt)),
  left: RecentlyDeleted.daysLeft(goneAfter),
});

/** Newest first. Null when it can't be read without a connection. */
export async function readDeleted(classId: ClassId): Promise<readonly Deleted[] | null> {
  const { rows, offline } = await RecentlyDeleted.list(classId);
  if (offline) return null;
  const onThem = rows.flatMap(({ id }) => RecentlyDeleted.rubricOf(classId, id) ?? []);
  const rubrics = await DeletedRubrics.list(classId, onThem);
  if (!rubrics) return null;
  const work = rows.map(row => ({
    id: toAssessmentId(row.id),
    kind: 'work' as const,
    title: row.title,
    ...when(row),
    isNeeded: false,
  }));
  const others = rubrics.map(row => ({
    id: toRubricId(row.id),
    kind: 'rubric' as const,
    title: row.name,
    ...when(row),
    isNeeded: row.needed,
  }));
  return [...work, ...others].sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
}

/** Puts work back, with its rubric if that was deleted too. False when it was gone for good. */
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

/** Puts a rubric back, on the assessments it was taken from, with its marks. False when it was gone for good. */
export async function restoreRubric(classId: ClassId, id: RubricId): Promise<boolean> {
  if (!may(classId, 'edit')) return false;
  const answer = DeletedRubrics.restore(classId, id);
  noteChoice();
  const isRestored = await answer;
  noteChoice();
  return isRestored;
}

// The observation deleted a moment ago, for the message that offers Undo. It is off every page, and saved, as soon as it
// is deleted, so closing FullVision before the message goes loses nothing.
import { may } from './access.ts';
import { noteChoice } from './changes.ts';
import { layer } from './parts.ts';
import { turnBack } from './pressed.ts';
import type { ClassId, ObservationId, StudentId } from './ids.ts';

/** One student's copy of a note. */
export interface Copy {
  readonly classId: ClassId;
  readonly studentId: StudentId;
  readonly id: ObservationId;
  /** The phone app's: a note the server keeps as one for several students goes for all of them, as it always has there.
   * The new database keeps one for each, so nothing there asks this. */
  readonly isForAll?: boolean;
}

let deleted: { readonly copy: Copy; readonly change: string } | null = null;

/** The same object until another takes its place. */
export const readDeletedObservation = (): Copy | null => deleted?.copy ?? null;

/** Nothing brings it back from here on. */
export function deleteForGood(): void {
  if (!deleted) return;
  deleted = null;
  noteChoice();
}

export function deleteObservation(copy: Copy): void {
  if (!may(copy.classId, 'edit')) return;
  deleted = { copy, change: layer().observations.remove(copy.classId, copy.id) };
  noteChoice();
}

export function undoDelete(): void {
  if (deleted) turnBack([deleted.change]);
  deleteForGood();
}

// Everything the Grader asks to show a student, in one answer, for the Mac: each question crosses to the engine and back.
import type { ChangeId, StudentId } from '../../../data-api/ids.ts';
import { beginUndo, canUndo, canUndoSince } from '../../../data-api/undo.ts';
import type { GraderShown } from '../model/grader.ts';
import { readGrader } from '../model/grader.ts';
import type { GraderPlace } from '../model/queue.ts';
import { openOn } from '../model/queue.ts';

export interface GraderPage {
  readonly place: GraderPlace;
  readonly shown: GraderShown;
  /** A change made since the Grader opened can be taken back. */
  readonly hasUndo: boolean;
  /** So can the one that what is said is about. */
  readonly toldStands: boolean;
}

export interface OpenedGrader {
  readonly place: GraderPlace;
  readonly shown: GraderShown;
  readonly since: number;
}

/** The page as it is now, or for another student. Null when there is nothing there to grade any more. */
export function readPage(
  place: GraderPlace,
  studentId: StudentId | null,
  since: number,
  told: ChangeId | null,
): GraderPage | null {
  const next = studentId ? openOn(place, studentId) : place;
  const shown = readGrader(next);
  if (!shown) return null;
  return {
    place: next,
    shown,
    hasUndo: canUndoSince(next.classId, since),
    toldStands: told === null || canUndo(told),
  };
}

export function openPage(from: GraderPlace): OpenedGrader | null {
  const place = openOn(from, from.studentId);
  const shown = readGrader(place);
  return shown && { place, shown, since: beginUndo() };
}

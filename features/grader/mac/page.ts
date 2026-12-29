// Everything the Grader asks to show a student, in one answer, for the Mac: each question crosses to the engine and back.
import type { ChangeId, StudentId } from '../../../data-api/ids.ts';
import { beginUndo, canUndo, canUndoSince } from '../../../data-api/undo.ts';
import type { GraderShown } from '../model/grader.ts';
import { readGrader } from '../model/grader.ts';
import type { GraderPlace, GraderStep } from '../model/queue.ts';
import { openOn } from '../model/queue.ts';
import { stepsShown } from '../model/show.ts';

export interface GraderPage {
  readonly place: GraderPlace;
  readonly shown: GraderShown;
  /** A change made since the Grader opened can be taken back. */
  readonly hasUndo: boolean;
  /** So can the one that what is said is about. */
  readonly toldStands: boolean;
}

/** Where ‹ or › goes, and the page there when it is the same piece's. */
export interface SteppedGrader {
  readonly step: GraderStep;
  readonly page: GraderPage | null;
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

/** ‹ (-1) or › (1), from the grades as they are saved by now. */
export function stepPage(place: GraderPlace, way: -1 | 1, since: number, told: ChangeId | null): SteppedGrader {
  const step = stepsShown(place)[way < 0 ? 0 : 1];
  const isHere = step.studentId !== null && step.piece === null && !step.isFinish;
  return { step, page: isHere ? readPage(place, step.studentId, since, told) : null };
}

export function openPage(from: GraderPlace): OpenedGrader | null {
  const place = openOn(from, from.studentId);
  const shown = readGrader(place);
  return shown && { place, shown, since: beginUndo() };
}

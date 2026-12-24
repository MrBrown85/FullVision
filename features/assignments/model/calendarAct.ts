// What a change on the calendar saves, and what it asks first. Each answers with its words and the way back, which the
// page keeps in order for its Undo.
import { readHidden, setHidden } from '../../../data-api/calendarKeep.ts';
import { isoOf } from '../../../data-api/dayNumbers.ts';
import type { GradeQuestion } from '../../../data-api/gradeQuestions.ts';
import { askDates } from '../../../data-api/gradeQuestions.ts';
import type { AssessmentId, ChangeId, ClassId, ModuleId } from '../../../data-api/ids.ts';
import { readLateWork, setLateWork } from '../../../data-api/lateWork.ts';
import { setOnWork } from '../../../data-api/workChanges.ts';
import type { LateWork } from '../../../data-api/workDates.ts';
import { moveDates, storedDates } from '../../../data-api/workDates.ts';
import type { CalendarPiece } from './calendarLayout.ts';
import type { MoveKind, PieceDates } from './calendarMoves.ts';
import { datesOf, isSameDates, moved, moveWords } from './calendarMoves.ts';

/** A change made, for the line beside the month and its Undo. */
export interface CalendarDone {
  readonly words: string;
  readonly change: ChangeId;
  /** What an Undo that comes too late names. */
  readonly title: string;
  /** Whose bar the keyboard goes to after Undo. Null for none. */
  readonly piece: AssessmentId | null;
}

const doneOf = (words: string, change: ChangeId | null, piece: CalendarPiece | null): CalendarDone | null =>
  change && { words, change, title: piece?.title || 'Untitled', piece: piece?.id ?? null };

/** Asked before a move that takes the date assigned across a term's end. */
export function askMove(classId: ClassId, piece: CalendarPiece, kind: MoveKind, by: number): GradeQuestion | null {
  const to = moved(piece, kind, by);
  const isKept = piece.hasNoAssigned && kind !== 'assigned';
  if (isKept || (to.a === piece.a && !piece.hasNoAssigned)) return null;
  return askDates(classId, [piece.id], { [piece.id]: isoOf(to.a) }, kind === 'move' ? 'Move It' : 'Change Date');
}

function saved(classId: ClassId, piece: CalendarPiece, to: PieceDates, setsAssigned: boolean): ChangeId | null {
  const now = storedDates(classId, piece.id);
  if (!now) return null;
  const day = (at: number | null) => (at === null ? '' : isoOf(at));
  return moveDates(classId, {
    [piece.id]: {
      assigned: piece.hasNoAssigned && !setsAssigned ? now.assigned : isoOf(to.a),
      due: day(to.d),
      late: to.late,
      until: day(to.until),
    },
  });
}

/** Null when nothing moves. */
export function pieceMoved(classId: ClassId, piece: CalendarPiece, kind: MoveKind, by: number): CalendarDone | null {
  const to = moved(piece, kind, by);
  const isFirst = kind === 'assigned' && piece.hasNoAssigned;
  if (isSameDates(to, datesOf(piece)) && !isFirst) return null;
  return doneOf(moveWords(piece, kind, to), saved(classId, piece, to, kind === 'assigned'), piece);
}

/** Late Work chosen for it. `until` is the day, for one of its own. */
export function lateChosen(classId: ClassId, piece: CalendarPiece, late: LateWork, until = ''): CalendarDone | null {
  const { change } = setLateWork(classId, [piece.id], late, until);
  const words = readLateWork(classId)[piece.id]?.words ?? '';
  return doneOf(`Set Late Work for “${piece.title || 'Untitled'}” to ${words}.`, change, piece);
}

export function moduleChosen(
  classId: ClassId,
  piece: CalendarPiece,
  module: { readonly id: ModuleId | ''; readonly name: string },
): CalendarDone | null {
  const change = setOnWork(classId, [piece.id], 'module', module.id);
  return doneOf(`Moved “${piece.title || 'Untitled'}” to ${module.name}.`, change, piece);
}

export const pieceHidden = (classId: ClassId, piece: CalendarPiece): CalendarDone | null =>
  doneOf(
    `Hid “${piece.title || 'Untitled'}” from the calendar.`,
    setHidden(classId, { pieces: [...readHidden(classId).pieces, piece.id] }),
    null,
  );

/** Shows one again, or with no `piece` every one. */
export function piecesShown(
  classId: ClassId,
  piece: { readonly id: AssessmentId; readonly title: string } | null,
): CalendarDone | null {
  const pieces = piece ? readHidden(classId).pieces.filter(id => id !== piece.id) : [];
  const what = piece ? `“${piece.title}”` : 'every hidden assessment';
  return doneOf(`Showing ${what} again.`, setHidden(classId, { pieces }), null);
}

export function noDueToggled(classId: ClassId): CalendarDone | null {
  const isNoDue = !readHidden(classId).isNoDue;
  const words = isNoDue ? 'Hid the pieces with no due date.' : 'Showing the pieces with no due date again.';
  return doneOf(words, setHidden(classId, { isNoDue }), null);
}

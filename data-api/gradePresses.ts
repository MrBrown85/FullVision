// What a press or a box left saves wherever work is graded: in the Grader, and in an open card on Assignments. Each answers
// with what to tell the teacher, or null for nothing.
import type { ChangeId, CheckId, RowId } from './ids.ts';
import type { RowComment } from './marking.ts';
import { giveRowComment, giveRowLevel, readBoxes, readMarked, readMarking, typeTick } from './marking.ts';
import type { Cell, Saved, Status } from './marks.ts';
import { readMark, refusedWords } from './marks.ts';
import { typeComplete, typeInBox, typeStatus } from './typed.ts';

const DOOR = {
  giveRowComment,
  giveRowLevel,
  readBoxes,
  readMark,
  readMarked,
  readMarking,
  typeComment: typeInBox,
  typeComplete,
  typeStatus,
  typeTick,
};
export type PressDoor = typeof DOOR;

/** Said at the foot of the window for a while, whoever is on the page by then. */
export interface GraderTold {
  readonly words: string;
  /** In milliseconds. */
  readonly lasts: number;
  /** What its Undo takes back (undoChange). Null for no Undo. */
  readonly change: ChangeId | null;
}

export const REFUSED_LASTS = 6000;

/** Why nothing was saved, or something done that has no Undo. Null for ''. */
export const told = (words: string): GraderTold | null =>
  words ? { words, lasts: REFUSED_LASTS, change: null } : null;

export const refusedOf = (answer: Saved): GraderTold | null => told(refusedWords(answer));

/** Puts − (-1) or + (1) on the chosen level, or takes it off. It does nothing where the level can't have it. */
export function plusMinusPicked(cell: Cell, rowId: RowId, sign: -1 | 1, door: PressDoor = DOOR): GraderTold | null {
  const { classId, studentId, assessmentId } = cell;
  const key = door.readMarked(classId, studentId, assessmentId).keys[rowId];
  const chosen = door.readMarking(classId, assessmentId)?.levels.find(level => level.key === key);
  const now = door.readMark(cell).levels[rowId];
  if (!now || !(sign === 1 ? chosen?.takesPlus : chosen?.takesMinus)) return null;
  return refusedOf(door.giveRowLevel(cell, rowId, { ...now, plusMinus: now.plusMinus === sign ? 0 : sign }));
}

export const boxTicked = (
  cell: Cell,
  rowId: RowId,
  checkId: CheckId,
  isOn: boolean,
  door: PressDoor = DOOR,
): GraderTold | null => refusedOf(door.typeTick(cell, rowId, checkId, isOn));

/** Complete or Incomplete. The one that is on comes off. */
export const markPicked = (cell: Cell, isComplete: boolean, door: PressDoor = DOOR): GraderTold | null =>
  refusedOf(door.typeComplete(cell, door.readMark(cell).complete === isComplete ? null : isComplete));

const DOUBLE_PRESS = 300;
let pressed = { on: '', at: 0 };

/** The second press of a double on Missing, Excused or Late. Asked once for each press. */
export function isDoublePress(cell: Cell, status: Status): boolean {
  const on = [cell.studentId, cell.assessmentId, status].join('|');
  const at = Date.now();
  if (pressed.on === on && at - pressed.at < DOUBLE_PRESS) return true;
  pressed = { on, at };
  return false;
}

/** Missing, Excused or Late. The one that is on comes off. The second press of a double counts for nothing. */
export const statusPicked = (cell: Cell, status: Status, door: PressDoor = DOOR): GraderTold | null =>
  isDoublePress(cell, status)
    ? null
    : refusedOf(door.typeStatus(cell, door.readMark(cell).status === status ? null : status));

/** Saves the Overall Comment, when it is left and when typing in it rests. */
export function commentLeft(cell: Cell, text: string, door: PressDoor = DOOR): GraderTold | null {
  const comment = text.trim();
  return comment === door.readBoxes(cell.classId, cell.studentId, cell.assessmentId).comment
    ? null
    : refusedOf(door.typeComment(cell, comment));
}

/** Saves a comment on a criterion or a competency, when it is left. Emptied, it is taken off. */
export function rowCommentLeft(
  cell: Cell,
  rowId: RowId,
  which: RowComment,
  text: string,
  door: PressDoor = DOOR,
): GraderTold | null {
  const { classId, studentId, assessmentId } = cell;
  const comment = text.trim();
  const saved = door.readBoxes(classId, studentId, assessmentId).rows[rowId]?.[which] ?? '';
  return comment === saved ? null : refusedOf(door.giveRowComment(cell, rowId, which, comment));
}

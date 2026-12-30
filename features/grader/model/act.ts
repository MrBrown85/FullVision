// What a press or a box left does in the Grader: the rule and the save together. Each answers with what to tell the teacher,
// or null for nothing. A key asks here too, once keys.ts has said what it means.
import { readPoints } from '../../../data-api/grading.ts';
import { readGradeUnits } from '../../../data-api/groups.ts';
import { readPaperLevels, setFromPaper } from '../../../data-api/handIn.ts';
import type { ChangeId, CheckId, RowId, StudentId } from '../../../data-api/ids.ts';
import type { RowComment } from '../../../data-api/marking.ts';
import {
  giveRowComment,
  giveRowLevel,
  readBoxes,
  readMarked,
  readMarking,
  typeTick,
} from '../../../data-api/marking.ts';
import type { Cell, LevelNumber, Saved, Status } from '../../../data-api/marks.ts';
import { readMark, refusedWords } from '../../../data-api/marks.ts';
import type { ReadingField, WindowKey } from '../../../data-api/readings.ts';
import { typeReading } from '../../../data-api/readings.ts';
import { readStudents } from '../../../data-api/students.ts';
import { typeInBox, typeComplete, typeOwnLine, typePoints, typeStatus } from '../../../data-api/typed.ts';
import type { Undone } from '../../../data-api/undo.ts';
import { changeIn, lastChange } from '../../../data-api/undo.ts';
import { LABELS } from './labels.ts';
import type { GraderPlace, QueueReads } from './queue.ts';
import { openUnit } from './queue.ts';

const DOOR = {
  giveRowComment,
  giveRowLevel,
  lastChange,
  readGradeUnits,
  readMark,
  readBoxes,
  readMarked,
  readMarking,
  readPaperLevels,
  readPoints,
  readStudents,
  setFromPaper,
  typeComment: typeInBox,
  typeComplete,
  typeOwnLine,
  typePoints,
  typeReading,
  typeStatus,
  typeTick,
};
export type GraderActs = typeof DOOR;

/** Said at the foot of the window for a while, whoever is on the page by then. */
export interface GraderTold {
  readonly words: string;
  /** In milliseconds. */
  readonly lasts: number;
  /** What its Undo takes back (undoChange). Null for no Undo. */
  readonly change: ChangeId | null;
}

/** How long after the last key an Overall Comment saves, in milliseconds. It saves when it is left too. */
export const SAVES_AFTER = 800;

const CLEARED_LASTS = 5000;
const REFUSED_LASTS = 6000;

/** Null for ''. */
export const told = (words: string): GraderTold | null =>
  words ? { words, lasts: REFUSED_LASTS, change: null } : null;

export const refusedOf = (answer: Saved): GraderTold | null => told(refusedWords(answer));

/** Picks a level by its key, or clears it when it is the one chosen. Null too for a key this rubric has no level for. */
export function levelPicked(cell: Cell, rowId: RowId, key: number, door: GraderActs = DOOR): GraderTold | null {
  const { classId, studentId, assessmentId } = cell;
  const picked = door.readMarking(classId, assessmentId)?.levels.find(level => level.key === key);
  if (!picked) return null;
  const clears = door.readMarked(classId, studentId, assessmentId).keys[rowId] === key;
  const { level, plusMinus } = picked;
  const give = () => door.giveRowLevel(cell, rowId, clears ? null : { level, plusMinus });
  const { did: saved, change } = changeIn(() => door.lastChange(classId), give);
  if (!saved.saved || !clears) return refusedOf(saved);
  return { words: LABELS.scoreCleared, lasts: CLEARED_LASTS, change };
}

/** Puts − (-1) or + (1) on the chosen level, or takes it off. It does nothing where the level can't have it. */
export function plusMinusPicked(cell: Cell, rowId: RowId, sign: -1 | 1, door: GraderActs = DOOR): GraderTold | null {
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
  door: GraderActs = DOOR,
): GraderTold | null => refusedOf(door.typeTick(cell, rowId, checkId, isOn));

/** Set Dee To: a level for each row with none, for work graded from paper. */
export function setToPicked(cell: Cell, level: LevelNumber, door: GraderActs = DOOR): GraderTold | null {
  const { did: saved, change } = changeIn(
    () => door.lastChange(cell.classId),
    () => door.setFromPaper(cell, level),
  );
  if (!saved.saved) return refusedOf(saved);
  const name = door
    .readPaperLevels(cell.classId, cell.studentId, cell.assessmentId)
    .find(at => at.level === level)?.name;
  const words = `${calledOf(cell, door)} set to ${name ?? ''}`;
  return { words, lasts: CLEARED_LASTS, change };
}

/** Complete or Incomplete. The one that is on comes off. */
export const markPicked = (cell: Cell, isComplete: boolean, door: GraderActs = DOOR): GraderTold | null =>
  refusedOf(door.typeComplete(cell, door.readMark(cell).complete === isComplete ? null : isComplete));

const DOUBLE_PRESS = 300;
let pressed = { on: '', at: 0 };

/** Missing, Excused or Late. The one that is on comes off. The second press of a double counts for nothing. */
export function statusPicked(cell: Cell, status: Status, door: GraderActs = DOOR): GraderTold | null {
  const on = [cell.studentId, cell.assessmentId, status].join('|');
  const at = Date.now();
  if (pressed.on === on && at - pressed.at < DOUBLE_PRESS) return null;
  pressed = { on, at };
  return refusedOf(door.typeStatus(cell, door.readMark(cell).status === status ? null : status));
}

/** Who a message is about: it can be read after the page has moved on. */
export function calledOf(
  { classId, studentId, assessmentId }: Cell,
  door: Pick<GraderActs, 'readGradeUnits' | 'readStudents'>,
): string {
  const unit = door.readGradeUnits(classId, assessmentId)?.find(({ members }) => members.includes(studentId));
  const student = door.readStudents(classId, 'lastName').find(({ id }) => id === studentId);
  return unit?.group || (student?.shortName ?? '');
}

/** Saves the Score box. The box then takes the saved score again (readGrader), which puts a typo back. */
export function scoreLeft(cell: Cell, text: string, door: GraderActs = DOOR): GraderTold | null {
  const { points, problem } = door.readPoints(cell, text, calledOf(cell, door));
  if (problem || points === door.readMark(cell).points) return told(problem);
  return refusedOf(door.typePoints(cell, points));
}

/** Saves one of a reading benchmark's numbers, in the window it was typed in. */
export const numberLeft = (
  cell: Cell,
  window: WindowKey,
  field: ReadingField,
  text: string,
  door: GraderActs = DOOR,
): GraderTold | null => refusedOf(door.typeReading(cell, window, field, text));

/** Saves the Overall Comment, when it is left and when typing in it rests. */
export function commentLeft(cell: Cell, text: string, door: GraderActs = DOOR): GraderTold | null {
  const comment = text.trim();
  return comment === door.readBoxes(cell.classId, cell.studentId, cell.assessmentId).comment
    ? null
    : refusedOf(door.typeComment(cell, comment));
}

/** Saves the line for one student of a group alone, as the Overall Comment is saved. Graded separately by then, they have no
    such line. */
export function ownLineLeft(cell: Cell, text: string, door: GraderActs = DOOR): GraderTold | null {
  const { own } = door.readBoxes(cell.classId, cell.studentId, cell.assessmentId);
  const words = text.trim();
  if (own === null) return notSaved();
  return words === own ? null : refusedOf(door.typeOwnLine(cell, words));
}

/** Saves a comment on a criterion or a competency, when it is left. Emptied, it is taken off. */
export function rowCommentLeft(
  cell: Cell,
  rowId: RowId,
  which: RowComment,
  text: string,
  door: GraderActs = DOOR,
): GraderTold | null {
  const { classId, studentId, assessmentId } = cell;
  const comment = text.trim();
  const saved = door.readBoxes(classId, studentId, assessmentId).rows[rowId]?.[which] ?? '';
  return comment === saved ? null : refusedOf(door.giveRowComment(cell, rowId, which, comment));
}

/** Whose mark a box left is saved to: the grade the page is on by then, so a group's words go to those still in it. Null
    once that grade is gone. Saved to who it began with, they would be copied to a group joined since. */
export function cellNow(place: GraderPlace, door: QueueReads = DOOR): Cell | null {
  const unit = openUnit(place, door);
  return unit && { classId: place.classId, assessmentId: place.assessmentId, studentId: unit.studentId };
}

/** Said when `cellNow` is null: nothing was saved. */
export const notSaved = (): GraderTold => ({ words: LABELS.notSaved, lasts: REFUSED_LASTS, change: null });

/** Who the page shows after an undo: whose grade came back. Null to stay, as for a change to other work. */
export const shownAfter = (place: GraderPlace, undone: Undone | null): StudentId | null =>
  undone?.cell?.assessmentId === place.assessmentId ? undone.cell.studentId : null;

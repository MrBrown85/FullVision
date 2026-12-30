// What a press or a box left does in the Grader: the rule and the save together. Each answers with what to tell the teacher,
// or null for nothing. A key asks here too, once keys.ts has said what it means.
import type { GraderTold, PressDoor } from '../../../data-api/gradePresses.ts';
import { REFUSED_LASTS, refusedOf, told } from '../../../data-api/gradePresses.ts';
import { readPoints } from '../../../data-api/grading.ts';
import { readGradeUnits } from '../../../data-api/groups.ts';
import { readPaperLevels, setFromPaper } from '../../../data-api/handIn.ts';
import type { RowId, StudentId } from '../../../data-api/ids.ts';
import { giveRowLevel, readBoxes, readMarked, readMarking } from '../../../data-api/marking.ts';
import type { Cell, LevelNumber } from '../../../data-api/marks.ts';
import { readMark } from '../../../data-api/marks.ts';
import type { ReadingField, WindowKey } from '../../../data-api/readings.ts';
import { typeReading } from '../../../data-api/readings.ts';
import { readStudents } from '../../../data-api/students.ts';
import { typeOwnLine, typePoints } from '../../../data-api/typed.ts';
import type { Undone } from '../../../data-api/undo.ts';
import { changeIn, lastChange } from '../../../data-api/undo.ts';
import { LABELS } from './labels.ts';
import type { GraderPlace, QueueReads } from './queue.ts';
import { openUnit } from './queue.ts';

export type { GraderTold } from '../../../data-api/gradePresses.ts';
export {
  boxTicked,
  commentLeft,
  markPicked,
  plusMinusPicked,
  refusedOf,
  rowCommentLeft,
  statusPicked,
  told,
} from '../../../data-api/gradePresses.ts';

const DOOR = {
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
  typeOwnLine,
  typePoints,
  typeReading,
};
type OwnDoor = typeof DOOR;
export type GraderActs = OwnDoor & PressDoor;

/** How long after the last key an Overall Comment saves, in milliseconds. It saves when it is left too. */
export const SAVES_AFTER = 800;

const CLEARED_LASTS = 5000;

/** Picks a level by its key, or clears it when it is the one chosen. Null too for a key this rubric has no level for. */
export function levelPicked(cell: Cell, rowId: RowId, key: number, door: OwnDoor = DOOR): GraderTold | null {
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

/** Set Dee To: a level for each row with none, for work graded from paper. */
export function setToPicked(cell: Cell, level: LevelNumber, door: OwnDoor = DOOR): GraderTold | null {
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

/** Who a message is about: it can be read after the page has moved on. */
export function calledOf(
  { classId, studentId, assessmentId }: Cell,
  door: Pick<OwnDoor, 'readGradeUnits' | 'readStudents'>,
): string {
  const unit = door.readGradeUnits(classId, assessmentId)?.find(({ members }) => members.includes(studentId));
  const student = door.readStudents(classId, 'lastName').find(({ id }) => id === studentId);
  return unit?.group || (student?.shortName ?? '');
}

/** Saves the Score box. The box then takes the saved score again (readGrader), which puts a typo back. */
export function scoreLeft(cell: Cell, text: string, door: OwnDoor = DOOR): GraderTold | null {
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
  door: OwnDoor = DOOR,
): GraderTold | null => refusedOf(door.typeReading(cell, window, field, text));

/** Saves the line for one student of a group alone, as the Overall Comment is saved. Graded separately by then, they have no
    such line. */
export function ownLineLeft(cell: Cell, text: string, door: OwnDoor = DOOR): GraderTold | null {
  const { own } = door.readBoxes(cell.classId, cell.studentId, cell.assessmentId);
  const words = text.trim();
  if (own === null) return notSaved();
  return words === own ? null : refusedOf(door.typeOwnLine(cell, words));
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

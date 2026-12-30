// What a key and the score box do to a score: the rule and the save together, in one answer. The web's grid
// (web/useGridKeys.ts) and the Mac both ask here.
import type { Assessment } from '../../../data-api/assessments.ts';
import { readAssessment } from '../../../data-api/assessments.ts';
import type { Column } from '../../../data-api/columns.ts';
import { readColumns } from '../../../data-api/columns.ts';
import { readRubricColumns } from '../../../data-api/gradebook.ts';
import type { CellShown } from '../../../data-api/grades.ts';
import { readCellShown } from '../../../data-api/grades.ts';
import type { ChangeId, RowId } from '../../../data-api/ids.ts';
import type { Cell, Saved } from '../../../data-api/marks.ts';
import { pointsProblem } from '../../../data-api/marks.ts';
import { isTakingBack, keepReturned } from '../../../data-api/returns.ts';
import { readStudents } from '../../../data-api/students.ts';
import type { RowCell } from '../../../data-api/typed.ts';
import { hasScore, typeComplete, typeLevel, typePlusMinus, typePoints, typeRowLevel } from '../../../data-api/typed.ts';
import type { Undone } from '../../../data-api/undo.ts';
import { canUndo, lastChange, undoChange } from '../../../data-api/undo.ts';
import type { View } from './gridColumns.ts';
import type { Place, Way } from './moves.ts';
import { moved, NAME, wayOf } from './moves.ts';
import type { RowTyped } from './rowTyping.ts';
import { rowEdited, rowTyped } from './rowTyping.ts';
import {
  boxStart,
  clearedWords,
  digitTyped,
  isForGrader,
  numberTyped,
  refusedWords,
  scoreTyped,
  whyKept,
} from './typing.ts';

const DOOR = {
  readAssessment,
  readColumns,
  readRubricColumns,
  readCellShown,
  readStudents,
  hasScore,
  pointsProblem,
  typeComplete,
  typeLevel,
  typePlusMinus,
  typePoints,
  typeRowLevel,
  lastChange,
  canUndo,
  undoChange,
  isTakingBack,
  keepReturned,
};
export type Acts = typeof DOOR;

/** What a box takes: points, or a level from 1 to 4. */
type BoxScoring = 'points' | 'levels';

/** The box a score is typed in, over its cell. */
export interface Box {
  /** What it holds as it opens: the digit typed, or the score. */
  readonly text: string;
  readonly scoring: BoxScoring;
  /** It opened on the score, which is selected. Otherwise the digit that opened it is typed in it. */
  readonly selects: boolean;
  /** The % shows beside points as they are typed. */
  readonly hasPercent: boolean;
  /** "Score for Lab 3". */
  readonly label: string;
}

/** What Undo takes back: a change, or a grade on its way back from the student, which stays returned. */
type Undoes = { readonly change: ChangeId } | { readonly takingBack: Cell };

/** What was just done, for as long as it can be taken back: "Score cleared for Mateo Cruz". */
export interface Told {
  readonly words: string;
  /** Null when there is nothing to take back: a list was copied. */
  readonly undoes: Undoes | null;
}

/** What a key did. */
export interface Pressed {
  /** The key was the grid's: nothing else should act on it. */
  readonly isTaken: boolean;
  readonly box: Box | null;
  /** Edit Score on work with no box here: the screen opens the Grader on it. */
  readonly opensGrader: boolean;
  /** Said beside the cell: what to press, or why nothing was saved. */
  readonly words: string;
  readonly isRefusal: boolean;
  /** The cell below is chosen next. */
  readonly goesDown: boolean;
  readonly told: Told | null;
}

const NOTHING: Pressed = {
  isTaken: false,
  box: null,
  opensGrader: false,
  words: '',
  isRefusal: false,
  goesDown: false,
  told: null,
};
const TAKEN: Pressed = { ...NOTHING, isTaken: true };
const GRADER: Pressed = { ...TAKEN, opensGrader: true };

/** Offers back the change just made. */
export function toldOf(cell: Pick<Cell, 'classId'>, words: string, door: Pick<Acts, 'lastChange'> = DOOR): Told | null {
  const change = door.lastChange(cell.classId);
  return change && { words, undoes: { change } };
}

/** Clears a score, and offers back what that changed. Nothing changed is nothing to say, and nothing to undo. */
export function clearedBy(
  cell: Cell,
  clears: () => Saved,
  door: Pick<Acts, 'lastChange' | 'readStudents'>,
): { readonly saved: Saved; readonly told: Told | null } {
  const before = door.lastChange(cell.classId);
  const saved = clears();
  const isChanged = door.lastChange(cell.classId) !== before;
  return { saved, told: isChanged ? toldOf(cell, clearedWords(nameOf(cell, door)), door) : null };
}

/** A student's name, for what is said of their row or their score. */
export const nameOf = (
  { classId, studentId }: Pick<Cell, 'classId' | 'studentId'>,
  door: Pick<Acts, 'readStudents'>,
): string => door.readStudents(classId, 'lastName').find(({ id }) => id === studentId)?.name ?? '';

function boxOf(assessment: Assessment, shown: CellShown, key: string | null, hasPercent: boolean): Box {
  return {
    text: key ?? boxStart(shown),
    scoring: assessment.scoring === 'points' ? 'points' : 'levels',
    selects: key === null,
    hasPercent,
    label: `Score for ${assessment.title}`,
  };
}

/** What a save answers with: where to go, or why it wasn't saved. */
function after(saved: Saved | null, goesDown: boolean): Pressed {
  const words = saved ? refusedWords(saved) : '';
  return { ...TAKEN, words, isRefusal: words !== '', goesDown: goesDown && saved?.saved === true };
}

const DELETES: readonly (string | null)[] = ['Backspace', 'Delete'];

/** In Scores a digit opens the box, or the cell says what to press, and Delete clears the score. No key means Edit Score: the
    box opens on the score. */
function inScores(cell: Cell, assessment: Assessment, key: string | null, door: Acts): Pressed {
  if (key === null && isForGrader(assessment)) return GRADER;
  const shown = door.readCellShown(cell.classId, cell.studentId, cell.assessmentId);
  if (DELETES.includes(key)) {
    const words = whyKept(assessment, shown);
    return words ? { ...TAKEN, words } : clear({ ...cell, rowId: null }, assessment, door);
  }
  const digit = key ?? '1';
  if (!/^[0-9]$/.test(digit)) return NOTHING;
  const typed = digitTyped(digit, assessment, shown);
  return 'tip' in typed ? { ...TAKEN, words: typed.tip } : { ...TAKEN, box: boxOf(assessment, shown, key, false) };
}

/** `row`: only its level. None: every level the work has. */
function clear(at: RowCell, assessment: Assessment, door: Acts, row: Column | null = null): Pressed {
  if (!door.hasScore(at)) return TAKEN;
  const clears = () =>
    assessment.scoring === 'points'
      ? door.typePoints(at, null)
      : assessment.scoring === 'complete'
        ? door.typeComplete(at, null)
        : row
          ? door.typeRowLevel(at, row.rowId, null)
          : door.typeLevel(at, null);
  const { saved, told } = clearedBy(at, clears, door);
  return { ...after(saved, false), told };
}

/** A level or a mark saves at once and goes down. + and − stay. */
function saved(
  typed: Exclude<RowTyped, { tip: string } | { opensWith: string } | { clears: true }>,
  at: RowCell,
  row: Column,
  door: Acts,
) {
  if ('level' in typed) return after(door.typeRowLevel(at, row.rowId, typed.level), true);
  if ('complete' in typed) return after(door.typeComplete(at, typed.complete), true);
  return after(door.typePlusMinus(at, row.rowId, typed.sign), false);
}

function inCompetencies(cell: Cell, assessment: Assessment, row: Column, key: string | null, door: Acts): Pressed {
  if (key === null && (row.takes === 'nothing' || assessment.scoring === 'dibels')) return GRADER;
  const shown = door.readCellShown(cell.classId, cell.studentId, cell.assessmentId);
  const typed = key === null ? rowEdited(assessment, row, shown) : rowTyped(key, assessment, row, shown);
  if (!typed) return NOTHING;
  if ('tip' in typed) return { ...TAKEN, words: typed.tip };
  if ('opensWith' in typed) return { ...TAKEN, box: boxOf(assessment, shown, key, true) };
  const at = { ...cell, rowId: row.takes === 'piece' ? null : row.rowId };
  return 'clears' in typed ? clear(at, assessment, door, row) : saved(typed, at, row, door);
}

/** Why a score takes no typing, for a column typed down from its title. '1' is a score on any work that can be typed. */
function whyNoBox(cell: Cell, assessment: Assessment, row: Column | undefined, door: Acts): Pressed {
  const shown = door.readCellShown(cell.classId, cell.studentId, cell.assessmentId);
  const typed = row ? rowTyped('1', assessment, row, shown) : digitTyped('1', assessment, shown);
  return { ...TAKEN, words: typed && 'tip' in typed ? typed.tip : '' };
}

/** A key on a score. `rowId` is its column's in Competencies. A null key is Edit Score, from the cell's menu. Return and
    Space open the Grader, so the screen asks here only while a column is typed down: `words` say why this one has no box. */
export function keyPressed(
  view: View,
  cell: Cell,
  rowId: RowId | null,
  key: string | null,
  door: Acts = DOOR,
): Pressed {
  const assessment = door.readAssessment(cell.classId, cell.assessmentId);
  if (!assessment) return NOTHING;
  const isReturn = key === 'Enter' || key === ' ';
  if (view === 'scores')
    return isReturn ? whyNoBox(cell, assessment, undefined, door) : inScores(cell, assessment, key, door);
  const [columns = []] = door.readColumns(cell.classId, [cell.assessmentId], door.readRubricColumns(cell.classId), []);
  const row = columns.find(column => column.rowId === rowId);
  if (isReturn) return whyNoBox(cell, assessment, row, door);
  return row ? inCompetencies(cell, assessment, row, key, door) : NOTHING;
}

/** Saves what was typed in the box, even the score it opened on. Answers with what to tell the teacher, named, since Return has gone on to the next student
    by the time it is read. '' when there is nothing to say: it saved, was not typed in, holds a typo, or is blank with no
    score to clear. */
export function boxDone(cell: Cell, text: string, isTyped: boolean, scoring: BoxScoring, door: Acts = DOOR): string {
  const score = scoreTyped(text, isTyped, scoring);
  if (!score || (!text.trim() && !door.hasScore({ ...cell, rowId: null }))) return '';
  const words =
    score.scoring === 'levels'
      ? refusedWords(door.typeLevel(cell, score.level))
      : (score.points !== null && door.pointsProblem(cell, numberTyped(text))) ||
        refusedWords(door.typePoints(cell, score.points));
  return words && `${nameOf(cell, door)}: ${words}`;
}

/** Which way a key goes on from the box: Return down, and Tab across. */
export const boxWay = (key: string, hasShift: boolean): Way | null =>
  key === 'Enter' ? 'down' : key === 'Tab' ? wayOf(key, hasShift) : null;

/** The next score that way. Null for none: a name takes no score, and the last row or column has none after it. */
export function boxNext(at: Place, way: Way, rows: number, columns: number): Place | null {
  const next = moved(at, way, rows, columns);
  return next.column !== NAME && (next.row !== at.row || next.column !== at.column) ? next : null;
}

/** Where the keyboard goes once the box is done with. */
export interface BoxLeft {
  /** False for Escape, which leaves the score as it was. */
  readonly saves: boolean;
  /** The cell to choose next. Null to stay. */
  readonly place: Place | null;
  /** The next cell's box opens too, where it takes a typed score (keyPressed with no key). */
  readonly opensNext: boolean;
}

/** Going on from a box opens the next one in Scores alone. */
export const opensNext = (view: View): boolean => view === 'scores';

/** Return saves and goes down, Tab goes across, Escape leaves the score, and '' is a click somewhere else, which saves. */
export function boxLeft(view: View, at: Place, key: string, hasShift: boolean, rows: number, columns: number): BoxLeft {
  const way = boxWay(key, hasShift);
  const place = way && boxNext(at, way, rows, columns);
  return { saves: key !== 'Escape', place, opensNext: place !== null && opensNext(view) };
}

/** Whether what was told can still be taken back. */
export function toldStands(told: Told, door: Acts = DOOR): boolean {
  const { undoes } = told;
  if (!undoes) return true;
  if ('change' in undoes) return door.canUndo(undoes.change);
  const { classId, assessmentId, studentId } = undoes.takingBack;
  return door.isTakingBack(classId, assessmentId, studentId);
}

/** Undo on what was told. Answers with the cell that came back, to show it. */
export function toldBack(told: Told, door: Acts = DOOR): Undone | null {
  const { undoes } = told;
  if (undoes && 'change' in undoes) return door.undoChange(undoes.change);
  if (undoes) door.keepReturned();
  return null;
}

// A score typed straight into a cell of the Gradebook, or cleared from it, and every save undo.ts can take back.
import { canGoOn, canUndo, dropChange, lastChange } from '../data-api/undo.ts';
import { signOn } from '../layer/grades/scale.ts';
import type { Whose } from '../layer/limits.ts';
import { readAssessment } from './assessments.ts';
import { gradedWith, isWithGroup } from './groups.ts';
import type { ChangeId, RowId } from './ids.ts';
import type { Cell, LevelNumber, Saved, Status } from './marks.ts';
import { giveTo, readMark, refusal, rowAt, setComment, setComplete, setPoints, setStatus } from './marks.ts';
import { changesOf, clear, isLocked, keepPress } from './pressed.ts';
import { markOn, rowsSeparate } from './separate.ts';

/** A cell, and the row of the work it shows where it shows only one: a competency, or a rubric's criterion. */
export interface RowCell extends Cell {
  readonly rowId: RowId | null;
}

/** Saves a score so that it can be undone: one row's, or the whole work's. */
export function undoably(cell: Cell, write: () => Saved, rowId: RowId | null = null): Saved {
  if (!refusal(cell) && isLocked(cell)) return { saved: false, why: 'locked' };
  const { saved, changes } = changesOf(write);
  if (changes.length) keepPress({ classId: cell.classId, cell: { ...cell, rowId }, isScore: true }, changes);
  return saved;
}

/** Missing, Excused or Late, or null to take it off. */
export function typeStatus(cell: Cell, status: Status | null): Saved {
  const { saved, changes } = changesOf(() => setStatus(cell, status));
  if (changes.length) keepPress({ classId: cell.classId, cell: { ...cell, rowId: null } }, changes);
  return saved;
}

/** The comment last saved. `box`: which. `changes`: each save of it since it was begun. */
let typing: { readonly change: ChangeId; readonly box: string; readonly changes: readonly string[] } | null = null;

/** Whom a comment typed here is for: words for one student, and then for their group, are not one step to undo. */
const audienceOf = (cell: RowCell, whose?: Whose): readonly string[] => [
  ...gradedWith(cell),
  whose ?? (isWithGroup(cell) && !isLocked(cell) ? 'group' : 'student'),
  ...rowsSeparate(cell),
];

/** A comment is saved each time typing rests. Those saves are one step to undo while they are for the same students,
    nothing else is saved between, and the Grader has not been opened between. */
function typeWords(cell: RowCell, which: string, write: () => Saved, whose?: Whose): Saved {
  const { classId, studentId, assessmentId, rowId } = cell;
  // Missing and Excused work takes an Overall Comment, but no comment on a row.
  if (rowId !== null && !refusal(cell) && isLocked(cell)) return { saved: false, why: 'locked' };
  const box = [classId, studentId, assessmentId, rowId ?? '', which, ...audienceOf(cell, whose)].join('|');
  const last = lastChange(classId);
  const isOn = last !== null && typing?.change === last && typing.box === box && canGoOn(last) && canUndo(last);
  const { saved, changes } = changesOf(write);
  if (!changes.length) return saved;
  const all = [...((isOn && typing?.changes) || []), ...changes];
  if (isOn) dropChange(last);
  typing = { change: keepPress({ classId, cell, isScore: rowId !== null }, all), box, changes: all };
  return saved;
}

/** The Overall Comment. */
export const typeComment = (cell: Cell, comment: string): Saved =>
  typeWords({ ...cell, rowId: null }, 'overall', () => setComment(cell, comment));

/** The Overall Comment, from the box of whoever is graded together: a group's is for the group. */
export function typeInBox(cell: Cell, comment: string): Saved {
  const whose = isWithGroup(cell) ? 'group' : undefined;
  return typeWords({ ...cell, rowId: null }, 'overall', () => setComment(cell, comment, whose), whose);
}

/** The line for this student alone, beside their group's Overall Comment. */
export const typeOwnLine = (cell: Cell, comment: string): Saved =>
  typeWords({ ...cell, rowId: null }, 'own', () => setComment(cell, comment, 'student'), 'student');

/** The Note for the Report. */
export const typeNote = (cell: Cell, write: () => Saved): Saved => typeWords({ ...cell, rowId: null }, 'report', write);

/** A comment on one row. Missing and Excused work takes none. */
export const typeRowComment = (cell: Cell, rowId: RowId, which: string, write: () => Saved): Saved =>
  typeWords({ ...cell, rowId }, which, write);

const rowsOf = ({ classId, assessmentId }: Cell): readonly RowId[] =>
  readAssessment(classId, assessmentId)?.rows.map(({ id }) => id) ?? [];

/** The same level on each of these rows, with no + or −. */
const onRows = (cell: Cell, rows: readonly RowId[], level: LevelNumber | null, sign = 0) =>
  rows.map(row => ({ part: 'level' as const, ...rowAt(cell, row), put: level && { level, sign } }));

/** One level, given to every competency of the work. Null clears them. */
export function typeLevel(cell: Cell, level: LevelNumber | null): Saved {
  const isOnRubric = readAssessment(cell.classId, cell.assessmentId)?.onRubric;
  const why = refusal(cell, 'levels') ?? (isOnRubric ? 'wrong kind of mark' : null);
  return undoably(cell, () => giveTo(cell, why, onRows(cell, rowsOf(cell), level)));
}

/** Why a level can't be typed on this row, or null. */
const rowRefusal = (cell: Cell, rowId: RowId) =>
  refusal(cell, 'levels') ?? (rowsOf(cell).includes(rowId) ? null : 'not found');

/** A level on one competency or criterion. It takes off a + or −. Null clears it. */
export const typeRowLevel = (cell: Cell, rowId: RowId, level: LevelNumber | null): Saved =>
  undoably(cell, () => giveTo(cell, rowRefusal(cell, rowId), onRows(cell, [rowId], level)), rowId);

/** Puts a + (1) or − (-1) on a row's level, or takes it off when it is there. Null when that level can't have it: there is
    no level, or it is Extending and can't go higher. */
export function typePlusMinus(cell: Cell, rowId: RowId, sign: 1 | -1): Saved | null {
  const now = readMark(cell).levels[rowId];
  const next = now?.plusMinus === sign ? 0 : sign;
  if (!now || signOn(now.level, next) !== next) return null;
  return undoably(cell, () => giveTo(cell, rowRefusal(cell, rowId), onRows(cell, [rowId], now.level, next)), rowId);
}

/** Whether there is a score to clear, or a rubric's ticks. On one row, only that row's score. A level left on a competency
    the work no longer has is not shown, so it is not one. */
export function hasScore(cell: RowCell): boolean {
  const { levels, points, complete } = readMark(cell);
  if (cell.rowId !== null) return levels[cell.rowId] !== undefined;
  const isScored = Object.keys(levels).length > 0 || points !== null || complete !== null;
  return isScored || Object.values(markOn(cell).parts).some(({ part }) => part === 'tick');
}

/** Takes off the score, and with it a rubric's ticks and each row's own comments. The Overall Comment and the Note for
    the Report stay, and so does Late. The score kept under Missing or Excused is not cleared. */
export const clearScore = (cell: Cell): Saved =>
  undoably(cell, () => {
    const why = refusal(cell);
    return why ? { saved: false, why } : clear(cell);
  });

/** Complete, Incomplete, or null to clear it. */
export const typeComplete = (cell: Cell, complete: boolean | null): Saved =>
  undoably(cell, () => setComplete(cell, complete));

/** Points, or null to clear them. */
export const typePoints = (cell: Cell, points: number | null): Saved => undoably(cell, () => setPoints(cell, points));

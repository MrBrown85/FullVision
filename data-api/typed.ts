// A score typed straight into a cell of the Gradebook, or cleared from it, and every save undo.ts can take back.
import { readAssessment } from './assessments.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { ChangeId, RowId } from './ids.ts';
import './layer.ts';
import { clearCell } from '../shared/cell-copy.ts';
import { isScoreEntered, normalizeScoreMod, scoreTagIds } from '../shared/constants.ts';
import { _saveScoresOnce } from '../shared/data-local-copies.ts';
import { isLinkedGroupMember } from '../shared/data-scoring.ts';
import { scoreTypeFor } from '../shared/data-write-scores.ts';
import { courseToday } from '../shared/data.ts';
import { Grader } from '../shared/grader.ts';
import type { Cell, LevelNumber, Saved, Status } from './marks.ts';
import { readMark, refusal, save, setComment, setComplete, setPoints, setStatus } from './marks.ts';
import { changedIn, entriesOf, type Held, holdNow, isAs, isNewerBeside, putAsLeft, putBack, ticksOf } from './held.ts';
import { pieceOf } from './piece.ts';
import { canGoOn, canUndo, dropChange, lastChange, remember } from './undo.ts';

/** A cell, and the row of the work it shows where it shows only one: a competency, or a rubric's criterion. */
export interface RowCell extends Cell {
  readonly rowId: RowId | null;
}

/** Saves, and keeps what it changed as it was, so that each of those can be put back while none has changed again. */
function remembered(
  cell: Cell,
  write: () => Saved,
  rowId: RowId | null,
  isOnRows: boolean,
  was = holdNow(cell),
  isAgain = false,
): Saved {
  const { classId, studentId, assessmentId } = cell;
  // Missing and Excused work takes a status and an Overall Comment, but no score and no comment on a row.
  const isHeld = () => isOnRows && readMark(cell).locked;
  if (!refusal(cell) && isHeld()) return { saved: false, why: 'locked' };
  const saved = write();
  if (!saved.saved) return saved;
  const left = holdNow(cell, was.students);
  const changed = changedIn(was, left);
  // Nothing to take back, unless this is done again: then it is still the step to undo next.
  if (!changed.length && !isAgain) return saved;
  remember({
    classId,
    cell: { classId, studentId, assessmentId, rowId },
    stands: () => !refusal(cell) && isAs(cell, left, changed),
    isHeld,
    takeBack: () => {
      putBack(cell, was, left, changed);
      const back = holdNow(cell, was.students);
      // Done again, it writes over what it had not changed too: every row, for the whole work.
      const isSafe = () => isAs(cell, back, changed) && !(isOnRows && isNewerBeside(cell, left, changed, rowId));
      const again = () => {
        const saved = write();
        if (saved.saved && !isOnRows) putAsLeft(cell, back, left, changed);
        return saved;
      };
      return () => isSafe() && remembered(cell, again, rowId, isOnRows, holdNow(cell), true).saved;
    },
  });
  return saved;
}

/** Saves a score so that it can be undone: one row's, or the whole work's. */
export const undoably = (cell: Cell, write: () => Saved, rowId: RowId | null = null): Saved =>
  remembered(cell, write, rowId, true);

/** Missing, Excused or Late, or null to take it off. */
export const typeStatus = (cell: Cell, status: Status | null): Saved =>
  remembered(cell, () => setStatus(cell, status), null, false);

/** The comment last saved: what its cell held before it was begun, and as that save left it. `box`: which comment. */
let typing: { readonly change: ChangeId; readonly box: string; readonly was: Held; readonly left: Held } | null = null;

/** A comment is saved each time typing rests. Those saves are one step to undo while nothing else is saved between, and
    the Grader has not been opened, nor the grade returned, between. */
function typeWords({ rowId, ...cell }: RowCell, which: string, write: () => Saved): Saved {
  const box = [cell.classId, cell.studentId, cell.assessmentId, rowId ?? '', which].join('|');
  const last = lastChange(cell.classId);
  const isOn = last !== null && typing?.change === last && typing.box === box && canGoOn(last) && canUndo(last);
  const begun =
    isOn && typing && !changedIn(typing.left, holdNow(cell, typing.was.students)).length ? typing.was : null;
  const was = begun ?? holdNow(cell);
  const saved = remembered(cell, write, rowId, rowId !== null, was);
  if (!saved.saved) return saved;
  const change = lastChange(cell.classId); // still `last` when the comment is back to what it was
  if (begun && last) dropChange(last);
  typing = change && change !== last ? { change, box, was, left: holdNow(cell, was.students) } : null;
  return saved;
}

/** The Overall Comment. */
export const typeComment = (cell: Cell, comment: string): Saved =>
  typeWords({ ...cell, rowId: null }, 'overall', () => setComment(cell, comment));

/** The Overall Comment, from the box of whoever is graded together: a group's is for the group. */
export const typeInBox = (cell: Cell, comment: string): Saved => typeComment(cell, comment);

/** The line for this student alone, beside their group's Overall Comment. The old layer keeps none (`Boxes.own`). */
export const typeOwnLine = (cell: Cell, _comment: string): Saved => ({
  saved: false,
  why: refusal(cell) ?? 'not found',
});

/** The Note for the Report. */
export const typeNote = (cell: Cell, write: () => Saved): Saved => typeWords({ ...cell, rowId: null }, 'report', write);

/** A comment on one row. Missing and Excused work takes none. */
export const typeRowComment = (cell: Cell, rowId: RowId, which: string, write: () => Saved): Saved =>
  typeWords({ ...cell, rowId }, which, write);

/** Gives a level to some of the work's rows. It is dated the day of the work. On work with no date it is dated `undated`,
    or with '' it keeps the day it had, and a new one is dated today. */
function giveLevel(cell: Cell, rows: readonly string[], level: LevelNumber | null, undated: string) {
  const { classId, studentId, assessmentId } = cell;
  const piece = pieceOf(classId, assessmentId) ?? {};
  const type = textOf(scoreTypeFor(piece));
  const day = textOf(piece['date']) || undated;
  return rows
    .map((id): unknown => Grader.typeLevel(classId, studentId, assessmentId, id, level ?? 0, day, type, ''))
    .every(answer => answer !== false);
}

/** One level, given to every competency of the work. Null clears them. */
export function typeLevel(cell: Cell, level: LevelNumber | null): Saved {
  const { classId, studentId, assessmentId } = cell;
  const why = readAssessment(classId, assessmentId)?.onRubric ? 'wrong kind of mark' : null;
  const rows = listOf(scoreTagIds(pieceOf(classId, assessmentId) ?? {}, classId)).map(textOf);
  const give = () => giveLevel(cell, rows, level, courseToday(classId));
  // A group's mark is copied to its members after each row, from the scores as saved: they are saved each time.
  const write = isLinkedGroupMember(classId, assessmentId, studentId) ? give : () => _saveScoresOnce(classId, give);
  return undoably(cell, () => save(cell, refusal(cell, 'levels') ?? why, write));
}

/** Why a level can't be typed on this row, or null. */
function rowRefusal(cell: Cell, rowId: RowId) {
  const rows = listOf(scoreTagIds(pieceOf(cell.classId, cell.assessmentId) ?? {}, cell.classId));
  return refusal(cell, 'levels') ?? (rows.includes(rowId) ? null : 'not found');
}

/** A level on one competency or criterion. It takes off a + or −. Null clears it. */
export const typeRowLevel = (cell: Cell, rowId: RowId, level: LevelNumber | null): Saved =>
  undoably(cell, () => save(cell, rowRefusal(cell, rowId), () => giveLevel(cell, [rowId], level, '')), rowId);

/** Puts a + (1) or − (-1) on a row's level, or takes it off when it is there. Null when that level can't have it: there is
    no level, or it is Extending and can't go higher. */
export function typePlusMinus(cell: Cell, rowId: RowId, sign: 1 | -1): Saved | null {
  const { classId, studentId, assessmentId } = cell;
  const now = readMark(cell).levels[rowId];
  const next = now?.plusMinus === sign ? 0 : sign;
  if (!now || normalizeScoreMod(now.level, next) !== next) return null;
  const row = fieldsOf(entriesOf(cell).find(entry => fieldsOf(entry)['tagId'] === rowId));
  const piece = pieceOf(classId, assessmentId) ?? {};
  const day = textOf(piece['date']); // with none, the level keeps the day it had
  const [type, note] = [textOf(scoreTypeFor(piece)), textOf(row['note'])];
  const write = (): unknown =>
    Grader.typePlusMinus(classId, studentId, assessmentId, rowId, now.level, day, type, note, next);
  return undoably(cell, () => save(cell, rowRefusal(cell, rowId), write), rowId);
}

/** Whether there is a score to clear, or a rubric's ticks. On one row, only that row's score. A level left on a competency
    the work no longer has is not shown, so it is not one. */
export function hasScore(cell: RowCell): boolean {
  const piece = pieceOf(cell.classId, cell.assessmentId) ?? {};
  const rows = readAssessment(cell.classId, cell.assessmentId)?.rows ?? []; // none for points and Complete work
  const scored = entriesOf(cell)
    .map(fieldsOf)
    .filter(entry => isScoreEntered(piece, entry))
    .filter(entry => !rows.length || rows.some(({ id }) => id === entry['tagId']));
  if (cell.rowId !== null) return scored.some(entry => entry['tagId'] === cell.rowId);
  return scored.length > 0 || ticksOf(cell).length > 0;
}

/** Takes off the score, and with it a rubric's ticks and each row's own comments. The Overall Comment and the Note for
    the Report stay, and so does Late. The score kept under Missing or Excused is not cleared. */
export const clearScore = (cell: Cell): Saved =>
  undoably(cell, () => save(cell, refusal(cell), () => clearCell(cell.classId, cell.studentId, cell.assessmentId)));

/** Complete, Incomplete, or null to clear it. */
export const typeComplete = (cell: Cell, complete: boolean | null): Saved =>
  undoably(cell, () => setComplete(cell, complete));

/** Points, or null to clear them. */
export const typePoints = (cell: Cell, points: number | null): Saved => undoably(cell, () => setPoints(cell, points));

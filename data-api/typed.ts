// A score typed straight into a cell of the Gradebook, or cleared from it. undo.ts takes either back.
import { readAssessment } from './assessments.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { RowId } from './ids.ts';
import './layer.ts';
import { cellEntries, clearCell, putCellBack } from '../shared/cell-copy.ts';
import { isScoreEntered, normalizeScoreMod, scoreTagIds } from '../shared/constants.ts';
import { _saveScoresOnce } from '../shared/data-local-copies.ts';
import { getRubricCheckIds } from '../shared/data-rubrics.ts';
import { isLinkedGroupMember } from '../shared/data-scoring.ts';
import { scoreTypeFor } from '../shared/data-write-scores.ts';
import { courseToday } from '../shared/data.ts';
import { Grader } from '../shared/grader.ts';
import type { Cell, LevelNumber, Saved } from './marks.ts';
import { readMark, refusal, save, setComplete, setPoints } from './marks.ts';
import { pieceOf } from './piece.ts';
import { remember } from './undo.ts';

/** A cell, and the row of the work it shows where it shows only one: a competency, or a rubric's criterion. */
export interface RowCell extends Cell {
  readonly rowId: RowId | null;
}

const entriesOf = ({ classId, studentId, assessmentId }: Cell): readonly unknown[] =>
  cellEntries(classId, studentId, assessmentId);

const ticksOf = ({ classId, studentId, assessmentId }: Cell): readonly string[] =>
  listOf(getRubricCheckIds(classId, studentId, assessmentId)).map(textOf);

const WORDS = ['note', 'reportNote', 'critNote', 'critBeyond'] as const;

/** The cell's marks and comments, or one row's, in words that can be compared. An entry with neither is the same as
    none. */
function stateOf(cell: Cell, rowId: RowId | null): string {
  const piece = pieceOf(cell.classId, cell.assessmentId) ?? {};
  const marks = entriesOf(cell)
    .map(fieldsOf)
    .filter(entry => rowId === null || entry['tagId'] === rowId)
    .filter(entry => isScoreEntered(piece, entry) || WORDS.some(word => entry[word]))
    .map(({ tagId, score, mod, ...rest }) => {
      return [textOf(tagId), numberOf(score), numberOf(mod) ?? 0, ...WORDS.map(word => textOf(rest[word]))];
    });
  return JSON.stringify(marks.sort(([a], [b]) => String(a).localeCompare(String(b))));
}

/** Saves, and keeps what the cell held so it can be put back while nothing else has changed what was saved: on one row,
    that row alone. */
function undoably(cell: Cell, write: () => Saved, rowId: RowId | null = null): Saved {
  const { classId, studentId, assessmentId } = cell;
  // Missing or Excused work keeps the score it had until the status is off.
  if (!refusal(cell) && readMark(cell).locked) return { saved: false, why: 'locked' };
  const [before, ticks, was] = [entriesOf(cell), ticksOf(cell), stateOf(cell, rowId)];
  const saved = write();
  if (!saved.saved) return saved;
  const left = stateOf(cell, rowId);
  const ticksOff = ticks.filter(tick => !ticksOf(cell).includes(tick));
  if (left === was && !ticksOff.length) return saved; // nothing changed, so there is nothing to take back
  remember({
    classId,
    cell: { classId, studentId, assessmentId, rowId },
    stands: () => !refusal(cell) && stateOf(cell, rowId) === left,
    isHeld: () => readMark(cell).locked,
    takeBack: () => {
      putCellBack(classId, studentId, assessmentId, rowId, before, ticksOff);
      const back = stateOf(cell, rowId);
      return () => stateOf(cell, rowId) === back && undoably(cell, write, rowId).saved;
    },
  });
  return saved;
}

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

/** Takes off the score, and a rubric's ticks with it. The comments stay, and so does Late. The score kept under Missing
    or Excused is not cleared. */
export const clearScore = (cell: Cell): Saved =>
  undoably(cell, () => save(cell, refusal(cell), () => clearCell(cell.classId, cell.studentId, cell.assessmentId)));

/** Complete, Incomplete, or null to clear it. */
export const typeComplete = (cell: Cell, complete: boolean | null): Saved =>
  undoably(cell, () => setComplete(cell, complete));

/** Points, or null to clear them. */
export const typePoints = (cell: Cell, points: number | null): Saved => undoably(cell, () => setPoints(cell, points));

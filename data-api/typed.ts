// A score typed straight into a cell of the Gradebook, or cleared from it, and taking either back.
import { readAssessment } from './assessments.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { ClassId, RowId } from './ids.ts';
import {
  cellEntries,
  clearCell,
  courseToday,
  getPointsScore,
  getRubricCheckIds,
  Grader,
  isScoreEntered,
  normalizeScoreMod,
  pointsPossibleFor,
  putCellBack,
  refusedPointsText,
  scoreTagIds,
  scoreTypeFor,
} from './layer.ts';
import type { Cell, LevelNumber, Saved } from './marks.ts';
import { readMark, refusal, save, setComplete, setPoints } from './marks.ts';
import { pieceOf } from './piece.ts';

/** A cell, and the row of the work it shows where it shows only one: a competency, or a rubric's criterion. */
export interface RowCell extends Cell {
  readonly rowId: RowId | null;
}

/** What a change replaced, and what it left. */
interface Change {
  readonly cell: RowCell;
  readonly before: readonly unknown[];
  readonly ticks: readonly string[];
  readonly left: string;
}

const KEPT = 50;
const done: Change[] = [];

const entriesOf = ({ classId, studentId, assessmentId }: Cell): readonly unknown[] =>
  cellEntries(classId, studentId, assessmentId);

const ticksOf = ({ classId, studentId, assessmentId }: Cell): readonly string[] =>
  listOf(getRubricCheckIds(classId, studentId, assessmentId)).map(textOf);

const WORDS = ['note', 'reportNote', 'critNote', 'critBeyond'] as const;

/** The cell's marks and comments in words that can be compared. An entry with neither is the same as none. */
function stateOf(cell: Cell): string {
  const piece = pieceOf(cell.classId, cell.assessmentId) ?? {};
  const marks = entriesOf(cell)
    .map(fieldsOf)
    .filter(entry => isScoreEntered(piece, entry) || WORDS.some(word => entry[word]))
    .map(({ tagId, score, mod, ...rest }) => {
      return [textOf(tagId), numberOf(score), numberOf(mod) ?? 0, ...WORDS.map(word => textOf(rest[word]))];
    });
  return JSON.stringify(marks.sort(([a], [b]) => String(a).localeCompare(String(b))));
}

function remember(cell: Cell, write: () => Saved, rowId: RowId | null = null): Saved {
  const [before, ticks] = [entriesOf(cell), ticksOf(cell)];
  const saved = write();
  if (saved.saved) done.push({ cell: { ...cell, rowId }, before, ticks, left: stateOf(cell) });
  if (done.length > KEPT) done.shift();
  return saved;
}

/** Gives a level to some of the work's rows. It is dated the day of the work, or today in the class. */
function giveLevel({ classId, studentId, assessmentId }: Cell, rows: readonly string[], level: LevelNumber | null) {
  const piece = pieceOf(classId, assessmentId) ?? {};
  const type = textOf(scoreTypeFor(piece));
  const day = textOf(piece['date']) || courseToday(classId);
  return rows
    .map((id): unknown => Grader.typeLevel(classId, studentId, assessmentId, id, level ?? 0, day, type, ''))
    .every(answer => answer !== false);
}

/** One level, given to every competency of the work. Null clears them. */
export function typeLevel(cell: Cell, level: LevelNumber | null): Saved {
  const { classId, assessmentId } = cell;
  const why = readAssessment(classId, assessmentId)?.onRubric ? 'wrong kind of mark' : null;
  const rows = listOf(scoreTagIds(pieceOf(classId, assessmentId) ?? {}, classId)).map(textOf);
  return remember(cell, () => save(cell, refusal(cell, 'levels') ?? why, () => giveLevel(cell, rows, level)));
}

/** Why a level can't be typed on this row, or null. */
function rowRefusal(cell: Cell, rowId: RowId) {
  const rows = listOf(scoreTagIds(pieceOf(cell.classId, cell.assessmentId) ?? {}, cell.classId));
  return refusal(cell, 'levels') ?? (rows.includes(rowId) ? null : 'not found');
}

/** A level on one competency or criterion. It takes off a + or −. Null clears it. */
export const typeRowLevel = (cell: Cell, rowId: RowId, level: LevelNumber | null): Saved =>
  remember(cell, () => save(cell, rowRefusal(cell, rowId), () => giveLevel(cell, [rowId], level)), rowId);

/** Puts a + (1) or − (-1) on a row's level, or takes it off when it is there. Null when that level can't have it: there is
    no level, or it is Extending and can't go higher. */
export function typePlusMinus(cell: Cell, rowId: RowId, sign: 1 | -1): Saved | null {
  const { classId, studentId, assessmentId } = cell;
  const now = readMark(cell).levels[rowId];
  const next = now?.plusMinus === sign ? 0 : sign;
  if (!now || normalizeScoreMod(now.level, next) !== next) return null;
  const row = fieldsOf(entriesOf(cell).find(entry => fieldsOf(entry)['tagId'] === rowId));
  const piece = pieceOf(classId, assessmentId) ?? {};
  const day = textOf(piece['date']) || courseToday(classId);
  const [type, note] = [textOf(scoreTypeFor(piece)), textOf(row['note'])];
  const write = (): unknown =>
    Grader.typePlusMinus(classId, studentId, assessmentId, rowId, now.level, day, type, note, next);
  return remember(cell, () => save(cell, rowRefusal(cell, rowId), write), rowId);
}

/** Complete, Incomplete, or null to clear it. */
export const typeComplete = (cell: Cell, complete: boolean | null): Saved =>
  remember(cell, () => setComplete(cell, complete));

export const typePoints = (cell: Cell, points: number | null): Saved => remember(cell, () => setPoints(cell, points));

/** Whether there is a score to clear, or a rubric's ticks. On one row, only that row's score. */
export function hasScore(cell: RowCell): boolean {
  const piece = pieceOf(cell.classId, cell.assessmentId) ?? {};
  const scored = entriesOf(cell)
    .map(fieldsOf)
    .filter(entry => isScoreEntered(piece, entry));
  if (cell.rowId !== null) return scored.some(entry => entry['tagId'] === cell.rowId);
  return scored.length > 0 || ticksOf(cell).length > 0;
}

/** Takes off the score, and a rubric's ticks with it. The comments stay, and so does Missing, Excused or Late. */
export const clearScore = (cell: Cell): Saved =>
  remember(cell, () => save(cell, refusal(cell), () => clearCell(cell.classId, cell.studentId, cell.assessmentId)));

/** Why typed points can't be saved, in words for the teacher. '' when they can. */
export function pointsProblem(cell: Cell, points: number): string {
  const { classId, studentId, assessmentId } = cell;
  const total = numberOf(pointsPossibleFor(classId, studentId, pieceOf(classId, assessmentId) ?? {})) ?? 0;
  return refusedPointsText(points, total, numberOf(getPointsScore(classId, studentId, assessmentId)), '');
}

/** Puts back what the last one of these changes replaced. Null when there is none, or when the cell has changed since: the
    newer work stays. */
function takeBack(isIt: (cell: RowCell) => boolean): RowCell | null {
  const at = done.map(({ cell }) => isIt(cell)).lastIndexOf(true);
  const [last] = at < 0 ? [] : done.splice(at, 1);
  if (!last || refusal(last.cell) || stateOf(last.cell) !== last.left) return null;
  putCellBack(last.cell.classId, last.cell.studentId, last.cell.assessmentId, last.before, last.ticks);
  return last.cell;
}

/** Takes back the last score typed or cleared in this class, and says where. */
export const undoTyped = (classId: ClassId): RowCell | null => takeBack(cell => cell.classId === classId);

/** Takes back the last score typed or cleared in this one cell. */
export const undoCell = (cell: RowCell): boolean =>
  takeBack(
    ({ classId, studentId, assessmentId, rowId }) =>
      classId === cell.classId &&
      studentId === cell.studentId &&
      assessmentId === cell.assessmentId &&
      rowId === cell.rowId,
  ) !== null;

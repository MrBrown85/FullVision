// A score typed straight into a cell of the Gradebook, or cleared from it, and every save undo.ts can take back.
import { readAssessment } from './assessments.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { ChangeId, RowId } from './ids.ts';
import {
  _saveScoresOnce,
  cellEntries,
  clearCell,
  courseToday,
  DIBELS_PERIODS,
  getAssignmentStatus,
  getAssignmentStatuses,
  getDibelsScore,
  getRubricCheckIds,
  getScoreComment,
  Grader,
  isLinkedGroupMember,
  isScoreEntered,
  normalizeScoreMod,
  putCellBack,
  scoreTagIds,
  scoreTypeFor,
} from './layer.ts';
import type { Cell, LevelNumber, Saved, Status } from './marks.ts';
import { readMark, refusal, save, setComment, setComplete, setPoints, setStatus } from './marks.ts';
import { pieceOf } from './piece.ts';
import { isSame } from './same.ts';
import { dropChange, lastChange, remember } from './undo.ts';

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

/** A reading benchmark's numbers, by the window they are for. */
const readingsOf = ({ classId, studentId, assessmentId }: Cell) =>
  Object.fromEntries(
    DIBELS_PERIODS.map(window => [window, fieldsOf(getDibelsScore(classId, studentId, assessmentId, window))]),
  );

/** All that one save can change, each part by name: the marks and their comments, the Overall Comment, each box ticked,
    the status, and a reading benchmark's numbers in each window. */
function partsOf(cell: Cell, rowId: RowId | null): Readonly<Record<string, string>> {
  const { classId, studentId, assessmentId } = cell;
  return {
    marks: stateOf(cell, rowId),
    comment: getScoreComment(classId, studentId, assessmentId),
    status: textOf(getAssignmentStatus(classId, studentId, assessmentId)),
    ...Object.fromEntries(Object.entries(readingsOf(cell)).map(([window, row]) => [window, JSON.stringify(row)])),
    ...Object.fromEntries(ticksOf(cell).map(tick => [tick, 'ticked'])),
  };
}

const copyOf = (cell: Cell, rowId: RowId | null) => ({
  parts: partsOf(cell, rowId),
  entries: entriesOf(cell),
  ticks: ticksOf(cell),
  readings: readingsOf(cell),
});
type Copy = ReturnType<typeof copyOf>;

/** Puts back what a save changed. The status goes first: Missing work takes no score. No zero is written with it, since
    the marks are put back as they were. */
function putBack(cell: Cell, rowId: RowId | null, was: Copy, changed: readonly string[]): void {
  const { classId, studentId, assessmentId } = cell;
  if (changed.includes('status')) {
    const statuses = {
      ...fieldsOf(getAssignmentStatuses(classId)),
      [`${studentId}:${assessmentId}`]: was.parts['status'],
    };
    const set = Object.entries(statuses).filter(([, status]) => status);
    Grader.undoMarkStudentCells(classId, studentId, Object.fromEntries(set.map(([key, code]) => [key, textOf(code)])));
  }
  for (const window of DIBELS_PERIODS.filter(each => changed.includes(each)))
    Grader.setDibels(classId, studentId, assessmentId, window, was.readings[window] ?? {});
  const now = copyOf(cell, rowId);
  const ticksOff = was.ticks.filter(tick => !now.ticks.includes(tick));
  // The way scores go back sends no comment that was taken out, so a comment goes back as one is saved.
  if (changed.includes('comment'))
    Grader.setOverallComment(classId, studentId, assessmentId, was.parts['comment'] ?? '');
  else if (ticksOff.length || !isSame(was.entries, now.entries))
    putCellBack(classId, studentId, assessmentId, rowId, was.entries, ticksOff);
  for (const tick of now.ticks.filter(each => !was.ticks.includes(each)))
    Grader.setTick(classId, studentId, assessmentId, tick, false);
}

/** Saves, and keeps what the cell held so it can be put back while nothing else has changed what was saved: on one row,
    that row alone. A group's save is copied to its members, and so is this. */
function remembered(
  cell: Cell,
  write: () => Saved,
  rowId: RowId | null,
  isHeld: () => boolean,
  was = copyOf(cell, rowId),
): Saved {
  const { classId, studentId, assessmentId } = cell;
  const saved = write();
  if (!saved.saved) return saved;
  const { parts: left } = copyOf(cell, rowId);
  const changed = [...new Set([...Object.keys(was.parts), ...Object.keys(left)])].filter(
    part => was.parts[part] !== left[part],
  );
  if (!changed.length) return saved; // there is nothing to take back
  const isAs = (then: Copy['parts']): boolean => {
    const now = partsOf(cell, rowId);
    return ['marks', ...changed].every(part => now[part] === then[part]);
  };
  remember({
    classId,
    cell: { classId, studentId, assessmentId, rowId },
    stands: () => !refusal(cell) && isAs(left),
    isHeld,
    takeBack: () => {
      putBack(cell, rowId, was, changed);
      const back = partsOf(cell, rowId);
      return () => isAs(back) && remembered(cell, write, rowId, isHeld).saved;
    },
  });
  return saved;
}

/** Saves a score so that it can be undone. Missing or Excused work keeps the score it had until the status is off. */
export function undoably(cell: Cell, write: () => Saved, rowId: RowId | null = null): Saved {
  const isHeld = () => readMark(cell).locked;
  if (!refusal(cell) && isHeld()) return { saved: false, why: 'locked' };
  return remembered(cell, write, rowId, isHeld);
}

/** A status and a comment go on Missing and Excused work too, and so does their undo. */
const isNeverHeld = () => false;

/** Missing, Excused or Late, or null to take it off. */
export const typeStatus = (cell: Cell, status: Status | null): Saved =>
  remembered(cell, () => setStatus(cell, status), null, isNeverHeld);

/** The comment last saved: what its cell held before it was begun, and as that save left it. */
let typing: { readonly change: ChangeId; readonly cell: Cell; readonly was: Copy; readonly left: Copy } | null = null;

/** A comment is saved each time typing rests. Those saves are one step to undo while nothing else is saved between. */
export function typeComment(cell: Cell, comment: string): Saved {
  const [now, last] = [copyOf(cell, null), lastChange(cell.classId)];
  const isOn = typing?.change === last && isSame(typing?.cell, cell) && isSame(typing?.left.parts, now.parts);
  const was = isOn && typing ? typing.was : now;
  const saved = remembered(cell, () => setComment(cell, comment), null, isNeverHeld, was);
  if (!saved.saved) return saved;
  const change = lastChange(cell.classId); // still `last` when the comment is back to what it was
  if (isOn && last) dropChange(last);
  typing = change && change !== last ? { change, cell, was, left: copyOf(cell, null) } : null;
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

/** Whether there is a score to clear, or a rubric's ticks. On one row, only that row's score. */
export function hasScore(cell: RowCell): boolean {
  const piece = pieceOf(cell.classId, cell.assessmentId) ?? {};
  const scored = entriesOf(cell)
    .map(fieldsOf)
    .filter(entry => isScoreEntered(piece, entry));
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

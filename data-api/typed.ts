// A score typed straight into a cell of the Gradebook, or cleared from it, and taking either back.
import { readAssessment } from './assessments.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { ClassId } from './ids.ts';
import {
  cellEntries,
  clearCell,
  courseToday,
  getPointsScore,
  getRubricCheckIds,
  Grader,
  isScoreEntered,
  pointsPossibleFor,
  putCellBack,
  refusedPointsText,
  scoreTagIds,
  scoreTypeFor,
} from './layer.ts';
import type { Cell, LevelNumber, Saved } from './marks.ts';
import { refusal, save, setPoints } from './marks.ts';
import { pieceOf } from './piece.ts';

/** What a change replaced, and what it left. */
interface Change {
  readonly cell: Cell;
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

function remember(cell: Cell, write: () => Saved): Saved {
  const [before, ticks] = [entriesOf(cell), ticksOf(cell)];
  const saved = write();
  if (saved.saved) done.push({ cell, before, ticks, left: stateOf(cell) });
  if (done.length > KEPT) done.shift();
  return saved;
}

/** One level, given to every competency of the work. Null clears them. */
export function typeLevel(cell: Cell, level: LevelNumber | null): Saved {
  const { classId, studentId, assessmentId } = cell;
  const why = readAssessment(classId, assessmentId)?.onRubric ? 'wrong kind of mark' : null;
  const piece = pieceOf(classId, assessmentId) ?? {};
  const type = textOf(scoreTypeFor(piece));
  const day = textOf(piece['date']) || courseToday(classId);
  return remember(cell, () =>
    save(cell, refusal(cell, 'levels') ?? why, () =>
      listOf(scoreTagIds(piece, classId))
        .map(textOf)
        .map((id): unknown => Grader.typeLevel(classId, studentId, assessmentId, id, level ?? 0, day, type, ''))
        .every(answer => answer !== false),
    ),
  );
}

export const typePoints = (cell: Cell, points: number | null): Saved => remember(cell, () => setPoints(cell, points));

/** Whether there is a score to clear, or a rubric's ticks. */
export function hasScore(cell: Cell): boolean {
  const piece = pieceOf(cell.classId, cell.assessmentId) ?? {};
  return ticksOf(cell).length > 0 || entriesOf(cell).some(entry => isScoreEntered(piece, fieldsOf(entry)));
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
function takeBack(isIt: (cell: Cell) => boolean): Cell | null {
  const at = done.map(({ cell }) => isIt(cell)).lastIndexOf(true);
  const [last] = at < 0 ? [] : done.splice(at, 1);
  if (!last || refusal(last.cell) || stateOf(last.cell) !== last.left) return null;
  putCellBack(last.cell.classId, last.cell.studentId, last.cell.assessmentId, last.before, last.ticks);
  return last.cell;
}

/** Takes back the last score typed or cleared in this class, and says where. */
export const undoTyped = (classId: ClassId): Cell | null => takeBack(cell => cell.classId === classId);

/** Takes back the last score typed or cleared in this one cell. */
export const undoCell = (cell: Cell): boolean =>
  takeBack(
    ({ classId, studentId, assessmentId }) =>
      classId === cell.classId && studentId === cell.studentId && assessmentId === cell.assessmentId,
  ) !== null;

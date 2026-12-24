// Giving many cells of one piece of work the same mark at once, and taking it back: Set Unmarked To, Set Everyone To and
// Fill Row on the Assignments page. A score already there is written over only by Fill Row.
import { may } from './access.ts';
import { readAssessment } from './assessments.ts';
import type { Block } from './blocks.ts';
import { readGivenTo, readRowLines } from './blocks.ts';
import { givenNow } from './given.ts';
import { fieldsOf, listOf, numberOf } from './check.ts';
import type { AssessmentId, ChangeId, ClassId, StudentId } from './ids.ts';
import './layer.ts';
import { pieceTotal } from '../shared/calc.ts';
import { getAssignmentStatus, isScoreLocked } from '../shared/data-scoring.ts';
import { getScores } from '../shared/data-shape-upgrades.ts';
import { getSaveProblem } from '../shared/data-sync-status.ts';
import { Grader } from '../shared/grader.ts';
import { readMarking } from './marking.ts';
import type { Level } from './marks.ts';
import { readMark } from './marks.ts';
import { pieceOf } from './piece.ts';
import { isSame } from './same.ts';
import { remember } from './undo.ts';

/** What was filled. */
export interface Filled {
  readonly count: number;
  /** What takes it back: every cell still as the fill left it. Null when nothing was filled. */
  readonly change: ChangeId | null;
}
const NOTHING: Filled = { count: 0, change: null };

/** A copy of every score in the class. */
const scoresNow = (classId: ClassId): Record<string, unknown[]> =>
  Object.fromEntries(
    Object.entries(fieldsOf(getScores(classId))).map(([id, rows]) => [id, structuredClone([...listOf(rows)])]),
  );

/** Runs a fill, and keeps the way back. A Return after it ends its undo: the students have what was filled. */
function filled(
  classId: ClassId,
  assessmentId: AssessmentId,
  students: readonly StudentId[],
  count: number,
  write: () => void,
): Filled {
  if (!count || !may(classId, 'edit')) return NOTHING;
  const given = () => students.map(studentId => givenNow({ classId, studentId, assessmentId }));
  const before = scoresNow(classId);
  write();
  const [after, gave] = [scoresNow(classId), given()];
  if (getSaveProblem()) return NOTHING;
  const change = remember({
    classId,
    cell: null,
    stands: () => may(classId, 'edit') && isSame(given(), gave),
    takeBack: () => {
      Grader.undo(classId, before, after);
      return () => filled(classId, assessmentId, students, count, write).count > 0;
    },
  });
  return { count, change };
}

/** Those with no mark and no status. A student marked Late is not one of them. */
function unmarked(classId: ClassId, assessmentId: AssessmentId): readonly StudentId[] {
  return readGivenTo(classId, assessmentId).filter(studentId => {
    const { points, complete, status } = readMark({ classId, studentId, assessmentId });
    return points === null && complete === null && status === null;
  });
}

/** What Set Unmarked gives on points: all of them. */
export const fullMarks = (classId: ClassId, assessmentId: AssessmentId): number =>
  numberOf(pieceTotal(pieceOf(classId, assessmentId))) || 100;

/** Gives every unmarked student Complete, or full marks on points. */
export function fillUnmarked(classId: ClassId, assessmentId: AssessmentId): Filled {
  const students = unmarked(classId, assessmentId);
  const scoring = readAssessment(classId, assessmentId)?.scoring;
  if (scoring !== 'points' && scoring !== 'complete') return NOTHING;
  const total = fullMarks(classId, assessmentId);
  return filled(classId, assessmentId, students, students.length, () => {
    for (const id of students)
      if (scoring === 'complete') Grader.setMark(classId, id, assessmentId, 'complete');
      else Grader.setPoints(classId, id, assessmentId, total);
  });
}

/** What Set Everyone To would do. */
export interface EveryonePlan {
  /** Each cell with no score, by student and row. */
  readonly cells: readonly { readonly studentId: StudentId; readonly rowId: string }[];
  readonly students: number;
  /** Marked Missing or Excused, and left out. */
  readonly leftOut: number;
  /** How many rows each student has. */
  readonly rows: number;
  readonly isRubric: boolean;
}

export function planEveryone(classId: ClassId, assessmentId: AssessmentId): EveryonePlan {
  const marking = readMarking(classId, assessmentId);
  const rows = marking?.rows ?? [];
  const given = readGivenTo(classId, assessmentId);
  const open = given.filter(id => !isScoreLocked(classId, id, assessmentId));
  const cells = open.flatMap(studentId => {
    const { levels } = readMark({ classId, studentId, assessmentId });
    return rows.flatMap(({ id }) => (levels[id] ? [] : [{ studentId, rowId: id }]));
  });
  return {
    cells,
    students: new Set(cells.map(({ studentId }) => studentId)).size,
    leftOut: given.length - open.length,
    rows: rows.length,
    isRubric: marking !== null && marking.kind !== 'competencies',
  };
}

/** Gives a level to every cell with no score, Late students' too. */
export function setEveryone(classId: ClassId, assessmentId: AssessmentId, level: Level): Filled {
  const { cells } = planEveryone(classId, assessmentId);
  const students = [...new Set(cells.map(({ studentId }) => studentId))];
  return filled(classId, assessmentId, students, cells.length, () => {
    for (const { studentId, rowId } of cells)
      Grader.setLevel(classId, studentId, assessmentId, rowId, level.level, level.plusMinus);
  });
}

/** Gives every row of a block one level, over what was there, or with null clears them. A student marked Missing, Excused
 * or Late is passed over. */
export function fillBlock(classId: ClassId, assessmentId: AssessmentId, block: Block, level: Level | null): Filled {
  const rows = readMarking(classId, assessmentId)?.rows ?? [];
  const cells = rows.flatMap(({ id: rowId }) => {
    const lines = readRowLines(classId, assessmentId, block, rowId);
    if (lines === 'waiting') return [];
    const who = lines ? [...(lines.group ? [lines.group] : []), ...lines.own] : [block.studentId];
    return who.filter(id => !getAssignmentStatus(classId, id, assessmentId)).map(studentId => ({ studentId, rowId }));
  });
  return filled(classId, assessmentId, block.graded, cells.length, () => {
    for (const { studentId, rowId } of cells)
      Grader.setLevel(classId, studentId, assessmentId, rowId, level?.level ?? 0, level?.plusMinus ?? 0);
  });
}

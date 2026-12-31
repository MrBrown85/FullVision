// Giving many cells of one piece of work the same mark at once, and taking it back: Set Unmarked To, Set Everyone To and
// Fill Row on the Assignments page. A score already there is written over only by Fill Row.
import { isSame } from '../data-api/same.ts';
import type { Give } from '../layer/limits.ts';
import { may } from './access.ts';
import { readAssessment } from './assessments.ts';
import type { Block } from './blocks.ts';
import { readGivenTo, readRowLines } from './blocks.ts';
import { kindOf } from './fill.ts';
import type { AssessmentId, ClassId, RowId, StudentId, ChangeId } from './ids.ts';
import { readMarking } from './marking.ts';
import type { Level } from './marks.ts';
import { readMark, rowAt } from './marks.ts';
import { gradedPiece } from './movesGrade.ts';
import { layer } from './parts.ts';
import { isLocked, keepPress } from './pressed.ts';
import { markOn } from './separate.ts';
import { holdsGrades } from './standing.ts';

/** What was filled. */
export interface Filled {
  readonly count: number;
  /** What takes it back: every cell still as the fill left it. Null when nothing was filled. */
  readonly change: ChangeId | null;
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

const NOTHING: Filled = { count: 0, change: null };

/** Gives them all at once, and keeps the way back. A Return after it ends its undo: the students have what was filled. In a
    class that gives each grade as it is saved there is no Return, and the students follow. */
function filled(
  classId: ClassId,
  assessmentId: AssessmentId,
  students: readonly StudentId[],
  gives: readonly Give[],
): Filled {
  if (!gives.length || !may(classId, 'edit')) return NOTHING;
  const given = () => students.map(studentId => markOn({ classId, studentId, assessmentId }).returned.given);
  const gave = given();
  const { change } = layer().marks.give(classId, gives);
  if (!change) return NOTHING;
  const press = { classId, cell: null, holds: () => !holdsGrades(classId) || isSame(given(), gave) };
  return { count: gives.length, change: keepPress(press, [change]) };
}

/** Those with no mark, no status and no comment of their own, so no one is given full marks for work the teacher has only
    commented on. A student marked Late is not one of them. */
const unmarked = (classId: ClassId, assessmentId: AssessmentId): readonly StudentId[] =>
  readGivenTo(classId, assessmentId).filter(studentId => kindOf({ classId, studentId, assessmentId }) === 'blank');

/** What Set Unmarked gives on points: all of them. */
export const fullMarks = (classId: ClassId, assessmentId: AssessmentId): number =>
  gradedPiece(classId, assessmentId)?.piece.outOf || 100;

/** Gives every unmarked student Complete, or full marks on points. */
export function fillUnmarked(classId: ClassId, assessmentId: AssessmentId): Filled {
  const students = unmarked(classId, assessmentId);
  const scoring = readAssessment(classId, assessmentId)?.scoring;
  if (scoring !== 'points' && scoring !== 'complete') return NOTHING;
  const put = scoring === 'complete' ? { complete: true } : { points: fullMarks(classId, assessmentId), outOf: null };
  const gives = students.map(student => ({ student, work: assessmentId, part: 'score' as const, put }));
  return filled(classId, assessmentId, students, gives);
}

interface RowOf {
  readonly studentId: StudentId;
  readonly rowId: RowId;
}

const levelOf = (classId: ClassId, assessmentId: AssessmentId, level: Level | null) => {
  const put = level && { level: level.level, sign: level.plusMinus };
  return ({ studentId, rowId }: RowOf): Give => ({
    student: studentId,
    work: assessmentId,
    part: 'level',
    ...rowAt({ classId, studentId, assessmentId }, rowId),
    put,
  });
};

/** Each cell with no score, of those that can take one. */
function emptyCells(classId: ClassId, assessmentId: AssessmentId, students: readonly StudentId[]): readonly RowOf[] {
  const rows = readMarking(classId, assessmentId)?.rows ?? [];
  return students.flatMap(studentId => {
    const { levels } = readMark({ classId, studentId, assessmentId });
    return rows.flatMap(({ id }) => (levels[id] ? [] : [{ studentId, rowId: id }]));
  });
}

const openTo = (classId: ClassId, assessmentId: AssessmentId): readonly StudentId[] =>
  readGivenTo(classId, assessmentId).filter(studentId => !isLocked({ classId, studentId, assessmentId }));

export function planEveryone(classId: ClassId, assessmentId: AssessmentId): EveryonePlan {
  const marking = readMarking(classId, assessmentId);
  const open = openTo(classId, assessmentId);
  const cells = emptyCells(classId, assessmentId, open);
  return {
    cells,
    students: new Set(cells.map(({ studentId }) => studentId)).size,
    leftOut: readGivenTo(classId, assessmentId).length - open.length,
    rows: marking?.rows.length ?? 0,
    isRubric: marking !== null && marking.kind !== 'competencies',
  };
}

/** Gives a level to every cell with no score, Late students' too. */
export function setEveryone(classId: ClassId, assessmentId: AssessmentId, level: Level): Filled {
  const cells = emptyCells(classId, assessmentId, openTo(classId, assessmentId));
  const students = [...new Set(cells.map(({ studentId }) => studentId))];
  return filled(classId, assessmentId, students, cells.map(levelOf(classId, assessmentId, level)));
}

/** Gives every row of a block one level, over what was there, or with null clears them. A student marked Missing, Excused
 * or Late is passed over. */
export function fillBlock(classId: ClassId, assessmentId: AssessmentId, block: Block, level: Level | null): Filled {
  const rows = readMarking(classId, assessmentId)?.rows ?? [];
  const cells = rows.flatMap(({ id: rowId }) => {
    const lines = readRowLines(classId, assessmentId, block, rowId);
    const who = lines ? [...(lines.group ? [lines.group] : []), ...lines.own] : [block.studentId];
    return who
      .filter(studentId => readMark({ classId, studentId, assessmentId }).status === null)
      .map(studentId => ({ studentId, rowId }));
  });
  return filled(classId, assessmentId, block.graded, cells.map(levelOf(classId, assessmentId, level)));
}

// How one student did on each criterion of a rubric, over every assessment that used it, the oldest first.
import { averageOnRow, levelOnRow } from '../layer/grades/cell.ts';
import type { Piece } from '../layer/grades/graded-class.ts';
import type { Grades } from '../layer/grades/grades.ts';
import { stepNearest } from '../layer/grades/scale.ts';
import { levelText, stepText } from '../layer/grades/words.ts';
import { kept } from './changes.ts';
import { classGrades } from './classGrades.ts';
import type { CompetencyLevel, CompetencyStanding } from './competencyLevels.ts';
import { levelIn, movedIn } from './competencyLevels.ts';
import type { ClassId, StudentId, AssessmentId } from './ids.ts';
import { layer } from './parts.ts';
import { readPieceGroups } from './pieceGroups.ts';
import type { WorkRubric } from './rubricOf.ts';
import { rubricOf } from './rubricOf.ts';
import type { Shown } from './grades.ts';

interface RubricCell extends Shown {
  /** The level as the class shows it: "3.3 · 82%". '' when it wasn't scored. */
  readonly full: string;
}

interface CriterionRow {
  readonly name: string;
  /** In the order of `pieces`. */
  readonly cells: readonly RubricCell[];
  readonly moved: CompetencyStanding['moved'];
  readonly average: CompetencyLevel;
}

export interface RubricLevels {
  readonly id: string;
  readonly name: string;
  readonly pieces: readonly { readonly id: AssessmentId; readonly title: string; readonly date: string }[];
  readonly criteria: readonly CriterionRow[];
}

function criterionOf(
  grades: Grades,
  student: StudentId,
  used: readonly Piece[],
  { id, name }: WorkRubric['rows'][number],
): RubricLevels['criteria'][number] {
  const each = used.map(piece => ({ piece, value: levelOnRow(grades, student, piece, id) }));
  const scores = each.flatMap(({ piece, value }) => (value === null ? [] : [{ piece, value, day: piece.date }]));
  return {
    name,
    cells: each.map(({ value }) => ({
      level: value ? stepNearest(value).level : 0,
      text: stepText(value ?? 0),
      full: value === null ? '' : levelText(grades.of, value),
    })),
    moved: movedIn(grades.of, scores),
    average: levelIn(grades.of, averageOnRow(scores)),
  };
}

export const readRubricLevels = kept((classId: ClassId, studentId: StudentId): readonly RubricLevels[] => {
  const grades = classGrades(classId);
  if (!grades) return [];
  return readPieceGroups(classId, studentId, 'rubric').flatMap(({ id, name, pieces }) => {
    const used = pieces
      .flatMap(work => grades.of.work.find(piece => piece.id === work) ?? [])
      .sort((one, other) => one.date.localeCompare(other.date));
    const rubric = id && used[0] ? rubricOf(classId, used[0].id) : null;
    if (!rubric) return [];
    return {
      id,
      name,
      pieces: used.map(piece => ({
        id: piece.id,
        title: layer().work.read(classId, piece.id)?.title ?? '',
        date: piece.date,
      })),
      criteria: rubric.rows.map(row => criterionOf(grades, studentId, used, row)),
    };
  });
});

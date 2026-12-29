// How one student did on each criterion of a rubric, over every assessment that used it, the oldest first.
import type { RubricLevels } from '../data-api/studentRubrics.ts';
import type { Piece } from '../layer/grades/graded-class.ts';
import type { Grades } from '../layer/grades/grades.ts';
import { sum } from '../layer/grades/numbers.ts';
import { isOut, rowLevel } from '../layer/grades/piece.ts';
import { stepNearest } from '../layer/grades/scale.ts';
import { levelText, stepText } from '../layer/grades/words.ts';
import { kept } from './changes.ts';
import { classGrades } from './classGrades.ts';
import { levelIn, movedIn } from './competencyLevels.ts';
import type { ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { readPieceGroups } from './pieceGroups.ts';
import type { WorkRubric } from './rubricOf.ts';
import { rubricOf } from './rubricOf.ts';

export type * from '../data-api/studentRubrics.ts';

/** The level given on a rubric's row, whatever it is worth. Null with none, and on Missing and Excused work. */
export function levelOnRow(grades: Grades, student: StudentId, piece: Piece, key: string): number | null {
  const row = piece.rubric?.rows.find(each => each.key === key);
  const marked = grades.mark(student, piece);
  return row && !isOut(marked) ? rowLevel(row, marked) : null;
}

/** Each counted its Factor times, as every average of levels is. */
function meanOf(scores: readonly { readonly value: number; readonly piece: Piece }[]): number {
  const times = sum(scores.map(({ piece }) => piece.factor));
  return times > 0 ? sum(scores.map(({ value, piece }) => value * piece.factor)) / times : 0;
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
    average: levelIn(grades.of, meanOf(scores)),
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

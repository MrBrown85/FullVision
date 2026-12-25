// A table for each rubric: a row for each criterion, a column for each assessment that used it, the oldest first, then
// how it moved and its average.
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { RubricLevels } from '../../../data-api/studentRubrics.ts';
import { readRubricLevels } from '../../../data-api/studentRubrics.ts';
import type { StudentPiece } from '../../../data-api/studentPieces.ts';
import { shortDay } from './words.ts';

interface RubricColumn {
  readonly id: string;
  readonly title: string;
  readonly day: string;
}

interface CriterionCell {
  readonly id: string;
  /** "3+", or "—". */
  readonly text: string;
  readonly level: number;
  /** "Lab 3, Oct 4: 3.3", or "not scored". */
  readonly tip: string;
}

interface CriterionMoved {
  readonly from: string;
  readonly to: string;
  readonly way: 'up' | 'down' | 'steady';
}

interface CriterionLine {
  readonly name: string;
  readonly cells: readonly CriterionCell[];
  /** Null when the scores are too close together to tell. */
  readonly moved: CriterionMoved | null;
  readonly average: string;
}

export interface RubricTable {
  readonly id: string;
  readonly name: string;
  readonly columns: readonly RubricColumn[];
  readonly rows: readonly CriterionLine[];
}

function movedOf({ moved }: RubricLevels['criteria'][number]): CriterionMoved | null {
  if (!moved) return null;
  const { from, to } = moved;
  const way = from.text === to.text ? 'steady' : to.value > from.value ? 'up' : 'down';
  return { from: from.text, to: to.text, way };
}

/** Only the columns of `shown`; every average is still over all of the rubric's work. */
export function rubricTablesOf(
  classId: ClassId,
  studentId: StudentId,
  shown: readonly StudentPiece[],
): readonly RubricTable[] {
  const ids = new Set(shown.map(({ id }) => id));
  return readRubricLevels(classId, studentId).flatMap(({ id, name, pieces, criteria }) => {
    const columns = pieces.filter(piece => ids.has(piece.id));
    if (!columns.length) return [];
    return {
      id,
      name,
      columns: columns.map(({ id: piece, title, date }) => ({ id: piece, title, day: shortDay(date) })),
      rows: criteria.map(criterion => ({
        name: criterion.name,
        cells: pieces.flatMap((piece, at) => {
          const cell = criterion.cells[at];
          if (!cell || !ids.has(piece.id)) return [];
          const said = cell.full || 'not scored';
          return {
            id: piece.id,
            text: cell.text || '—',
            level: cell.level,
            tip: `${piece.title}, ${shortDay(piece.date)}: ${said}`,
          };
        }),
        moved: movedOf(criterion),
        average: criterion.average.text,
      })),
    };
  });
}

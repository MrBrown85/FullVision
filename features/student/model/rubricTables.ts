// A table for each rubric: a row for each criterion, a column for each assessment that used it, the oldest first, then
// how it moved and its average.
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { RubricLevels } from '../../../data-api/studentRubrics.ts';
import { readRubricLevels } from '../../../data-api/studentRubrics.ts';
import type { StudentPiece } from '../../../data-api/studentPieces.ts';
import { shortDay } from './words.ts';

export interface RubricTable {
  readonly id: string;
  readonly name: string;
  readonly columns: readonly { readonly id: string; readonly title: string; readonly day: string }[];
  readonly rows: readonly {
    readonly name: string;
    readonly cells: readonly {
      readonly id: string;
      /** "3+", or "—". */
      readonly text: string;
      readonly level: number;
      /** "Lab 3, Oct 4: 3.3", or "not scored". */
      readonly tip: string;
    }[];
    /** Null when the scores are too close together to tell. */
    readonly moved: { readonly from: string; readonly to: string; readonly way: 'up' | 'down' | 'steady' } | null;
    readonly average: string;
  }[];
}

function movedOf({ moved }: RubricLevels['criteria'][number]): RubricTable['rows'][number]['moved'] {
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

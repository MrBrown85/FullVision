import { readCellShown } from '../../../data-api/grades.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { Saved } from '../../../data-api/marks.ts';
import type { RowCell } from '../../../data-api/typed.ts';
import { hasScore, typeComplete, typePlusMinus, typePoints, typeRowLevel } from '../../../data-api/typed.ts';
import type { Column } from '../../../data-api/columns.ts';
import type { Scoring } from '../../../data-api/assessments.ts';
import { rowTyped } from '../model/rowTyping.ts';
import type { useCleared } from './useCleared.ts';
import type { ViewKeys } from './useGridKeys.ts';

function clear(cell: RowCell, { rowId }: Column, scoring: Scoring): Saved {
  if (scoring === 'points') return typePoints(cell, null);
  return scoring === 'complete' ? typeComplete(cell, null) : typeRowLevel(cell, rowId, null);
}

/** What the keys do in the Competencies view: a level or a mark saves at once and goes down, and + and − stay. */
export const rowKeys =
  (classId: ClassId, tellCleared: ReturnType<typeof useCleared>['tell']): ViewKeys['typed'] =>
  (key, student, { assessment, row }) => {
    if (!row) return null;
    const typed = rowTyped(key, assessment, row, readCellShown(classId, student.id, assessment.id));
    if (!typed || 'tip' in typed || 'opensWith' in typed) return typed;
    const cell = {
      classId,
      studentId: student.id,
      assessmentId: assessment.id,
      rowId: row.takes === 'piece' ? null : row.rowId,
    };
    if ('level' in typed) return { save: () => typeRowLevel(cell, row.rowId, typed.level), goesDown: true };
    if ('complete' in typed) return { save: () => typeComplete(cell, typed.complete), goesDown: true };
    if ('sign' in typed) return { save: () => typePlusMinus(cell, row.rowId, typed.sign), goesDown: false };
    const save = () => {
      if (!hasScore(cell)) return null;
      const saved = clear(cell, row, assessment.scoring);
      if (saved.saved) tellCleared({ cell, studentName: student.name });
      return saved;
    };
    return { save, goesDown: false };
  };

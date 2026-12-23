import type { RefObject } from 'react';
import { useState } from 'react';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import type { RowCell } from '../../../data-api/typed.ts';
import type { Undone } from '../../../data-api/undo.ts';
import type { GridColumn } from '../model/gridColumns.ts';
import { EDGE, scrolledTo } from '../model/gridSize.ts';
import type { Place } from '../model/moves.ts';
import { NAME } from '../model/moves.ts';
import { useTip } from './useTip.ts';

export interface GridSheet {
  readonly classId: ClassId;
  readonly students: readonly Student[];
  readonly columns: readonly GridColumn[];
  /** The names' width, the headings' height and a row's height. */
  readonly names: number;
  readonly titles: number;
  readonly row: number;
  /** Competencies has taller rows, and larger grades beside the names. */
  readonly isTall: boolean;
}

/** The chosen cell, kept by who and what it is: a sort or a save leaves it chosen wherever it lands. */
interface Chosen {
  readonly studentId: StudentId;
  /** Null is the student's name. */
  readonly key: string | null;
}

function placeOf({ students, columns }: GridSheet, chosen: Chosen | null): Place | null {
  const row = students.findIndex(({ id }) => id === chosen?.studentId);
  if (row < 0 || !chosen) return null;
  if (chosen.key === null) return { row, column: NAME };
  const column = columns.findIndex(({ key }) => key === chosen.key);
  return column < 0 ? null : { row, column };
}

/** Its own column, or its assessment's first when it was typed in the other view. */
function columnOf({ columns }: GridSheet, { assessmentId, rowId }: RowCell): GridColumn | undefined {
  const own = columns.filter(({ assessment }) => assessment.id === assessmentId);
  return own.find(({ row }) => row !== null && row.rowId === rowId) ?? own[0];
}

function reveal(box: HTMLElement, { row, column }: Place, sheet: GridSheet): void {
  const tall = { left: row * sheet.row, width: sheet.row };
  const top = scrolledTo(tall, box.scrollTop, box.clientHeight - sheet.titles - EDGE);
  const across = sheet.columns[column];
  const left = across ? scrolledTo(across, box.scrollLeft, box.clientWidth - sheet.names) : box.scrollLeft;
  box.scrollTo({ top, left, behavior: 'instant' });
}

/** The chosen cell, and what is said beside it. */
export function useChosen(box: RefObject<HTMLElement | null>, sheet: GridSheet) {
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const { tip, say, moveOn } = useTip();
  const place = placeOf(sheet, chosen);
  const choose = (at: Place) => {
    const student = sheet.students[at.row];
    if (!student) return;
    setChosen({ studentId: student.id, key: sheet.columns[at.column]?.key ?? null });
    moveOn();
    if (box.current) reveal(box.current, at, sheet);
  };
  const refocus = () => box.current?.focus({ preventScroll: true });
  /** An undo chooses the cell it put back, if it was one and is on screen, so the teacher sees what changed. */
  const show = ({ cell }: Undone) => {
    const at = cell && placeOf(sheet, { studentId: cell.studentId, key: columnOf(sheet, cell)?.key ?? '' });
    if (at) choose(at);
    refocus();
  };
  /** The Grader has closed: the student it ended on is chosen, in the column it was opened from. */
  const comeBack = (studentId: StudentId) => {
    const at = placeOf(sheet, { studentId, key: chosen?.key ?? null });
    if (at) choose(at);
    refocus();
  };
  const letGo = () => (tip ? say(null) : setChosen(null));
  return { place, tip, say, choose, refocus, show, comeBack, letGo };
}

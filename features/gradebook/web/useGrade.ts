import { useEffect, useRef } from 'react';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Place } from '../model/moves.ts';
import type { OnGrade } from './gridContext.ts';
import { cellId } from './StudentRow.tsx';
import type { GridSheet } from './useChosen.ts';

/** Opens the Grader on a cell. `comeBack` is asked for as the sheet stands when it closes: a grade given there can have
    changed the order. */
export function useGrade(sheet: GridSheet, onGrade: OnGrade, comeBack: (studentId: StudentId) => void) {
  const latest = useRef(comeBack);
  useEffect(() => {
    latest.current = comeBack;
  });
  return ({ row, column }: Place): void => {
    const work = sheet.columns[column]?.assessment;
    if (!work) return;
    onGrade({
      assessmentId: work.id,
      students: sheet.students,
      row,
      from: document.getElementById(cellId(row, column))?.getBoundingClientRect() ?? null,
      onClosed: ended => latest.current(ended),
    });
  };
}

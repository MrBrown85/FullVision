import type { KeyboardEvent, MouseEvent } from 'react';
import { useState } from 'react';
import type { Saved, Status } from '../../../data-api/marks.ts';
import { readMark, setStatus } from '../../../data-api/marks.ts';
import type { Student } from '../../../data-api/students.ts';
import type { RowCell } from '../../../data-api/typed.ts';
import { clearScore, hasScore } from '../../../data-api/typed.ts';
import type { Point } from '../../../ui/PointMenu.tsx';
import type { CellAction } from '../model/cellMenu.ts';
import type { Place } from '../model/moves.ts';
import { NAME } from '../model/moves.ts';
import { refusedWords } from '../model/typing.ts';
import { cellId } from './StudentRow.tsx';
import type { useCleared } from './useCleared.ts';
import type { GridSheet } from './useChosen.ts';
import type { useGridKeys } from './useGridKeys.ts';

interface Opened {
  readonly at: Point;
  readonly place: Place;
  readonly cell: RowCell;
  readonly student: Student;
  readonly status: Status | null;
  readonly hasScore: boolean;
}

/** What the menu says about the cell at a place. Null on a name. */
function openedAt({ classId, students, columns }: GridSheet, place: Place, at: Point): Opened | null {
  const [student, column] = [students[place.row], columns[place.column]];
  if (!student || !column) return null;
  const cell = { classId, studentId: student.id, assessmentId: column.assessment.id, rowId: null };
  return { at, place, cell, student, status: readMark(cell).status, hasScore: hasScore(cell) };
}

/** Under the middle of the chosen cell, for a menu opened from the keyboard. */
function under(place: Place | null): Asked | null {
  const cell = place && document.getElementById(cellId(place.row, place.column))?.getBoundingClientRect();
  return cell ? { place, at: { x: cell.left + cell.width / 2, y: cell.bottom } } : null;
}

/** Where a menu is asked for: a right-click on a score, or, on the grid itself, Shift+F10 or the Menu key. */
interface Asked {
  readonly place: Place;
  readonly at: Point;
}

function askedFor(event: MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>, chosen: Place | null): Asked | null {
  const isOnGrid = event.target === event.currentTarget;
  if ('key' in event) return isOnGrid && event.shiftKey && event.key === 'F10' ? under(chosen) : null;
  if (isOnGrid) return under(chosen);
  const score = event.target instanceof Element && event.target.closest<HTMLElement>('[role="gridcell"]');
  if (!score) return null;
  const place = { row: Number(score.dataset['row']), column: Number(score.dataset['column']) };
  return { place, at: { x: event.clientX, y: event.clientY } };
}

/** The menu on a score. What it clears it tells `cleared`, which offers it back. */
export function useCellMenu(
  sheet: GridSheet,
  keys: ReturnType<typeof useGridKeys>,
  cleared: ReturnType<typeof useCleared>,
) {
  const [opened, setOpened] = useState<Opened | null>(null);

  const open = (event: MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>) => {
    const asked = askedFor(event, keys.place);
    if (!asked || asked.place.column === NAME) return;
    event.preventDefault();
    keys.choose(asked.place);
    setOpened(openedAt(sheet, asked.place, asked.at));
  };
  const say = (saved: Saved) => {
    const words = refusedWords(saved);
    if (words) keys.actions.refuse(words);
  };
  const choose = (action: CellAction) => {
    if (!opened) return;
    setOpened(null);
    if (action === 'edit') {
      keys.type(opened.place, null);
      return;
    }
    if (action !== 'clear') return say(setStatus(opened.cell, action === opened.status ? null : action));
    const saved = clearScore(opened.cell);
    say(saved);
    cleared.tell(saved.saved ? { cell: opened.cell, studentName: opened.student.name } : null);
  };
  const close = () => setOpened(null);
  return { opened, open, choose, close };
}

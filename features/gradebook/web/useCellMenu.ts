import type { KeyboardEvent, MouseEvent } from 'react';
import { useState } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import type { Cell } from '../../../data-api/marks.ts';
import type { Student } from '../../../data-api/students.ts';
import type { Point } from '../../../ui/PointMenu.tsx';
import type { CellAction } from '../model/cellMenu.ts';
import { cellChose, cellMenuAt } from '../model/menuActs.ts';
import type { Place } from '../model/moves.ts';
import { NAME } from '../model/moves.ts';
import { isMenuKey, pointOf, under } from './menuPoint.ts';
import { cellId } from './StudentRow.tsx';
import type { GridSheet } from './useChosen.ts';
import type { useGridKeys } from './useGridKeys.ts';
import type { OnObserve } from './useNameMenu.ts';
import type { useOffer } from './useOffer.ts';

interface Opened {
  readonly at: Point;
  readonly place: Place;
  readonly cell: Cell;
  readonly student: Student;
  readonly assessment: Assessment;
  readonly lines: ReturnType<typeof cellMenuAt>;
}

/** What the menu says about the cell at a place. Null on a name. */
function openedAt({ classId, students, columns }: GridSheet, place: Place, at: Point): Opened | null {
  const [student, column] = [students[place.row], columns[place.column]];
  if (!student || !column) return null;
  const cell = { classId, studentId: student.id, assessmentId: column.assessment.id };
  return { at, place, cell, student, assessment: column.assessment, lines: cellMenuAt(cell) };
}

/** The score a menu is asked for on: a right-click on it, or, on the grid itself, Shift+F10 or the Menu key. */
function askedFor(event: MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>, chosen: Place | null) {
  const isOnGrid = event.target === event.currentTarget;
  if ('key' in event && !(isOnGrid && isMenuKey(event))) return null;
  if (isOnGrid)
    return chosen && { place: chosen, at: under(document.getElementById(cellId(chosen.row, chosen.column))) };
  const score = event.target instanceof Element && event.target.closest<HTMLElement>('[role="gridcell"]');
  if (!score) return null;
  const place = { row: Number(score.dataset['row']), column: Number(score.dataset['column']) };
  return { place, at: pointOf(event) ?? under(score) };
}

/** The menu on a score. Its lines, and what each does, are the page rules' (model/menuActs.ts). */
export function useCellMenu(
  sheet: GridSheet,
  keys: ReturnType<typeof useGridKeys>,
  offer: ReturnType<typeof useOffer>,
  onObserve: OnObserve,
) {
  const [opened, setOpened] = useState<Opened | null>(null);

  const open = (event: MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>) => {
    const asked = askedFor(event, keys.place);
    if (!asked || asked.place.column === NAME) return;
    event.preventDefault();
    keys.choose(asked.place);
    // The grid has the keyboard again once the menu closes, not the score box that was open, which has gone.
    keys.refocus();
    setOpened(openedAt(sheet, asked.place, asked.at));
  };
  const choose = (action: CellAction) => {
    if (!opened) return;
    setOpened(null);
    const chose = cellChose(opened.cell, action);
    if (chose.opensBox) keys.type(opened.place, null);
    if (chose.observes) onObserve(opened.student, opened.assessment, keys.refocus);
    if (chose.words) keys.actions.refuse(chose.words);
    if (chose.told) offer.give(chose.told);
  };
  const close = () => setOpened(null);
  return { opened, open, choose, close };
}

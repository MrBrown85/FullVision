import type { KeyboardEvent, MouseEvent } from 'react';
import { useState } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import { readCategories } from '../../../data-api/assessments.ts';
import { readClass } from '../../../data-api/classes.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { RowKind } from '../../../data-api/rowMarks.ts';
import { hasMarkedRow, markRowCells, readRowCells, unmarkRowCells } from '../../../data-api/rowMarks.ts';
import type { Student } from '../../../data-api/students.ts';
import type { Point } from '../../../ui/PointMenu.tsx';
import type { Place } from '../model/moves.ts';
import { NAME } from '../model/moves.ts';
import type { MarkLine } from '../model/nameMenu.ts';
import { markedWords, missingList, nameMenu } from '../model/nameMenu.ts';
import { cellId } from './StudentRow.tsx';
import type { GridSheet } from './useChosen.ts';
import type { useGridKeys } from './useGridKeys.ts';
import type { useOffer } from './useOffer.ts';

/** The students the page is narrowed to by name, and the way to change it. Empty is everyone. */
export interface Only {
  readonly students: readonly StudentId[];
  readonly show: (students: readonly StudentId[]) => void;
}

/** Opens Add Observation, on a student and maybe a piece of work. Once it has closed, the grid takes the keyboard back. */
export type OnObserve = (student: Student, assessment: Assessment | null, onClosed: () => void) => void;

interface Asked {
  readonly row: number;
  readonly at: Point;
  readonly isByKey: boolean;
}

/** Under the name, for a menu opened from the keyboard. */
function under(row: number): Asked {
  const box = document.getElementById(cellId(row, NAME))?.querySelector('a')?.getBoundingClientRect();
  return { row, at: { x: box?.left ?? 0, y: box?.bottom ?? 0 }, isByKey: true };
}

/** Return, Space, Shift+F10 or the Menu key. */
function isMenuKey(event: MouseEvent | KeyboardEvent): boolean {
  if (!('key' in event)) return event.type === 'contextmenu';
  const isAlone = !event.metaKey && !event.ctrlKey && !event.altKey;
  return isAlone && (event.shiftKey ? event.key === 'F10' : event.key === 'Enter' || event.key === ' ');
}

/** Where the menu is asked for: a click or a right-click on a name, or a key on the grid with a name chosen. A click
 * with ⌘, Ctrl or Shift is the link's own: it opens the student's page in a new tab. */
function askedFor(event: MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>, chosen: Place | null): Asked | null {
  const isOnGrid = event.target === event.currentTarget;
  if (isOnGrid) return isMenuKey(event) && chosen?.column === NAME ? under(chosen.row) : null;
  if ('key' in event || !(event.target instanceof Element)) return null;
  const name = event.target.closest<HTMLElement>('[data-name]');
  if (!name || (event.type === 'click' && (event.metaKey || event.ctrlKey || event.shiftKey))) return null;
  const row = Number(name.dataset['name']);
  const isPointed = event.clientX !== 0 || event.clientY !== 0;
  return isPointed ? { row, at: { x: event.clientX, y: event.clientY }, isByKey: false } : under(row);
}

/** The work on screen where the student's cell holds each kind. */
function cellsOf({ classId, columns }: GridSheet, studentId: StudentId) {
  const pieces = [...new Set(columns.map(({ assessment }) => assessment))];
  const ids = pieces.map(({ id }) => id);
  const holding = (kind: RowKind) => {
    const found = readRowCells(classId, studentId, ids, [kind]);
    return pieces.filter(({ id }) => found.includes(id));
  };
  return {
    blank: holding('blank'),
    missing: holding('missing'),
    excused: holding('excused'),
    late: holding('late'),
  };
}

/** What the menu says of a student, and does. */
function actsOn(sheet: GridSheet, student: Student, offer: ReturnType<typeof useOffer>, only: Only) {
  const { classId } = sheet;
  const cells = cellsOf(sheet, student.id);
  const isOnly = only.students.length === 1 && only.students[0] === student.id;
  const lines = nameMenu({
    cells,
    categories: readCategories(classId),
    isOnly,
    hasMarkedRow: hasMarkedRow(classId, student.id),
  });
  const copy = async () => {
    const byDay = [...cells.missing].sort((a, b) => a.assigned.localeCompare(b.assigned));
    const list = missingList(student.name, readClass(classId)?.name ?? 'this class', byDay);
    const isCopied = await navigator.clipboard.writeText(list).then(
      () => true,
      () => false,
    );
    offer.say(isCopied ? 'Missing work list copied' : 'The list could not be copied');
  };
  const mark = (line: MarkLine) => {
    const ids = line.pieces.map(({ id }) => id);
    const count = markRowCells(classId, student.id, ids, line.kinds, line.status);
    if (count) offer.tell(markedWords(line, count, student.name));
  };
  const act = (id: string) => {
    if (id === 'only') only.show(isOnly ? [] : [student.id]);
    else if (id === 'copy') copy().catch(reportError);
    else if (id === 'undo') unmarkRowCells(classId, student.id);
    const line = lines
      .flat()
      .flatMap(({ lines: list = [] }) => list.flat())
      .find(each => each.id === id);
    if (line) mark(line);
  };
  return { lines, act };
}

/** The menu on a student's name. It counts and marks only the work on screen. */
export function useNameMenu(
  sheet: GridSheet,
  keys: ReturnType<typeof useGridKeys>,
  offer: ReturnType<typeof useOffer>,
  only: Only,
  onObserve: OnObserve,
) {
  const [asked, setAsked] = useState<(Asked & { readonly student: Student }) | null>(null);
  const open = (event: MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>) => {
    const at = askedFor(event, keys.place);
    const student = at && sheet.students[at.row];
    if (!student) return;
    event.preventDefault();
    keys.choose({ row: at.row, column: NAME });
    // The grid has the keyboard again once the menu closes.
    keys.refocus();
    setAsked({ ...at, student });
  };
  const opened = asked && { ...asked, ...actsOn(sheet, asked.student, offer, only) };
  const close = () => setAsked(null);
  const choose = (id: string) => {
    close();
    if (id === 'observe' && opened) onObserve(opened.student, null, keys.refocus);
    else opened?.act(id);
  };
  return { opened, open, choose, close };
}

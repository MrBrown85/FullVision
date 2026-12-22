import type { KeyboardEvent, RefObject } from 'react';
import { useState } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import { readCellShown } from '../../../data-api/grades.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import type { Cell } from '../../../data-api/marks.ts';
import type { Student } from '../../../data-api/students.ts';
import { COLUMN, EDGE, scrolledTo } from '../model/gridSize.ts';
import type { Place } from '../model/moves.ts';
import { leaves, moved, NAME, wayOf } from '../model/moves.ts';
import type { Typed } from '../model/typing.ts';
import { digitTyped } from '../model/typing.ts';
import type { GridActions } from './gridContext.ts';
import type { Typing } from './ScoreCell.tsx';
import { useTip } from './useTip.ts';
import { useUndo } from './useUndo.ts';

/** The chosen cell, kept by who and what it is: a sort or a save leaves it chosen wherever it lands. */
interface Chosen {
  readonly studentId: StudentId;
  /** Null is the student's name. */
  readonly assessmentId: AssessmentId | null;
}

interface Sheet {
  readonly classId: ClassId;
  readonly students: readonly Student[];
  readonly assessments: readonly Assessment[];
  readonly names: number;
  readonly titles: number;
  readonly row: number;
}

/** Return's words until the grader is built here. */
const NO_GRADER = 'The grader isn’t in the new FullVision yet. Type a score here, or grade in today’s FullVision.';

function placeOf({ students, assessments }: Sheet, chosen: Chosen | null): Place | null {
  const row = students.findIndex(({ id }) => id === chosen?.studentId);
  if (row < 0 || !chosen) return null;
  if (chosen.assessmentId === null) return { row, column: NAME };
  const column = assessments.findIndex(({ id }) => id === chosen.assessmentId);
  return column < 0 ? null : { row, column };
}

function reveal(box: HTMLElement, { row, column }: Place, sheet: Sheet): void {
  const top = scrolledTo(row, box.scrollTop, box.clientHeight - sheet.titles - EDGE, sheet.row);
  const across = scrolledTo(column, box.scrollLeft, box.clientWidth - sheet.names, COLUMN);
  box.scrollTo({ top, left: column === NAME ? box.scrollLeft : across, behavior: 'instant' });
}

/** What a digit does in a cell. Null on a name. */
function typedAt({ classId, students, assessments }: Sheet, at: Place, digit: string): Typed | null {
  const [student, assessment] = [students[at.row], assessments[at.column]];
  return student && assessment
    ? digitTyped(digit, assessment, readCellShown(classId, student.id, assessment.id))
    : null;
}

/** The chosen cell, what is being typed in it, and what is said beside it. The grid is one Tab stop: the box itself
    keeps the keyboard, and names the chosen cell to a screen reader. */
export function useGridKeys(box: RefObject<HTMLElement | null>, sheet: Sheet) {
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [typing, setTyping] = useState<Typing | null>(null);
  const { tip, say, moveOn } = useTip();
  const place = placeOf(sheet, chosen);

  const choose = (at: Place) => {
    const student = sheet.students[at.row];
    if (!student) return;
    setChosen({ studentId: student.id, assessmentId: sheet.assessments[at.column]?.id ?? null });
    moveOn();
    if (box.current) reveal(box.current, at, sheet);
  };
  /** Opens the box with the digit typed, or on the score for Edit Score. Work that takes no typed score says what to do. */
  const type = (at: Place, digit: string | null) => {
    const typed = typedAt(sheet, at, digit ?? '1');
    if (typed && 'opensWith' in typed) setTyping({ digit });
    else if (typed) say({ words: typed.tip, place: at, isRefusal: false });
  };
  const endTyping: GridActions['endTyping'] = went => {
    setTyping(null);
    if (!place || !went) return;
    const next = went === 'stay' ? place : moved(place, went, sheet.students.length, sheet.assessments.length);
    // A name takes no score, and the last row or column has none after it.
    if (next.column !== NAME && (next.row !== place.row || next.column !== place.column)) {
      choose(next);
      const typed = typedAt(sheet, next, '1');
      if (typed && 'opensWith' in typed) return setTyping({ digit: null });
    }
    box.current?.focus({ preventScroll: true });
  };
  const refuse = (words: string) => place && say({ words, place, isRefusal: true });
  const letGo = () => (tip ? say(null) : setChosen(null));
  const open = (at: Place) => {
    if (at.column === NAME) box.current?.querySelector<HTMLElement>('[data-chosen] a')?.click();
    else say({ words: NO_GRADER, place: at, isRefusal: false });
  };
  /** An undo chooses the cell it put back, if it is on screen, so the teacher sees what changed. */
  const show = ({ studentId, assessmentId }: Cell) => {
    const at = placeOf(sheet, { studentId, assessmentId });
    if (at) choose(at);
    box.current?.focus({ preventScroll: true });
  };
  useUndo(sheet.classId, show);
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => pressed(event, place, sheet, { choose, type, letGo, open });
  return { place, typing, tip, choose, type, show, actions: { endTyping, refuse }, onKeyDown };
}

interface Presses {
  readonly choose: (at: Place) => void;
  readonly type: (at: Place, digit: string) => void;
  readonly letGo: () => void;
  readonly open: (at: Place) => void;
}

/** A key on the grid itself. One pressed in a box or on a button inside it is theirs. */
function pressed(event: KeyboardEvent<HTMLElement>, place: Place | null, sheet: Sheet, press: Presses): void {
  if (event.target !== event.currentTarget || event.metaKey || event.ctrlKey || event.altKey) return;
  const { key, shiftKey } = event;
  const columns = sheet.assessments.length;
  const way = wayOf(key, shiftKey);
  const act = (does: () => void) => {
    event.preventDefault();
    does();
  };
  if (!place) {
    if (key === 'ArrowDown' || key === 'ArrowRight') act(() => press.choose({ row: 0, column: 0 }));
  } else if (way) {
    if (leaves(place, key, shiftKey, columns)) return;
    act(() => press.choose(moved(place, way, sheet.students.length, columns)));
  } else if (key === 'Escape') act(press.letGo);
  else if (key === 'Enter' || key === ' ') act(() => press.open(place));
  else if (/^[0-9]$/.test(key)) act(() => press.type(place, key));
}

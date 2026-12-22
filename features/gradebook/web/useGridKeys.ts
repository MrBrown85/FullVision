import type { KeyboardEvent, RefObject } from 'react';
import { useState } from 'react';
import type { Saved } from '../../../data-api/marks.ts';
import type { Student } from '../../../data-api/students.ts';
import type { GridColumn } from '../model/gridColumns.ts';
import type { Place, Step } from '../model/moves.ts';
import { moved, NAME } from '../model/moves.ts';
import type { Typed } from '../model/typing.ts';
import { refusedWords } from '../model/typing.ts';
import type { GridActions, Typing } from './gridContext.ts';
import type { GridSheet } from './useChosen.ts';
import { useChosen } from './useChosen.ts';
import { useUndo } from './useUndo.ts';

/** What a view's own keys do. */
export interface ViewKeys {
  readonly step: Step;
  /** What a key does to a score: opens its box, says why it can't, or saves at once. Null for nothing. */
  readonly typed: (key: string, student: Student, column: GridColumn) => Typed | Save | null;
  /** Going on from a box opens the next one. */
  readonly opensNext: boolean;
}

interface Save {
  readonly save: () => Saved | null;
  readonly goesDown: boolean;
}

/** Return's words until the grader is built here. */
const NO_GRADER = 'The grader isn’t in the new FullVision yet. Type a score here, or grade in today’s FullVision.';

/** The chosen cell, what is being typed in it, and what is said beside it. The grid is one Tab stop: the box itself
    keeps the keyboard, and names the chosen cell to a screen reader. */
export function useGridKeys(box: RefObject<HTMLElement | null>, sheet: GridSheet, view: ViewKeys) {
  const [typing, setTyping] = useState<Typing | null>(null);
  const { place, tip, say, choose, refocus, show, letGo } = useChosen(box, sheet);

  const typedAt = (at: Place, key: string) => {
    const [student, column] = [sheet.students[at.row], sheet.columns[at.column]];
    return student && column ? view.typed(key, student, column) : null;
  };
  /** Types a key in a cell, or opens its box on the score for Edit Score. */
  const type = (at: Place, key: string | null): boolean => {
    const typed = typedAt(at, key ?? '1');
    if (!typed) return false;
    if ('opensWith' in typed) setTyping({ digit: key });
    else if ('tip' in typed) say({ words: typed.tip, place: at, isRefusal: false });
    else {
      const saved = typed.save();
      if (saved?.saved && typed.goesDown) choose(moved(at, 'down', sheet.students.length, sheet.columns.length));
      const words = saved && refusedWords(saved);
      if (words) say({ words, place: at, isRefusal: true });
    }
    return true;
  };
  const endTyping: GridActions['endTyping'] = went => {
    setTyping(null);
    if (!place || !went) return;
    const next = went === 'stay' ? place : moved(place, went, sheet.students.length, sheet.columns.length);
    // A name takes no score, and the last row or column has none after it.
    if (next.column !== NAME && (next.row !== place.row || next.column !== place.column)) {
      choose(next);
      const typed = view.opensNext ? typedAt(next, '1') : null;
      if (typed && 'opensWith' in typed) return setTyping({ digit: null });
    }
    refocus();
  };
  const refuse = (words: string) => place && say({ words, place, isRefusal: true });
  const open = (at: Place) => {
    if (at.column === NAME) box.current?.querySelector<HTMLElement>('[data-chosen] a')?.click();
    else say({ words: NO_GRADER, place: at, isRefusal: false });
  };
  useUndo(sheet.classId, show);
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) =>
    pressed(event, place, sheet, { step: view.step, choose, type, letGo, open });
  return { place, typing, tip, choose, type, show, actions: { endTyping, refuse }, onKeyDown };
}

interface Presses {
  readonly step: Step;
  readonly choose: (at: Place) => void;
  readonly type: (at: Place, key: string) => boolean;
  readonly letGo: () => void;
  readonly open: (at: Place) => void;
}

/** A key on the grid itself. One pressed in a box or on a button inside it is theirs. */
function pressed(event: KeyboardEvent<HTMLElement>, place: Place | null, sheet: GridSheet, press: Presses): void {
  if (event.target !== event.currentTarget || event.metaKey || event.ctrlKey || event.altKey) return;
  const { key, shiftKey } = event;
  const act = (does: () => void) => {
    event.preventDefault();
    does();
  };
  if (!place) {
    if (key === 'ArrowDown' || key === 'ArrowRight') act(() => press.choose({ row: 0, column: 0 }));
    return;
  }
  const next = press.step(place, key, shiftKey, sheet.students.length, sheet.columns.length);
  if (next === 'out') return;
  if (next) act(() => press.choose(next));
  else if (key === 'Escape') act(press.letGo);
  else if (key === 'Enter' || key === ' ') act(() => press.open(place));
  else if (press.type(place, key)) event.preventDefault();
}

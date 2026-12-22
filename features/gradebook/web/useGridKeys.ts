import type { KeyboardEvent, RefObject } from 'react';
import { useState } from 'react';
import type { Pressed } from '../model/act.ts';
import { keyPressed } from '../model/act.ts';
import type { View } from '../model/gridColumns.ts';
import type { Place, Step } from '../model/moves.ts';
import { firstPlace, moved, NAME } from '../model/moves.ts';
import { NO_GRADER } from '../model/typing.ts';
import type { GridActions, Typing } from './gridContext.ts';
import type { GridSheet } from './useChosen.ts';
import { useChosen } from './useChosen.ts';
import type { useOffer } from './useOffer.ts';
import { useUndo } from './useUndo.ts';

/** What a view's own keys do. What a key does to a score is the page rules' (model/act.ts). */
interface ViewKeys {
  readonly view: View;
  readonly step: Step;
  /** Going on from a box opens the next one. */
  readonly opensNext: boolean;
  readonly offer: ReturnType<typeof useOffer>;
}

/** The chosen cell, what is being typed in it, and what is said beside it. The grid is one Tab stop: the box itself
    keeps the keyboard, and names the chosen cell to a screen reader. */
export function useGridKeys(box: RefObject<HTMLElement | null>, sheet: GridSheet, view: ViewKeys) {
  const [typing, setTyping] = useState<Typing | null>(null);
  const { place, tip, say, choose, refocus, show, letGo } = useChosen(box, sheet);

  const pressedAt = (at: Place, key: string | null): Pressed | null => {
    const [student, column] = [sheet.students[at.row], sheet.columns[at.column]];
    if (!student || !column) return null;
    const cell = { classId: sheet.classId, studentId: student.id, assessmentId: column.assessment.id };
    return keyPressed(view.view, cell, column.row?.rowId ?? null, key);
  };
  /** Types a key in a cell, or opens its box on the score for Edit Score. */
  const type = (at: Place, key: string | null): boolean => {
    const pressed = pressedAt(at, key);
    if (!pressed?.isTaken) return false;
    if (pressed.box) setTyping({ digit: key });
    if (pressed.goesDown) choose(moved(at, 'down', sheet.students.length, sheet.columns.length));
    if (pressed.words) say({ words: pressed.words, place: at, isRefusal: pressed.isRefusal });
    if (pressed.told) view.offer.give(pressed.told);
    return true;
  };
  const endTyping: GridActions['endTyping'] = went => {
    setTyping(null);
    if (!place || !went) return;
    const next = went === 'stay' ? place : moved(place, went, sheet.students.length, sheet.columns.length);
    // A name takes no score, and the last row or column has none after it.
    if (next.column !== NAME && (next.row !== place.row || next.column !== place.column)) {
      choose(next);
      if (view.opensNext && pressedAt(next, null)?.box) return setTyping({ digit: null });
    }
    refocus();
  };
  const refuse = (words: string) => place && say({ words, place, isRefusal: true });
  const open = (at: Place) => {
    // On a name, Return opens its menu (useNameMenu.ts).
    if (at.column !== NAME) say({ words: NO_GRADER, place: at, isRefusal: false });
  };
  useUndo(sheet.classId, show);
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) =>
    pressed(event, place, sheet, { step: view.step, choose, type, letGo, open });
  return { place, typing, tip, choose, refocus, type, show, actions: { endTyping, refuse }, onKeyDown };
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
    const first = firstPlace(key);
    if (first) act(() => press.choose(first));
    return;
  }
  const next = press.step(place, key, shiftKey, sheet.students.length, sheet.columns.length);
  if (next === 'out') return;
  if (next) act(() => press.choose(next));
  else if (key === 'Escape') act(press.letGo);
  else if (key === 'Enter' || key === ' ') act(() => press.open(place));
  else if (press.type(place, key)) event.preventDefault();
}

import type { KeyboardEvent, RefObject } from 'react';
import { useState } from 'react';
import type { Pressed } from '../model/act.ts';
import { boxNext, keyPressed, opensNext } from '../model/act.ts';
import type { View } from '../model/gridColumns.ts';
import type { Place, Step, Way } from '../model/moves.ts';
import { firstPlace, moved } from '../model/moves.ts';
import type { GridActions, Typing } from './gridContext.ts';
import type { GridSheet } from './useChosen.ts';
import { useChosen } from './useChosen.ts';
import type { useOffer } from './useOffer.ts';
import { useUndo } from './useUndo.ts';

/** What a view's own keys do. What a key does to a score is the page rules' (model/act.ts). */
interface ViewKeys {
  readonly view: View;
  readonly step: Step;
  readonly offer: ReturnType<typeof useOffer>;
}

/** The chosen cell, what is being typed in it, and what is said beside it. */
function useTyping(box: RefObject<HTMLElement | null>, sheet: GridSheet, view: ViewKeys) {
  const [typing, setTyping] = useState<Typing | null>(null);
  const chosen = useChosen(box, sheet);
  const { say, choose, refocus } = chosen;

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
  /** Goes on to a cell, and in Scores opens its box. False where it takes no typed score. */
  const goTo = (at: Place): boolean => {
    choose(at);
    const hasBox = opensNext(view.view) && Boolean(pressedAt(at, null)?.box);
    if (hasBox) setTyping({ digit: null });
    else refocus();
    return hasBox;
  };
  return { ...chosen, typing, type, goTo, stopTyping: () => setTyping(null) };
}

/** What the keys do on the grid. It is one Tab stop: the box itself keeps the keyboard, and names the chosen cell to a
    screen reader. */
export function useGridKeys(box: RefObject<HTMLElement | null>, sheet: GridSheet, view: ViewKeys) {
  const { place, typing, tip, say, refocus, show, type, goTo, stopTyping, ...chosen } = useTyping(box, sheet, view);
  /** A column is being typed from its title: every way on from a score is down, past the ones that take none. */
  const [isDown, setDown] = useState(false);
  const after = (at: Place, way: Way) => boxNext(at, way, sheet.students.length, sheet.columns.length);
  const goDown = (at: Place) => {
    // No box in Scores: Missing, Excused, or work the grader marks. It says so, and Return goes on.
    if (!goTo(at) && view.view === 'scores') type(at, 'Enter');
  };
  const typeDown = (column: number) => {
    setDown(true);
    goDown({ row: 0, column });
  };
  const endTyping: GridActions['endTyping'] = went => {
    stopTyping();
    const next = place && went && went !== 'stay' ? after(place, isDown ? 'down' : went) : null;
    if (!next) {
      setDown(false);
      if (went) refocus();
    } else if (isDown) goDown(next);
    else goTo(next);
  };
  const refuse = (words: string) => place && say({ words, place, isRefusal: true });
  const open = (at: Place) => {
    const next = isDown ? after(at, 'down') : null;
    if (next) goDown(next);
    // On a name, Return opens its menu (useNameMenu.ts).
    else type(at, 'Enter');
  };
  const choose = (at: Place) => {
    setDown(false);
    chosen.choose(at);
  };
  const letGo = () => {
    setDown(false);
    chosen.letGo();
  };
  useUndo(sheet.classId, show);
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) =>
    pressed(event, place, sheet, { step: view.step, choose, type, letGo, open });
  return { place, typing, tip, choose, refocus, type, typeDown, show, actions: { endTyping, refuse }, onKeyDown };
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

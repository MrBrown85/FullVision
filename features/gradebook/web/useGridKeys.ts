import type { KeyboardEvent, RefObject } from 'react';
import { useState } from 'react';
import type { Box, Pressed } from '../model/act.ts';
import { boxNext, keyPressed, opensNext } from '../model/act.ts';
import type { View } from '../model/gridColumns.ts';
import type { Place, Step, Way } from '../model/moves.ts';
import { firstPlace, moved } from '../model/moves.ts';
import type { GridActions, OnGrade } from './gridContext.ts';
import type { GridSheet } from './useChosen.ts';
import { useChosen } from './useChosen.ts';
import type { useOffer } from './useOffer.ts';
import { useGrade } from './useGrade.ts';
import { useUndo } from './useUndo.ts';

/** What a view's own keys do. What a key does to a score is the page rules' (model/act.ts). */
interface ViewKeys {
  readonly view: View;
  readonly step: Step;
  readonly offer: ReturnType<typeof useOffer>;
  readonly onGrade: OnGrade;
}

/** The chosen cell, what is being typed in it, and what is said beside it. */
function useTyping(box: RefObject<HTMLElement | null>, sheet: GridSheet, view: ViewKeys) {
  const [typing, setTyping] = useState<Box | null>(null);
  const chosen = useChosen(box, sheet);
  const { say, choose, refocus } = chosen;
  const grade = useGrade(sheet, view.onGrade, chosen.comeBack);

  const pressedAt = (at: Place, key: string | null): Pressed | null => {
    const [student, column] = [sheet.students[at.row], sheet.columns[at.column]];
    if (!student || !column) return null;
    const cell = { classId: sheet.classId, studentId: student.id, assessmentId: column.assessment.id };
    return keyPressed(view.view, cell, column.row?.rowId ?? null, key);
  };
  /** Types a key in a cell. No key is Edit Score: its box opens on the score, or the Grader on work it has no box for. */
  const type = (at: Place, key: string | null): boolean => {
    const pressed = pressedAt(at, key);
    if (!pressed?.isTaken) return false;
    if (pressed.box) setTyping(pressed.box);
    if (pressed.opensGrader) grade(at);
    if (pressed.goesDown) choose(moved(at, 'down', sheet.students.length, sheet.columns.length));
    if (pressed.words) say({ words: pressed.words, place: at, isRefusal: pressed.isRefusal });
    if (pressed.told) view.offer.give(pressed.told);
    return true;
  };
  /** Goes on to a cell, and in Scores opens its box. False where it takes no typed score. */
  const goTo = (at: Place): boolean => {
    choose(at);
    const next = opensNext(view.view) ? pressedAt(at, null)?.box : null;
    if (next) setTyping(next);
    else refocus();
    return Boolean(next);
  };
  const isForGrader = (at: Place) => pressedAt(at, null)?.opensGrader === true;
  return { ...chosen, typing, type, grade, isForGrader, goTo, stopTyping: () => setTyping(null) };
}

/** What the keys do on the grid. It is one Tab stop: the box itself keeps the keyboard, and names the chosen cell to a
    screen reader. */
export function useGridKeys(box: RefObject<HTMLElement | null>, sheet: GridSheet, view: ViewKeys) {
  const { goTo, stopTyping, ...grid } = useTyping(box, sheet, view);
  const { place, say, refocus, show, type } = grid;
  /** A column is being typed from its title: every way on from a score is down, past the ones that take none. */
  const [isDown, setDown] = useState(false);
  const after = (at: Place, way: Way) => boxNext(at, way, sheet.students.length, sheet.columns.length);
  const goDown = (at: Place) => {
    // No box in Scores. It says why, and Return goes on, or opens the Grader where the work is the Grader's.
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
    const next = isDown && !grid.isForGrader(at) ? after(at, 'down') : null;
    if (next) goDown(next);
    // On a name, Return opens its menu (useNameMenu.ts).
    else grid.grade(at);
  };
  const choose = (at: Place) => {
    setDown(false);
    grid.choose(at);
  };
  /** A click on a score. */
  const press = (at: Place) => {
    choose(at);
    grid.grade(at);
  };
  const letGo = () => {
    setDown(false);
    grid.letGo();
  };
  useUndo(sheet.classId, show);
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) =>
    pressed(event, place, sheet, { step: view.step, choose, type, letGo, open });
  return { ...grid, choose, press, typeDown, actions: { endTyping, refuse }, onKeyDown };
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

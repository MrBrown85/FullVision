import { useEffect, useEffectEvent, useState } from 'react';
import type { AssessmentId } from '../../../../data-api/ids.ts';
import { readToday } from '../../../../data-api/classObservations.ts';
import { lookForNoSchool } from '../../../../data-api/noSchool.ts';
import { canUndo, undoChange } from '../../../../data-api/undo.ts';
import { useDoor, useRest } from '../../../../data-api/useDoor.ts';
import { undoKey } from '../../../../ui/undoKey.ts';
import { readMonth } from '../../model/calendar.ts';
import type { CalendarDone } from '../../model/calendarAct.ts';
import { askMove, pieceMoved } from '../../model/calendarAct.ts';
import type { CalendarPiece } from '../../model/calendarLayout.ts';
import { monthMoved } from '../../model/calendarLayout.ts';
import type { MoveKind } from '../../model/calendarMoves.ts';
import { usePage } from '../pageContext.ts';

/** The month last looked at in this visit to the page, for each class it stays when the class or the view changes. */
let lastMonth: string | null = null;
export const forgetMonth = (): void => {
  lastMonth = null;
};

/** What the calendar shows and what was done to it. All but the month is let go when the view changes. */
export function useCalendar() {
  const { classId, asked, ask, bar: selected, selectBar } = usePage();
  const [month, setMonth] = useState(() => lastMonth ?? readToday(classId).slice(0, 7));
  // Let go with the view.
  useEffect(() => () => selectBar(null), [selectBar]);
  const [givingDay, setGivingDay] = useState<AssessmentId | null>(null);
  const [openWeeks, setOpenWeeks] = useState<readonly number[]>([]);
  const history = useHistory(selectBar);
  const shown = useDoor(() => readMonth(classId, month, asked));
  const rest = useRest();
  useEffect(() => lookForNoSchool(classId, true), [classId]);
  useEffect(() => lookForNoSchool(classId, false), [classId, rest]);
  const piece = shown.pieces.find(({ id }) => id === selected) ?? null;
  const go = (to: string) => {
    lastMonth = to;
    setMonth(to);
    setOpenWeeks([]);
  };
  const move = async (which: CalendarPiece, kind: MoveKind, by: number) => {
    const question = askMove(classId, which, kind, by);
    if (!question || (await ask(question))) history.push(pieceMoved(classId, which, kind, by));
  };
  return {
    shown,
    month,
    step: (by: number) => go(monthMoved(month, by)),
    goToday: () => go(readToday(classId).slice(0, 7)),
    /** Null once it is filtered out, or gone. */
    piece,
    select: selectBar,
    /** The one being given an Until day, in its fields. */
    givingDay,
    giveDay: (id: AssessmentId | null) => {
      setGivingDay(id);
      if (id) selectBar(id);
    },
    openWeeks,
    toggleWeek: (week: number) =>
      setOpenWeeks(was => (was.includes(week) ? was.filter(each => each !== week) : [...was, week])),
    history,
    move: (which: CalendarPiece, kind: MoveKind, by: number) => void move(which, kind, by).catch(reportError),
  };
}

export type CalendarPage = ReturnType<typeof useCalendar>;

export const barOf = (id: AssessmentId): HTMLElement | null =>
  document.querySelector<HTMLElement>(`[data-bar="${CSS.escape(id)}"]`);

const TYPING = 'input, textarea, select, [role=dialog], [role=alertdialog]';

/** Every change made in this visit, newest last. Undo, and ⌘Z or Ctrl and Z, step back through them one at a time. */
function useHistory(select: (id: AssessmentId | null) => void) {
  const [made, setMade] = useState<readonly CalendarDone[]>([]);
  /** Said once in place of the last change: an Undo that came too late. */
  const [note, setNote] = useState('');
  const last = made.at(-1) ?? null;
  const undo = () => {
    if (!last) return;
    setMade(made.slice(0, -1));
    const isStanding = canUndo(last.change);
    undoChange(last.change);
    setNote(isStanding ? '' : `Not undone: “${last.title}” was changed since.`);
    if (last.piece) select(last.piece);
    // While there is more to undo the keyboard stays on Undo.
    const bar = made.length === 1 && last.piece;
    if (bar) requestAnimationFrame(() => barOf(bar)?.focus({ preventScroll: true }));
  };
  const press = useEffectEvent((event: KeyboardEvent) => {
    if (undoKey(event) !== 'undo' || !last) return;
    if (event.target instanceof Element && event.target.closest(TYPING)) return;
    event.preventDefault();
    undo();
  });
  useEffect(() => {
    const heard = (event: KeyboardEvent) => press(event);
    document.addEventListener('keydown', heard);
    return () => document.removeEventListener('keydown', heard);
  }, []);
  return {
    words: note || (last?.words ?? ''),
    canUndo: last !== null,
    undo,
    push: (done: CalendarDone | null) => {
      if (!done) return;
      setNote('');
      setMade(was => [...was, done]);
    },
  };
}

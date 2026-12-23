import type { KeyboardEvent, PointerEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { Student } from '../../../data-api/students.ts';
import type { Place } from '../model/moves.ts';
import { NAME } from '../model/moves.ts';

/** Milliseconds the pointer rests on a name first, so moving across the names doesn't flash cards. */
const REST = 400;

/** The card on a student's name: after a rest on it with the pointer, or at once when a key chooses it. */
export function useNameCard(students: readonly Student[], place: Place | null) {
  const [row, setRow] = useState<number | null>(null);
  const resting = useRef<{ readonly row: number | null; readonly timer?: ReturnType<typeof setTimeout> }>({
    row: null,
  });
  const rest = (next: number | null) => {
    if (next === resting.current.row) return;
    clearTimeout(resting.current.timer);
    setRow(null);
    resting.current = { row: next, ...(next !== null && { timer: setTimeout(() => setRow(next), REST) }) };
  };
  /** Puts it away. The pointer has to leave the name before it opens there again. */
  const close = () => {
    clearTimeout(resting.current.timer);
    setRow(null);
  };
  useEffect(() => () => clearTimeout(resting.current.timer), []);
  const student = row === null ? undefined : students[row];
  return {
    shown: row !== null && student ? { row, student } : null,
    close,
    onPointerOver: ({ target, pointerType }: PointerEvent) => {
      const name = target instanceof Element && target.closest<HTMLElement>('[data-name]');
      rest(name && pointerType !== 'touch' ? Number(name.dataset['name']) : null);
    },
    onPointerLeave: () => rest(null),
    /** Once the key is up, so running down the names draws one card, not each. */
    onKeyUp: ({ key, target, currentTarget }: KeyboardEvent) => {
      const isMove = key.startsWith('Arrow') || key === 'Home' || key === 'End' || key === 'Tab';
      if (isMove && target === currentTarget && place?.column === NAME) setRow(place.row);
    },
  };
}

import type { MouseEvent } from 'react';
import { useRef } from 'react';
import type { StudentId } from '../../../data-api/ids.ts';

/** A − or + this soon after its level was picked, and this near the same place, is a second press on the level: they come
    up under the pointer. From the keyboard, a click has no detail, and is never one. */
const AGAIN = { ms: 1000, px: 4, fingerPx: 10 };

/** Not every browser says so on a click, and then the press before it does. */
const isFinger = ({ nativeEvent }: MouseEvent, pressedBy: string): boolean =>
  (('pointerType' in nativeEvent && nativeEvent.pointerType) || pressedBy) === 'touch';

const isAgain = (press: MouseEvent, last: MouseEvent, pressedBy: string): boolean =>
  last.detail > 0 &&
  press.detail > 0 &&
  press.timeStamp - last.timeStamp < AGAIN.ms &&
  Math.hypot(press.clientX - last.clientX, press.clientY - last.clientY) <=
    (isFinger(press, pressedBy) ? AGAIN.fingerPx : AGAIN.px);

interface Picked {
  readonly press: MouseEvent;
  readonly key: number;
  readonly studentId: StudentId;
}

/** Tells a second press on a level from a press on the − or + that came up in it. */
export function usePickedAgain(studentId: StudentId) {
  const picked = useRef<Picked>(null);
  const pressedBy = useRef('');
  return {
    onPointerDown: ({ pointerType }: { readonly pointerType: string }) => {
      pressedBy.current = pointerType;
    },
    pick: (press: MouseEvent, key: number) => {
      picked.current = { press, key, studentId };
    },
    clear: () => {
      picked.current = null;
    },
    /** Asked once for each press on − or +. */
    takeAgain: (press: MouseEvent, key: number): boolean => {
      const last = picked.current;
      picked.current = null;
      return last?.key === key && last.studentId === studentId && isAgain(press, last.press, pressedBy.current);
    },
  };
}

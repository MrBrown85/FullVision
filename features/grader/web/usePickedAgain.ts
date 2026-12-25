import type { MouseEvent } from 'react';
import { useRef } from 'react';
import type { StudentId } from '../../../data-api/ids.ts';

/** A − or + this soon after its level was picked, and this near the same place, is a second press on the level: they come
    up under the pointer. From the keyboard, a click has no detail, and is never one. */
const AGAIN = { ms: 1000, px: 4, fingerPx: 10 };

/** Where a press went down, and by what. A click can't say: the browser moves a tap's on to the button it takes it for, and
    not every browser says it was a finger. */
interface Down {
  readonly clientX: number;
  readonly clientY: number;
  readonly pointerType?: string;
}

interface Press {
  readonly click: MouseEvent;
  readonly down: Down;
}

const isAgain = (press: Press, last: Press): boolean =>
  last.click.detail > 0 &&
  press.click.detail > 0 &&
  press.click.timeStamp - last.click.timeStamp < AGAIN.ms &&
  Math.hypot(press.down.clientX - last.down.clientX, press.down.clientY - last.down.clientY) <=
    (press.down.pointerType === 'touch' ? AGAIN.fingerPx : AGAIN.px);

interface Picked {
  readonly press: Press;
  readonly key: number;
  readonly studentId: StudentId;
}

/** Tells a second press on a level from a press on the − or + that came up in it. */
export function usePickedAgain(studentId: StudentId) {
  const picked = useRef<Picked>(null);
  const down = useRef<Down>(null);
  /** The click, and where it went down: only its own, so a click with none is where it says. */
  const pressOf = (click: MouseEvent): Press => {
    const press = { click, down: down.current ?? click };
    down.current = null;
    return press;
  };
  return {
    onPointerDown: ({ clientX, clientY, pointerType }: Required<Down>) => {
      down.current = { clientX, clientY, pointerType };
    },
    /** Asked at each press on a level. One that was chosen is cleared by it, and has no − or + after. */
    note: (click: MouseEvent, key: number, wasChosen: boolean) => {
      const press = pressOf(click);
      picked.current = wasChosen ? null : { press, key, studentId };
    },
    /** Asked once for each press on − or +. */
    takeAgain: (click: MouseEvent, key: number): boolean => {
      const last = picked.current;
      const press = pressOf(click);
      picked.current = null;
      return last?.key === key && last.studentId === studentId && isAgain(press, last.press);
    },
  };
}

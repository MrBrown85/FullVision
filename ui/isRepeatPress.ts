import type { MouseEvent } from 'react';

/** A finger's second tap lands this near its first. */
const NEAR = 10;
let last: { readonly x: number; readonly y: number } | null = null;

// A key or a scroll between two presses can bring another student's button to the same place, and the browser counts on.
for (const moved of ['keydown', 'wheel', 'touchmove'])
  window.addEventListener(moved, () => (last = null), { capture: true, passive: true });

/** The second press of a double click, or a third, in one place. On a button that puts something on and takes it off again
    it counts for nothing: a double click would leave it as it was. Asked once for each press. The browser counts presses
    close together in time, so one a moment later is the teacher's own; but it counts two quick taps some way apart too,
    such as a level's and its −'s, and those are two presses. From the keyboard a click has no count, and is never one. */
export function isRepeatPress({
  detail,
  clientX: x,
  clientY: y,
}: Pick<MouseEvent, 'detail' | 'clientX' | 'clientY'>): boolean {
  const was = last;
  last = detail > 0 ? { x, y } : null;
  return detail > 1 && was !== null && Math.hypot(x - was.x, y - was.y) <= NEAR;
}

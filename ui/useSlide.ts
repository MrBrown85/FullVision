import type { RefObject } from 'react';
import { useLayoutEffect, useRef } from 'react';

interface Spot {
  readonly left: number;
  readonly top: number;
  readonly width: number;
}
const spotOf = ({ offsetLeft: left, offsetTop: top, offsetWidth: width }: HTMLElement): Spot => ({ left, top, width });

const still = matchMedia('(prefers-reduced-motion: reduce)');
const SLIDE = { duration: 220, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' };

/** Where the pill stood in a row that may be about to be drawn afresh, as a new page draws its own. */
interface Held {
  readonly row: string;
  readonly chosen: string;
  readonly spot: Spot;
  /** When it was pressed, or, `isSliding`, when its slide from there began. */
  readonly at: number;
  readonly isSliding: boolean;
}
let held: Held | null = null;
/** A row pressed this long ago isn't drawn again for that press. */
const SOON = 1000;

function heldFor(row: string): Held | null {
  if (held?.row !== row) return null;
  return performance.now() - held.at < (held.isSliding ? SLIDE.duration : SOON) ? held : null;
}

/** The pill of a row of buttons with one lit slides from the last one lit to the new one, in today's app's time and way
 * (shared/seg-glide.ts). Nothing waits for it. Put `pill` on a span inside the lit button, which fills it.
 *
 * `row` names the row. `hold` lets the next row drawn by that name slide on from this one: call it as one is pressed, or as
 * the row goes. Without it a new row is only there, as the same choice of another student must be. */
export function useSlide(
  chosen: string,
  row: string,
): { readonly pill: RefObject<HTMLSpanElement | null>; readonly hold: () => void } {
  const pill = useRef<HTMLSpanElement>(null);
  const last = useRef<{ readonly chosen: string; readonly button: HTMLElement; readonly spot: Spot } | null>(null);
  useLayoutEffect(() => {
    const button = pill.current?.parentElement;
    const own = last.current;
    const was = own ?? heldFor(row);
    last.current = button ? { chosen, button, spot: spotOf(button) } : null;
    if (!was || was.chosen === chosen) return;
    const gone = own ? 0 : slidFor(heldFor(row));
    held = null;
    if (!button || still.matches) return;
    // Measured now where it still stands: the window may have changed since.
    const from = own?.button.isConnected ? spotOf(own.button) : was.spot;
    const to = spotOf(button);
    const start = `translate(${from.left - to.left}px, ${from.top - to.top}px) scaleX(${from.width / to.width})`;
    const slide = pill.current?.animate([{ transform: start }, { transform: 'none' }], SLIDE);
    if (slide) slide.currentTime = gone;
    held = { row, chosen: was.chosen, spot: from, at: performance.now() - gone, isSliding: true };
  });
  const hold = () => {
    if (!last.current || heldFor(row)?.isSliding) return;
    held = { row, chosen: last.current.chosen, spot: last.current.spot, at: performance.now(), isSliding: false };
  };
  return { pill, hold };
}

/** How long a slide taken on from another row has run. */
const slidFor = (was: Held | null): number => (was?.isSliding ? performance.now() - was.at : 0);

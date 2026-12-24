import type { RefObject } from 'react';
import { useLayoutEffect, useState } from 'react';

/** What the middle row has to fit in, in pixels. */
export interface Room {
  readonly windowHeight: number;
  /** Where the row starts with the page scrolled to its top. */
  readonly top: number;
  /** Across the inside of a tile of the left column, less its padding and border. */
  readonly across: number;
  /** The tiles are one under another. */
  readonly isStacked: boolean;
}

const TILE_SIDES = 42;
const narrow = matchMedia('(max-width: 900px)');

function measure(row: HTMLElement): Room {
  const left = row.firstElementChild;
  let scrolled = window.scrollY;
  for (let box = row.parentElement; box; box = box.parentElement) scrolled += box.scrollTop;
  return {
    windowHeight: window.innerHeight,
    top: Math.round(row.getBoundingClientRect().top + scrolled),
    across: (left?.clientWidth ?? 0) - TILE_SIDES,
    isStacked: narrow.matches,
  };
}

const isSame = (a: Room, b: Room): boolean =>
  a.windowHeight === b.windowHeight && a.top === b.top && a.across === b.across && a.isStacked === b.isStacked;

/** Measured before the row is painted, and again when the window, what is above the row, or its width changes: the student
 * list or Help sliding, a photo warning arriving, the fonts. */
export function useRoom(row: RefObject<HTMLElement | null>): Room | null {
  const [room, setRoom] = useState<Room | null>(null);
  useLayoutEffect(() => {
    const element = row.current;
    if (!element) return undefined;
    const look = () => {
      const now = measure(element);
      setRoom(was => (was && isSame(was, now) ? was : now));
    };
    look();
    const watch = new ResizeObserver(look);
    if (element.firstElementChild) watch.observe(element.firstElementChild);
    const watchAbove = () => {
      for (let above = element.previousElementSibling; above; above = above.previousElementSibling)
        watch.observe(above);
    };
    watchAbove();
    // One can be added above it later, or go.
    const added = new MutationObserver(() => {
      watchAbove();
      look();
    });
    if (element.parentElement) added.observe(element.parentElement, { childList: true });
    window.addEventListener('resize', look);
    return () => {
      watch.disconnect();
      added.disconnect();
      window.removeEventListener('resize', look);
    };
  }, [row]);
  return room;
}

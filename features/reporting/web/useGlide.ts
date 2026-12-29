import type { RefObject } from 'react';
import { useLayoutEffect, useRef } from 'react';

const GLIDE = { duration: 200, easing: 'cubic-bezier(.2,.8,.2,1)' };
const FADE = { duration: 160 };
/** More than these at once is a whole comment written, which is just there. */
const FEW = 2;

/** Where each box and sentence stands in the column, wherever it is scrolled and whatever is moving. */
function placesIn(column: HTMLElement): ReadonlyMap<string, { readonly top: number; readonly element: HTMLElement }> {
  const places = new Map<string, { readonly top: number; readonly element: HTMLElement }>();
  for (const element of column.querySelectorAll<HTMLElement>('[data-box], [data-line]')) {
    let top = 0;
    for (let at: Element | null = element; at instanceof HTMLElement && at !== column; at = at.offsetParent) {
      top += at.offsetTop;
    }
    const { box, line } = element.dataset;
    places.set(line === undefined ? `box:${box}` : `line:${line}`, { top, element });
  }
  return places;
}

type Places = ReturnType<typeof placesIn>;

/** What moved glides from where it was, and a new sentence or two opens downward. With Reduce Motion each fades. A sentence
    in a box that moved goes with its box. */
function glide(was: Places, places: Places): void {
  const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const movedBy = (key: string) => (was.get(key)?.top ?? 0) - (places.get(key)?.top ?? 0);
  const fresh = [...places].filter(([key]) => key.startsWith('line:') && !was.has(key));
  for (const [key, { element }] of places) {
    if (!was.has(key)) continue;
    const box = key.startsWith('line:') && element.closest<HTMLElement>('[data-box]')?.dataset['box'];
    const by = movedBy(key) - (box ? movedBy(`box:${box}`) : 0);
    if (Math.abs(by) < 1) continue;
    if (isStill) element.animate([{ opacity: 0 }, { opacity: 1 }], FADE);
    else element.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], GLIDE);
  }
  for (const [, { element }] of fresh.length <= FEW ? fresh : []) {
    if (isStill) element.animate([{ opacity: 0 }, { opacity: 1 }], FADE);
    else element.animate([{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0 0)' }], GLIDE);
  }
}

/** The column's boxes and sentences glide when `changed` does, and after a press in it, which can open a box or a row that
    only it knows of. Give what it returns to the column's `onClickCapture`. */
export function useGlide(column: RefObject<HTMLElement | null>, changed: unknown): () => void {
  const last = useRef<{ changed: unknown; places: Places | null; isPressed: boolean }>({
    changed,
    places: null,
    isPressed: false,
  });
  const move = () => {
    if (!column.current) return;
    const { places: was } = last.current;
    last.current.places = placesIn(column.current);
    if (was) glide(was, last.current.places);
  };
  useLayoutEffect(() => {
    const isMoved = last.current.changed !== changed || last.current.isPressed;
    last.current.changed = changed;
    if (isMoved) move();
    else if (column.current) last.current.places = placesIn(column.current);
  });
  return () => {
    if (!column.current) return;
    last.current.places = placesIn(column.current);
    last.current.isPressed = true;
    // What the press opens is drawn by then, and not yet shown.
    requestAnimationFrame(() => {
      move();
      last.current.isPressed = false;
    });
  };
}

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

/** When `changed` does, what moved in the column glides from where it was, and a new sentence or two opens downward. With
    Reduce Motion each fades. A sentence in a box that moved goes with its box. */
export function useGlide(column: RefObject<HTMLElement | null>, changed: unknown): void {
  const last = useRef<{ readonly changed: unknown; readonly places: ReturnType<typeof placesIn> } | null>(null);
  useLayoutEffect(() => {
    if (!column.current) return;
    const places = placesIn(column.current);
    const was = last.current;
    last.current = { changed, places };
    if (!was || was.changed === changed) return;
    const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const movedBy = (key: string) => (was.places.get(key)?.top ?? 0) - (places.get(key)?.top ?? 0);
    const fresh = [...places].filter(([key]) => key.startsWith('line:') && !was.places.has(key));
    for (const [key, { element }] of places) {
      if (!was.places.has(key)) continue;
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
  });
}

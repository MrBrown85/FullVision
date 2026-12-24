import type { RefObject } from 'react';
import { useLayoutEffect, useRef } from 'react';

const still = matchMedia('(prefers-reduced-motion: reduce)');
const TIMING = { duration: 200, easing: 'cubic-bezier(0.25, 0.1, 0.25, 1)' };

/** Glides what is inside `box` from where it was to where it is when `change` does. The one named by it spreads from its
 * own edge. With Reduce Motion each is there at once, and fades up. */
export function useMoved(box: RefObject<HTMLElement | null>, change: string): void {
  const last = useRef<{ readonly change: string; readonly places: ReadonlyMap<string, DOMRect> }>(null);
  useLayoutEffect(() => {
    const origin = box.current?.getBoundingClientRect();
    if (!box.current || !origin) return;
    const cards = [...box.current.querySelectorAll<HTMLElement>('[data-moves]')];
    const nameOf = (card: HTMLElement) => card.dataset['moves'] ?? '';
    const places = new Map(
      cards.map(card => {
        const { left, top, width, height } = card.getBoundingClientRect();
        return [nameOf(card), new DOMRect(left - origin.left, top - origin.top, width, height)];
      }),
    );
    const was = last.current;
    last.current = { change, places };
    if (!was || was.change === change) return;
    for (const card of cards) {
      const [from, to] = [was.places.get(nameOf(card)), places.get(nameOf(card))];
      if (!from || !to) continue;
      const [across, down] = [from.x - to.x, from.y - to.y];
      const isOpening = nameOf(card) === change;
      if (Math.abs(across) < 1 && Math.abs(down) < 1 && !isOpening) continue;
      if (still.matches) card.animate([{ opacity: 0.45 }, { opacity: 1 }], TIMING);
      else {
        card.animate([{ transform: `translate(${across}px, ${down}px)` }, { transform: 'none' }], TIMING);
        if (isOpening) card.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], TIMING);
      }
    }
  });
}

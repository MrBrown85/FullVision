import type { RefObject } from 'react';
import { useLayoutEffect, useRef } from 'react';

interface Spot {
  readonly left: number;
  readonly top: number;
  /** What it was in. */
  readonly home: string | null | undefined;
}

const still = matchMedia('(prefers-reduced-motion: reduce)');

/** What went to another place glides there from where it was. With Reduce Motion it fades. `what` is each thing that can
 * move, by its data attribute, and `home` the attribute that names the place it is in. */
export function useGlide(list: RefObject<HTMLElement | null>, what: string, home: string): void {
  const last = useRef<ReadonlyMap<string, Spot>>(new Map());
  useLayoutEffect(() => {
    const inside = list.current;
    if (!inside) return;
    const origin = inside.getBoundingClientRect();
    const now = new Map<string, Spot>();
    for (const element of inside.querySelectorAll<HTMLElement>(what)) {
      const id = Object.values(element.dataset)[0] ?? '';
      const { left, top } = element.getBoundingClientRect();
      const spot = {
        left: left - origin.left,
        top: top - origin.top,
        home: element.closest(`[${home}]`)?.getAttribute(home),
      };
      const was = last.current.get(id);
      now.set(id, spot);
      if (!was || was.home === spot.home) continue;
      const from = `translate(${was.left - spot.left}px, ${was.top - spot.top}px)`;
      const frames = still.matches ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: from }, { transform: 'none' }];
      element.animate(frames, { duration: still.matches ? 150 : 200, easing: 'cubic-bezier(0.25, 0.1, 0.25, 1)' });
    }
    last.current = now;
  });
}

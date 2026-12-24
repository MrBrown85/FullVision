import type { RefObject } from 'react';
import { useLayoutEffect, useRef } from 'react';

const still = matchMedia('(prefers-reduced-motion: reduce)');

/** Slides the children of `list` from where they were to where they are when `order` changes. With Reduce Motion one that
 * moved is there at once, and fades up. A child is known by its first link. */
export function useSlide(list: RefObject<HTMLElement | null>, order: string): void {
  const last = useRef<{ readonly order: string; readonly places: ReadonlyMap<string, readonly [number, number]> }>(
    null,
  );
  useLayoutEffect(() => {
    const children = [...(list.current?.children ?? [])].filter(child => child instanceof HTMLElement);
    const nameOf = (child: HTMLElement) => child.querySelector('a')?.getAttribute('href') ?? '';
    const places = new Map(children.map(child => [nameOf(child), [child.offsetLeft, child.offsetTop] as const]));
    const was = last.current;
    last.current = { order, places };
    if (!was || was.order === order) return;
    for (const child of children) {
      const [now, before] = [places.get(nameOf(child)), was.places.get(nameOf(child))];
      if (!now || !before || (now[0] === before[0] && now[1] === before[1])) continue;
      const from = still.matches
        ? { opacity: 0.45 }
        : { transform: `translate(${before[0] - now[0]}px, ${before[1] - now[1]}px)` };
      child.animate([from, still.matches ? { opacity: 1 } : { transform: 'none' }], {
        duration: 250,
        easing: 'cubic-bezier(0.25, 0.1, 0.25, 1)',
      });
    }
  });
}

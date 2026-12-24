import { useLayoutEffect, useRef } from 'react';

const still = matchMedia('(prefers-reduced-motion: reduce)');
const EASE = 'cubic-bezier(0.2, 0.7, 0.2, 1)';

/** Slides a list's items to their new places when `order` changes, and fades in those that are new. With Reduce Motion
 * they all fade. Give the ref to the list. */
export function useSliding(order: string) {
  const list = useRef<HTMLDivElement>(null);
  const last = useRef<{ readonly order: string; readonly places: ReadonlyMap<Element, DOMRect> } | null>(null);
  useLayoutEffect(() => {
    const items = [...(list.current?.children ?? [])];
    const places = new Map(items.map(item => [item, item.getBoundingClientRect()]));
    const was = last.current;
    last.current = { order, places };
    if (!was || was.order === order) return;
    for (const [item, now] of places) {
      const before = still.matches ? undefined : was.places.get(item);
      const from = before
        ? { transform: `translate(${before.left - now.left}px, ${before.top - now.top}px)` }
        : { opacity: 0 };
      item.animate([from, before ? { transform: 'none' } : { opacity: 1 }], { duration: 220, easing: EASE });
    }
  }, [order]);
  return list;
}

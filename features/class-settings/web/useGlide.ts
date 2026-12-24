import type { RefObject } from 'react';
import { useLayoutEffect, useRef } from 'react';

const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** For a list whose rows move: each glides from where it was, or under Reduce Motion fades up where it is. Rows are
    marked with `data-glides`, and `order` changes when they move. */
export function useGlide(order: string): RefObject<HTMLOListElement | null> {
  const list = useRef<HTMLOListElement>(null);
  const tops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const was = tops.current;
    const now = new Map<string, number>();
    for (const row of list.current?.querySelectorAll<HTMLElement>('[data-glides]') ?? []) {
      const key = row.dataset['glides'] ?? '';
      now.set(key, row.offsetTop);
      const from = (was.get(key) ?? row.offsetTop) - row.offsetTop;
      const start = calm.matches ? { opacity: 0 } : { transform: `translateY(${from}px)` };
      if (from) row.animate([start, {}], { duration: 200, easing: 'ease' });
    }
    tops.current = now;
  }, [order]);
  return list;
}

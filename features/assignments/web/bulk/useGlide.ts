import { useLayoutEffect, useRef } from 'react';

const still = matchMedia('(prefers-reduced-motion: reduce)');

/** Rows slide to a new order in 200 ms. With Reduce Motion each one that moved fades in where it is. `order`: the rows,
    as one text. */
export function useGlide(order: string) {
  const body = useRef<HTMLTableSectionElement>(null);
  const last = useRef<{ readonly order: string; readonly tops: ReadonlyMap<Element, number> }>(null);
  useLayoutEffect(() => {
    const rows = [...(body.current?.children ?? [])];
    const tops = new Map(rows.map(row => [row, row.getBoundingClientRect().top]));
    const was = last.current;
    last.current = { order, tops };
    if (!was || was.order === order) return;
    for (const [row, top] of tops) {
      const by = (was.tops.get(row) ?? top) - top;
      if (!by) continue;
      row.animate(
        still.matches
          ? [{ opacity: 0.4 }, { opacity: 1 }]
          : [{ transform: `translateY(${by}px)` }, { transform: 'none' }],
        { duration: 200, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
      );
    }
  });
  return body;
}

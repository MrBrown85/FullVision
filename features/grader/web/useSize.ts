import type { RefObject } from 'react';
import { useLayoutEffect, useState } from 'react';

/** How wide a part's inside is. */
export function useWidth(part: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    if (!part.current) return undefined;
    const watch = new ResizeObserver(([seen]) => setWidth(seen?.contentRect.width ?? 0));
    watch.observe(part.current);
    return () => watch.disconnect();
  }, [part]);
  return width;
}

const isCut = (name: HTMLElement): boolean => name.scrollWidth > name.clientWidth + 1;

/** Short level names, EMG for Emerging, on every level not chosen as soon as one of them would be cut. The chosen one,
    with its − and + beside it, turns only when its own name doesn't fit. */
export function useShortNames(cards: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const names = [...(cards.current?.querySelectorAll<HTMLElement>('[data-name]') ?? [])];
    const others = names.filter(name => !name.closest('[data-level]')).some(isCut);
    for (const name of names) {
      const isShort = name.closest('[data-level]') ? isCut(name) : others;
      name.toggleAttribute('data-short', isShort);
    }
  });
}

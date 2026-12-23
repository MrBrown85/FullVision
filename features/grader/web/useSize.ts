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

/** Short level names, EMG for Emerging, on every level together as soon as one of them would be cut. */
export function useShortNames(cards: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const names = [...(cards.current?.querySelectorAll<HTMLElement>('[data-name]') ?? [])];
    const shorten = (isShort: boolean) => names.forEach(name => name.toggleAttribute('data-short', isShort));
    // Measured whole: a chosen level is wider with its whole name.
    shorten(false);
    if (names.some(isCut)) shorten(true);
  });
}

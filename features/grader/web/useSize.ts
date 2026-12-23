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

/** What − and + take beside a chosen name, with the edges (LevelPick.module.css). A rubric's own levels, which are
    numbered, have neither. */
const SIGNS = 61;

const isTight = (name: HTMLElement): boolean => {
  const level = name.closest('button')?.parentElement;
  if (!level || name.previousElementSibling) return isCut(name);
  return name.scrollWidth + SIGNS > level.clientWidth;
};

/** Short level names, EMG for Emerging, on every level together as soon as one of them wouldn't fit chosen. Which is chosen
    changes nothing. */
export function useShortNames(cards: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const names = [...(cards.current?.querySelectorAll<HTMLElement>('[data-name]') ?? [])];
    const shorten = (isShort: boolean) => names.forEach(name => name.toggleAttribute('data-short', isShort));
    // Measured whole.
    shorten(false);
    if (names.some(isTight)) shorten(true);
  });
}

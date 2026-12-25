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

/** What stands beside a name in its level, edges and all (LevelPick.module.css): nothing, or − and + once it is chosen.
    Then the least a chosen level takes, with its name short. */
const EDGES = 8;
const SIGNS = 61;
const SHORTEST = 93;

/** One bar's names, all measured whole. A rubric's own levels, which are numbered, have no − and +: short together. */
function shortIn(bar: Element): void {
  const names = [...bar.querySelectorAll<HTMLElement>('[data-name]')];
  const shorten = (some: readonly HTMLElement[]) => some.forEach(name => name.setAttribute('data-short', ''));
  names.forEach(name => name.removeAttribute('data-short'));
  if (names.some(name => name.previousElementSibling)) return names.some(isCut) ? shorten(names) : undefined;
  const isChosen = (name: HTMLElement) => name.closest('[aria-pressed]')?.getAttribute('aria-pressed') === 'true';
  const [chosen, others] = [names.filter(isChosen), names.filter(name => !isChosen(name))];
  const each = bar.firstElementChild?.clientWidth ?? 0;
  // On a phone the chosen level takes a little from the others.
  const taken = chosen.length ? Math.max(0, SHORTEST - each) / others.length : 0;
  const areTight = others.some(name => name.scrollWidth + EDGES > each - taken);
  const isTight = chosen.some(name => name.scrollWidth + SIGNS > each);
  if (isTight) shorten(chosen);
  if (areTight) shorten(others);
}

/** Short level names, EMG for Emerging, only where there is no room for whole ones. The chosen level's is short when it
    doesn't fit beside its − and +. The others are short together, once one of theirs doesn't fit. */
export function useShortNames(cards: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const names = cards.current?.querySelectorAll('[data-name]') ?? [];
    new Set([...names].map(name => name.closest('[role=group]'))).forEach(bar => bar && shortIn(bar));
  });
}

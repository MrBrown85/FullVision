import type { RefObject } from 'react';
import { useEffect, useRef } from 'react';

interface Wanted {
  /** What to find in the pages. */
  readonly find: string;
  /** The words it has once the pages are drawn again: until then another row may stand there. */
  readonly words?: string;
  readonly isAll?: boolean;
  readonly isFlashed?: boolean;
}

export type Soon = (wanted: Wanted) => void;

/** How long to wait for the pages to be drawn again. A slow machine takes a second or two. */
const LONGEST = 5000;

const isStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function flash(found: Iterable<Element>): void {
  for (const at of found)
    at.animate([{ opacity: 1 }, { opacity: 0.3 }, { opacity: 1 }], { duration: 400, iterations: 2 });
}

function putKeyboard(at: HTMLElement, isAll: boolean): void {
  at.focus({ preventScroll: true });
  if (!at.isContentEditable) return;
  const words = document.createRange();
  words.selectNodeContents(at);
  if (!isAll) words.collapse(false);
  getSelection()?.removeAllRanges();
  getSelection()?.addRange(words);
}

/** Puts the keyboard on something in the pages, now or once they have been drawn again after a change. */
export function useSoon(pane: RefObject<HTMLElement | null>): Soon {
  const wanted = useRef<(Wanted & { readonly until: number }) | null>(null);
  const go = () => {
    const now = wanted.current;
    if (!now) return;
    if (performance.now() > now.until) wanted.current = null;
    const found = [...(pane.current?.querySelectorAll<HTMLElement>(now.find) ?? [])];
    const at = now.words === undefined ? found[0] : found.find(each => each.textContent === now.words);
    if (!at) return;
    wanted.current = null;
    putKeyboard(at, now.isAll ?? false);
    at.scrollIntoView({ block: 'nearest', behavior: isStill() ? 'auto' : 'smooth' });
    if (now.isFlashed) flash(found);
  };
  // After every draw: the pages are measured a few at a time, and this has nothing to do most times.
  useEffect(go);
  return next => {
    wanted.current = { ...next, until: performance.now() + LONGEST };
    go();
  };
}

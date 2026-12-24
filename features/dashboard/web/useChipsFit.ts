import type { RefObject } from 'react';
import { useLayoutEffect } from 'react';

/** Short of room beside them, the longest title is cut, then the next, and only then is the last chip left out. A count is
 * never cut. */
function fit(box: HTMLElement): void {
  const chips = [...box.children].filter(chip => chip instanceof HTMLElement);
  const isTight = () => box.scrollWidth > box.clientWidth;
  const longest = [...chips].sort((a, b) => (b.textContent ?? '').length - (a.textContent ?? '').length);
  for (const chip of chips) chip.hidden = false;
  for (let shown = chips.length; ; shown -= 1) {
    for (const chip of chips) delete chip.dataset['short'];
    for (const chip of longest) if (!chip.hidden && isTight()) chip.dataset['short'] = '';
    const last = chips[shown - 1];
    if (!last || !isTight()) return;
    last.hidden = true;
  }
}

/** Again as the box changes size, or its `words` do. */
export function useChipsFit(box: RefObject<HTMLElement | null>, words: string): void {
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return undefined;
    fit(element);
    const watch = new ResizeObserver(() => fit(element));
    watch.observe(element);
    return () => watch.disconnect();
  }, [box, words]);
}

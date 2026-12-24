import type { RefObject } from 'react';
import { useLayoutEffect } from 'react';

/** A hook that fits a part to its room, as it is drawn and as its width changes. All the parts asked about are fitted
    together: measuring each in its turn would lay the page out again for every row of a class. */
export function fitting(fit: (parts: readonly HTMLElement[]) => void) {
  const drawn = new Set<HTMLElement>();
  const fitNow = () => {
    fit([...drawn].filter(part => part.isConnected));
    drawn.clear();
  };
  /** Before the browser paints what was just drawn. */
  const fitSoon = (part: HTMLElement) => {
    if (!drawn.size) queueMicrotask(fitNow);
    drawn.add(part);
  };
  const resized = new ResizeObserver(entries =>
    fit(entries.flatMap(({ target }) => (target instanceof HTMLElement ? [target] : []))),
  );
  return function useFitted(part: RefObject<HTMLElement | null>): void {
    useLayoutEffect(() => {
      if (part.current) fitSoon(part.current);
    });
    useLayoutEffect(() => {
      const { current } = part;
      if (!current) return undefined;
      resized.observe(current);
      return () => resized.unobserve(current);
    }, [part]);
  };
}

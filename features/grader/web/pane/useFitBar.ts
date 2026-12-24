import type { RefObject } from 'react';
import { useLayoutEffect, useState } from 'react';

/** With less room each time: whole words; icons; no last words; two rows. */
const FORMS = ['words', 'icons', 'tiny', 'wrap'] as const;

/** Gives a tool bar the first of its forms that fits in `room` (`data-form`), and answers how tall it is then. */
export function useFitBar(bar: RefObject<HTMLElement | null>, room: number): number {
  const [height, setHeight] = useState(40);
  // At each draw: what is in it changes too.
  useLayoutEffect(() => {
    const at = bar.current;
    if (!at || !room) return;
    for (const form of FORMS) {
      at.setAttribute('data-form', form);
      if (at.scrollWidth <= room + 1) return;
    }
  });
  const isThere = room > 0;
  useLayoutEffect(() => {
    if (!isThere || !bar.current) return undefined;
    const watch = new ResizeObserver(([seen]) => setHeight(seen?.borderBoxSize[0]?.blockSize ?? 40));
    watch.observe(bar.current);
    return () => watch.disconnect();
  }, [bar, isThere]);
  return height;
}

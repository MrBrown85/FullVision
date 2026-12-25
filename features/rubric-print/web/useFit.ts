import { useLayoutEffect, useRef, useState } from 'react';
import type { SheetSize } from '../model/choices.ts';
import type { Fit } from '../model/words.ts';
import { fitSheets } from './fitSheets.ts';

/** Measures the sheets as they will print, off the screen. `what` is anything that changes what is printed. */
export function useFit(size: SheetSize, what: unknown) {
  const paper = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<Fit>({ scale: 1, cutOff: 0 });
  useLayoutEffect(() => {
    if (paper.current) setFit(fitSheets(paper.current, size));
  }, [size, what]);
  return { paper, fit };
}

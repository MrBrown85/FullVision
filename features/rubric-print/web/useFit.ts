import { useLayoutEffect, useRef, useState } from 'react';
import type { SheetSize } from '../model/choices.ts';
import { SIZES } from '../model/choices.ts';
import type { Fit } from '../model/words.ts';

const STEP = 0.05;

const cutOff = (sheets: readonly Element[]): number =>
  sheets.filter(sheet => sheet.scrollHeight > sheet.clientHeight + 1 || sheet.scrollWidth > sheet.clientWidth + 1)
    .length;

/** Measures the sheets as they will print, off the screen. Every page's text shrinks together, a step at a time, until all
    of them fit or it is as small as still reads. `what` is anything that changes what is printed. */
export function useFit(size: SheetSize, what: unknown) {
  const paper = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<Fit>({ scale: 1, cutOff: 0 });
  useLayoutEffect(() => {
    const sheets = [...(paper.current?.querySelectorAll('[data-sheet]') ?? [])];
    const pages = [...(paper.current?.querySelectorAll<HTMLElement>('[data-size]') ?? [])];
    const { text, least } = SIZES[size];
    const floor = least / text;
    let scale = 1;
    const measure = (): number => {
      for (const page of pages) page.style.fontSize = `${text * scale}pt`;
      return cutOff(sheets);
    };
    let over = measure();
    while (over && scale > floor) {
      scale = Math.max(floor, scale - STEP);
      over = measure();
    }
    setFit({ scale, cutOff: over });
  }, [size, what]);
  return { paper, fit };
}

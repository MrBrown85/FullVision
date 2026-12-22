import type { RefObject } from 'react';
import { useLayoutEffect, useState } from 'react';
import type { Range } from '../model/gridSize.ts';
import { COLUMN, EDGE, inView } from '../model/gridSize.ts';

interface Sheet {
  readonly names: number;
  readonly titles: number;
  readonly row: number;
  readonly rows: number;
  readonly columns: number;
}

interface OnScreen {
  readonly rows: Range;
  readonly columns: Range;
}

const NOTHING: OnScreen = { rows: { from: 0, to: 0 }, columns: { from: 0, to: 0 } };
const isSame = (a: Range, b: Range) => a.from === b.from && a.to === b.to;

/** The rows and columns to draw. It answers anew when one comes into view, not at every step of a scroll. */
export function useOnScreen(box: RefObject<HTMLElement | null>, sheet: Sheet): OnScreen {
  const { names, titles, row, rows, columns } = sheet;
  const [seen, setSeen] = useState(NOTHING);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return undefined;
    const look = () => {
      const now = {
        rows: inView(element.scrollTop, element.clientHeight - titles - EDGE, row, rows),
        columns: inView(element.scrollLeft, element.clientWidth - names, COLUMN, columns),
      };
      setSeen(was => (isSame(was.rows, now.rows) && isSame(was.columns, now.columns) ? was : now));
    };
    look();
    const resized = new ResizeObserver(look);
    resized.observe(element);
    element.addEventListener('scroll', look, { passive: true });
    return () => {
      resized.disconnect();
      element.removeEventListener('scroll', look);
    };
  }, [box, names, titles, row, rows, columns]);
  return seen;
}

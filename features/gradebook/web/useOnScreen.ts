import type { RefObject } from 'react';
import { useLayoutEffect, useState } from 'react';
import type { Range, Span } from '../model/gridSize.ts';
import { columnsInView, EDGE, rowsInView } from '../model/gridSize.ts';

interface Sheet {
  readonly names: number;
  readonly titles: number;
  readonly row: number;
  readonly students: readonly unknown[];
  readonly columns: readonly Span[];
}

interface OnScreen {
  readonly rows: Range;
  readonly columns: Range;
}

const NOTHING: OnScreen = { rows: { from: 0, to: 0 }, columns: { from: 0, to: 0 } };
const isSame = (a: Range, b: Range) => a.from === b.from && a.to === b.to;

/** The rows and columns to draw. It answers anew when one comes into view, not at every step of a scroll. */
export function useOnScreen(box: RefObject<HTMLElement | null>, sheet: Sheet): OnScreen {
  const { names, titles, row, columns } = sheet;
  const rows = sheet.students.length;
  const [seen, setSeen] = useState(NOTHING);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return undefined;
    // Kept, not asked for at each step of a scroll: the browser may have to lay the page out again to answer.
    let [width, height] = [0, 0];
    const look = () => {
      const now = {
        rows: rowsInView(element.scrollTop, height - titles - EDGE, row, rows),
        columns: columnsInView(columns, element.scrollLeft, width - names),
      };
      setSeen(was => (isSame(was.rows, now.rows) && isSame(was.columns, now.columns) ? was : now));
    };
    const measure = () => {
      [width, height] = [element.clientWidth, element.clientHeight];
      look();
    };
    measure();
    const resized = new ResizeObserver(measure);
    resized.observe(element);
    element.addEventListener('scroll', look, { passive: true });
    return () => {
      resized.disconnect();
      element.removeEventListener('scroll', look);
    };
  }, [box, names, titles, row, rows, columns]);
  return seen;
}

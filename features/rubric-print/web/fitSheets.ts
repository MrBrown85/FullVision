import type { SheetSize } from '../model/choices.ts';
import { SIZES } from '../model/choices.ts';
import type { Fit } from '../model/words.ts';

const STEP = 0.05;

const cutOff = (sheets: readonly Element[]): number =>
  sheets.filter(sheet => sheet.scrollHeight > sheet.clientHeight + 1 || sheet.scrollWidth > sheet.clientWidth + 1)
    .length;

/** Shrinks every page's text together, a step at a time, until all of the sheets in `paper` fit or it is as small as still
    reads. The Mac runs this in its web view (scripts/teacher-pack/report-page.mjs). */
export function fitSheets(paper: ParentNode, size: SheetSize): Fit {
  const sheets = [...paper.querySelectorAll('[data-sheet]')];
  const pages = [...paper.querySelectorAll<HTMLElement>('[data-size]')];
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
  return { scale, cutOff: over };
}

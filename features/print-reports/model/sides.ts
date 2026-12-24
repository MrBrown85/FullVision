// What goes on which side of a student's sheets, from how tall each block came out drawn. The page measures
// (web/readSides.ts); this only counts, in CSS pixels, 96 to the inch.

export type PaperSize = 'letter' | 'legal';

/** A row of a table. A heading names the rows under it, and never ends a side. */
export interface PaperRow {
  readonly isHeading: boolean;
  readonly cells: readonly string[];
}

/** One part of a report. With no rows it is words alone, and stays whole. */
export interface PaperBlock {
  readonly title: string;
  readonly text: string;
  readonly heads: readonly string[];
  readonly rows: readonly PaperRow[];
}

export interface PaperReport {
  readonly name: string;
  readonly blocks: readonly PaperBlock[];
}

/** The rows of a block, by its place in the report, that go on one side: from the first up to, not with, the last. */
export interface PaperPiece {
  readonly block: number;
  readonly from: number;
  readonly to: number;
  /** Taller than a whole side: what runs past the foot does not print, so whoever prints has to say so. */
  readonly isTooLong: boolean;
}

/** How tall a report came out drawn. */
export interface DrawnReport {
  /** The line that names the student on every side after the first. */
  readonly line: number;
  readonly blocks: readonly DrawnBlock[];
}

interface DrawnBlock {
  /** Its title and its column heads, which come again with every piece. */
  readonly around: number;
  readonly rows: readonly { readonly tall: number; readonly isHeading: boolean }[];
}

/** 1/4 inch at the top, 1/2 at the sides, 3/8 at the foot. The browser is given none, so it adds no date or address. */
export const MARGIN = { top: 24, side: 48, foot: 36 };
/** Between one block and the next. */
export const GAP = 12;
export const WIDTH = 816;
const HEIGHT = { letter: 1056, legal: 1344 };

/** A side stops just short of its paper: WebKit rounds a page's height down, and one as tall as its page runs onto another. */
export const sideHeight = (size: PaperSize): number => HEIGHT[size] - 2;

/** Where the piece that starts at row `from` ends: as many whole rows as the room holds. On an empty side, one at least. */
function endOf({ around, rows }: DrawnBlock, from: number, room: number, isEmpty: boolean): number {
  let to = from;
  let used = around;
  for (const { tall } of rows.slice(from)) {
    used += tall;
    if (used > room) break;
    to++;
  }
  if (to === rows.length) return to;
  while (to > from && rows[to - 1]?.isHeading) to--;
  return isEmpty ? Math.max(to, from + 1) : to;
}

/** Down the front, on to the back, then further sheets. An odd last side has a blank back, so the next student starts a
 * new sheet. */
export function fillSides({ line, blocks }: DrawnReport, size: PaperSize): PaperPiece[][] {
  const room = sideHeight(size) - MARGIN.top - MARGIN.foot;
  let side: PaperPiece[] = [];
  const sides = [side];
  let left = room;
  for (const [at, block] of blocks.entries()) {
    let from = 0;
    while (from < block.rows.length) {
      const to = endOf(block, from, left, side.length === 0);
      left -= block.around + block.rows.slice(from, to).reduce((sum, { tall }) => sum + tall, 0);
      if (to > from) side.push({ block: at, from, to, isTooLong: left < 0 });
      left -= GAP;
      from = to;
      if (from < block.rows.length) {
        side = [];
        sides.push(side);
        left = room - line - GAP;
      }
    }
  }
  if (sides.length % 2) sides.push([]);
  return sides;
}

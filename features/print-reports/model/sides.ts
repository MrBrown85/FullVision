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
  /** For a list side by side: the row its right column starts at. Null for any other. */
  readonly turn: number | null;
}

/** How tall a report came out drawn. */
export interface DrawnReport {
  /** The line that names the student on every side after the first. */
  readonly line: number;
  readonly blocks: readonly DrawnBlock[];
}

interface DrawnRow {
  readonly tall: number;
  readonly isHeading: boolean;
  /** Its heading, which comes again over it when a side or a column starts with this row. */
  readonly again?: number;
}

export interface DrawnBlock {
  /** Its title and its column heads, which come again with every piece. */
  readonly around: number;
  readonly rows: readonly DrawnRow[];
  /** What prints under its last row, and with no other. */
  readonly under?: number;
  /** Its rows go down two columns, side by side. */
  readonly isHalves?: boolean;
  /** It stands at the foot of the last side, whole. */
  readonly isAtFoot?: boolean;
}

/** 1/4 inch at the top, 1/2 at the sides, 3/8 at the foot. The browser is given none, so it adds no date or address. */
export const MARGIN = { top: 24, side: 48, foot: 36 };
/** Between one block and the next. */
export const GAP = 12;
export const WIDTH = 816;
const HEIGHT = { letter: 1056, legal: 1344 };

/** A side stops just short of its paper: WebKit rounds a page's height down, and one as tall as its page runs onto another. */
export const sideHeight = (size: PaperSize): number => HEIGHT[size] - 2;

const total = (rows: readonly DrawnRow[]): number =>
  rows.reduce((sum, { tall }) => sum + tall, 0) + (rows[0]?.again ?? 0);

/** How tall the rows from `from` up to, not with, `to` stand, and where a list side by side turns to its right column: as
 * even as whole rows can be, and never with a heading left at the foot of the left one. */
function stand({ around, rows, under = 0, isHalves }: DrawnBlock, from: number, to: number) {
  const all = rows.slice(from, to);
  const rest = around + (to === rows.length ? under : 0);
  if (!isHalves || all.length < 2) return { tall: rest + total(all), turn: null };
  let best = { tall: Infinity, turn: to };
  for (let turn = 1; turn < all.length; turn++) {
    if (all[turn - 1]?.isHeading) continue;
    const tall = rest + Math.max(total(all.slice(0, turn)), total(all.slice(turn)));
    if (tall < best.tall) best = { tall, turn: from + turn };
  }
  return best.tall < Infinity ? best : { tall: rest + total(all), turn: to };
}

/** Where the piece that starts at row `from` ends: as many whole rows as the room holds. On an empty side, one at least. */
function endOf(block: DrawnBlock, from: number, room: number, isEmpty: boolean): number {
  const { rows } = block;
  if (stand(block, from, rows.length).tall <= room) return rows.length;
  let to = from;
  while (to < rows.length - 1 && stand(block, from, to + 1).tall <= room) to++;
  while (to > from && rows[to - 1]?.isHeading) to--;
  return isEmpty ? Math.max(to, from + 1) : to;
}

/** Down one side after another. `rooms`: how tall the first is, and each one after. */
function flow(blocks: readonly (DrawnBlock & { readonly at: number })[], first: number, later: number) {
  let side: PaperPiece[] = [];
  const sides = [side];
  let left = first;
  for (const block of blocks) {
    let from = 0;
    while (from < block.rows.length) {
      const to = endOf(block, from, left, side.length === 0);
      const { tall, turn } = stand(block, from, to);
      if (to > from) {
        left -= tall;
        side.push({ block: block.at, from, to, isTooLong: left < 0, turn });
        left -= GAP;
      }
      from = to;
      if (from < block.rows.length) {
        side = [];
        sides.push(side);
        left = later;
      }
    }
  }
  return { sides, left };
}

const roomOn = (size: PaperSize): number => sideHeight(size) - MARGIN.top - MARGIN.foot;
const placed = (blocks: readonly DrawnBlock[]) => blocks.map((block, at) => ({ ...block, at }));

/** Down the front, on to the back, then further sheets. An odd last side has a blank back, so the next student starts a
 * new sheet. */
export function fillSides({ line, blocks }: DrawnReport, size: PaperSize): PaperPiece[][] {
  const { sides } = flow(placed(blocks), roomOn(size), roomOn(size) - line - GAP);
  if (sides.length % 2) sides.push([]);
  return sides;
}

/** One side of a student's sheets. */
export interface FilledSide {
  /** after: a part too tall for any side, alone after the report. */
  readonly kind: 'report' | 'after' | 'feedback' | 'blank';
  /** Its parts, or its cards down the left column. */
  readonly pieces: readonly PaperPiece[];
  /** Its cards down the right. */
  readonly right: readonly PaperPiece[];
  /** The part that stands at its foot. */
  readonly foot: number | null;
}

/** A whole report, drawn to be measured: its parts, and the cards that go after it, as wide as a column. */
export interface DrawnStudent extends DrawnReport {
  /** The line at the top of a page of cards. */
  readonly head: number;
  readonly cards: readonly DrawnBlock[];
}

const side = (kind: FilledSide['kind'], pieces: readonly PaperPiece[] = [], more: Partial<FilledSide> = {}) => ({
  kind,
  pieces,
  right: [],
  foot: null,
  ...more,
});

/** Down two columns a page, in order. A card is cut only when it is taller than a column: nothing moves back to fill a gap. */
function fillColumns({ head, cards }: DrawnStudent, size: PaperSize): readonly FilledSide[] {
  if (!cards.length) return [];
  const room = roomOn(size) - head - GAP;
  const whole = placed(cards).map(card => {
    const tall = stand(card, 0, card.rows.length).tall;
    return tall <= room ? { at: card.at, around: 0, rows: [{ tall, isHeading: false }], cut: card.rows.length } : card;
  });
  const { sides: columns } = flow(whole, room, room);
  const pieces = columns.map(column =>
    // A card kept whole has all its rows.
    column.map(piece => {
      const card = whole[piece.block];
      return card && 'cut' in card ? { ...piece, from: 0, to: card.cut } : piece;
    }),
  );
  return pieces.flatMap((left, i) => (i % 2 ? [] : [side('feedback', left, { right: pieces[i + 1] ?? [] })]));
}

/** Every side of a student's sheets, two to a sheet. */
export function fillReport(drawn: DrawnStudent, size: PaperSize): readonly FilledSide[] {
  const [first, later] = [roomOn(size), roomOn(size) - drawn.line - GAP];
  const blocks = placed(drawn.blocks);
  const foot = blocks.find(({ isAtFoot }) => isAtFoot);
  const tooTall = blocks.filter(block => block !== foot && block.rows.length === 1 && stand(block, 0, 1).tall > later);
  const { sides, left } = flow(
    blocks.filter(block => block !== foot && !tooTall.includes(block)),
    first,
    later,
  );
  const report = sides.map(pieces => side('report', pieces));
  const footTall = foot ? stand(foot, 0, foot.rows.length).tall : 0;
  const last = report.pop();
  const hasRoom = foot && footTall <= left;
  const ended = [
    ...report,
    ...(last ? [hasRoom ? { ...last, foot: foot.at } : last] : []),
    ...(foot && !hasRoom ? [side('report', [], { foot: foot.at })] : []),
    ...tooTall.map(({ at }) => side('after', [{ block: at, from: 0, to: 1, isTooLong: true, turn: null }])),
    ...fillColumns(drawn, size),
  ];
  return ended.length % 2 ? [...ended, side('blank')] : ended;
}

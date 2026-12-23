// The Gradebook grid's measurements, in pixels.

/** A score column. Its title leans over the columns to its right. */
export const COLUMN = 48;
/** A reading benchmark's, wider for a long word, "Intensive": the word as drawn and its line. The same font is drawn a
    few pixels wider on one computer than on the next, so the page measures the word; 58 is the Mac's. */
export const READING = 58;
export const readingWidth = (longestWord: number): number => Math.max(COLUMN, Math.round(longestWord) + 1);

/** The line under the titles, and the one beside the names. */
export const EDGE = 2;

/** A row, shorter in a window 700 px high or less. Competencies has tall ones, with room for points over their percent. */
export const rowHeight = (isTall: boolean, isShort: boolean): number => (isTall ? 48 : 40) - (isShort ? 8 : 0);

const within = (size: number, least: number, most: number): number => Math.max(least, Math.min(most, size));

/** How far the names' edge drags. */
export const NAMES = { least: 140, most: 480 } as const;
export const namesWithin = (width: number): number => within(Math.round(width), NAMES.least, NAMES.most);

/** The names as wide as the longest needs, up to 320 px or a third of the grid. Beside tall rows in a wide window they
    start wider. */
export function fittedNames(longest: number, gridWidth: number, isTall: boolean): number {
  const usual = isTall && gridWidth >= 1200 ? 240 : 200;
  return Math.max(usual, Math.min(Math.ceil(longest), 320, Math.round(gridWidth / 3)));
}

/** How far the titles' edge drags. */
export const TITLES = { least: 80, most: 400 } as const;
export const titlesWithin = (height: number): number => within(Math.round(height), TITLES.least, TITLES.most);

/** The titles as tall as the longest needs. A title runs at 45°, from 40 px along its line, with a little air after it. */
export const fittedTitles = (longest: number, isShort: boolean): number =>
  within(Math.ceil((longest + 48) / Math.SQRT2), 100, isShort ? 120 : 170);

/** The room along a slanted title's line. */
export const titleRoom = (height: number): number => height * 1.414 - 40;

/** What a screen measured in its own fonts, and the sizes the teacher kept. */
export interface Measured {
  /** The room the longest name needs, with its tags and its grade. */
  readonly longestName: number;
  /** The longest line of a slanted title. 0 in Competencies, whose headings are upright. */
  readonly longestTitle: number;
  readonly gridWidth: number;
  /** The window is 700 px high or less. */
  readonly isShort: boolean;
  /** Competencies, whose rows are tall. */
  readonly isTall: boolean;
  /** What each edge was dragged to. Null: as wide, or as tall, as the class needs. */
  readonly namesKept: number | null;
  readonly titlesKept: number | null;
}

export interface Sizes {
  readonly names: number;
  /** The slanted titles' height, and the room along one's line. */
  readonly titles: number;
  readonly titleRoom: number;
  readonly row: number;
  readonly edge: number;
}

/** The grid's sizes from what was measured: an edge the teacher dragged stays where they left it. */
export function sizesOf(measured: Measured): Sizes {
  const { namesKept, titlesKept, isTall, isShort } = measured;
  const titles = titlesKept ? titlesWithin(titlesKept) : fittedTitles(measured.longestTitle, isShort);
  return {
    names: namesKept ? namesWithin(namesKept) : fittedNames(measured.longestName, measured.gridWidth, isTall),
    titles,
    titleRoom: titleRoom(titles),
    row: rowHeight(isTall, isShort),
    edge: EDGE,
  };
}

/** The column whose slanted title is at a point `x` from the first column's left edge and `up` from the titles' foot, given
    where each column ends. */
export function titleAt(x: number, up: number, ends: readonly number[]): number | null {
  const column = ends.findIndex(end => x - up < end);
  return x < up || column < 0 ? null : column;
}

/** The first and the one after the last, among rows or among columns. */
export interface Range {
  readonly from: number;
  readonly to: number;
}

const SPARE = 4;

/** The rows in view, and a few more each side. */
export const rowsInView = (scrolled: number, room: number, size: number, count: number): Range => ({
  from: Math.max(0, Math.floor(scrolled / size) - SPARE),
  to: Math.min(count, Math.ceil((scrolled + room) / size) + SPARE),
});

/** Where a column is, from the first one's left edge. */
export interface Span {
  readonly left: number;
  readonly width: number;
}

/** The columns in view, and a few more each side. */
export function columnsInView(columns: readonly Span[], scrolled: number, room: number): Range {
  const from = columns.findIndex(({ left, width }) => left + width > scrolled);
  const to = columns.findIndex(({ left }) => left >= scrolled + room);
  const past = columns.length;
  return { from: Math.max(0, (from < 0 ? past : from) - SPARE), to: Math.min(past, (to < 0 ? past : to) + SPARE) };
}

/** Where to scroll so that a row, or a column, is wholly in view, moving no more than it needs. */
export const scrolledTo = ({ left, width }: Span, scrolled: number, room: number): number =>
  Math.min(left, Math.max(scrolled, left + width - room));

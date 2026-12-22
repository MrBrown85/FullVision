// The Gradebook grid's measurements, in pixels.

/** Every score column. Its title leans over the columns to its right. */
export const COLUMN = 48;

/** The line under the titles, and the one beside the names. */
export const EDGE = 2;

/** A row, in a window 700 px high or less and in a taller one. */
export const rowHeight = (isShort: boolean): number => (isShort ? 32 : 40);

const within = (size: number, least: number, most: number): number => Math.max(least, Math.min(most, size));

/** How far the names' edge drags. */
export const NAMES = { least: 140, most: 480 } as const;
export const namesWithin = (width: number): number => within(Math.round(width), NAMES.least, NAMES.most);

const USUAL_NAMES = 200;

/** The names as wide as the longest needs, up to 320 px or a third of the grid. */
export const fittedNames = (longest: number, gridWidth: number): number =>
  Math.max(USUAL_NAMES, Math.min(Math.ceil(longest), 320, Math.round(gridWidth / 3) || USUAL_NAMES));

/** How far the titles' edge drags. */
export const TITLES = { least: 80, most: 400 } as const;
export const titlesWithin = (height: number): number => within(Math.round(height), TITLES.least, TITLES.most);

/** The titles as tall as the longest needs. A title runs at 45°, from 40 px along its line, with a little air after it. */
export const fittedTitles = (longest: number, isShort: boolean): number =>
  within(Math.ceil((longest + 48) / Math.SQRT2), 100, isShort ? 120 : 170);

/** The room along a slanted title's line. */
export const titleRoom = (height: number): number => height * 1.414 - 40;

/** The column whose slanted title is at a point `x` from the first column's left edge and `up` from the titles' foot. */
export function titleAt(x: number, up: number, columns: number): number | null {
  const column = Math.floor((x - up) / COLUMN);
  return column >= 0 && column < columns ? column : null;
}

/** The first and the one after the last, among rows or among columns. */
export interface Range {
  readonly from: number;
  readonly to: number;
}

const SPARE = 4;

/** The rows, or columns, in view, and a few more each side. */
export const inView = (scrolled: number, room: number, size: number, count: number): Range => ({
  from: Math.max(0, Math.floor(scrolled / size) - SPARE),
  to: Math.min(count, Math.ceil((scrolled + room) / size) + SPARE),
});

/** Where to scroll so that one row, or column, is wholly in view, moving no more than it needs. */
export const scrolledTo = (index: number, scrolled: number, room: number, size: number): number =>
  Math.min(index * size, Math.max(scrolled, (index + 1) * size - room));

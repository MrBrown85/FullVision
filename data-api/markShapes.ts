// The shapes a teacher's marks on a page take, as they are read, stored and drawn. They touch no data.
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { MarkId } from './ids.ts';
import { toMarkId } from './ids.ts';
import './layer.ts';
import { MarkupDraw } from '../shared/markup-draw.ts';
import { MarkupSnap } from '../shared/markup-snap.ts';

/** A place on the page, across and down from its top left, each from 0 to 1. */
export interface PagePoint {
  readonly x: number;
  readonly y: number;
}

export type Ink = 'red' | 'green' | 'blue';
export const INKS: Readonly<Record<Ink, string>> = MarkupDraw.COLORS;

/** A line drawn by hand. `width` is a share of the page's. */
export interface InkLine {
  readonly id: MarkId;
  readonly type: 'pen' | 'highlight';
  readonly color: Ink;
  readonly width: number;
  readonly points: readonly PagePoint[];
}

interface PageSign {
  readonly id: MarkId;
  readonly type: 'tick' | 'cross';
  readonly color: Ink;
  readonly at: PagePoint;
}

export interface PageNote {
  readonly id: MarkId;
  readonly type: 'note';
  readonly text: string;
  readonly at: PagePoint;
}

export type PageMark = InkLine | PageSign | PageNote;

export const LONGEST_NOTE = 500;

const within = (value: unknown, least: number, most: number) =>
  Math.min(most, Math.max(least, numberOf(value) ?? least));
const pointOf = (x: unknown, y: unknown): PagePoint => ({ x: within(x, 0, 1), y: within(y, 0, 1) });
const inkOf = (value: unknown): Ink => (value === 'green' || value === 'blue' ? value : 'red');

/** `place`: where it is among the page's, for one kept with no name of its own. */
export function markOf(stored: unknown, place: number): readonly PageMark[] {
  const { id: name, type, color, width, points, x, y, text } = fieldsOf(stored);
  const id = toMarkId(textOf(name) || `mark ${place}`);
  if (type === 'pen' || type === 'highlight') {
    const line = listOf(points).map(each => pointOf(listOf(each)[0], listOf(each)[1]));
    return line.length ? [{ id, type, color: inkOf(color), width: within(width, 0.001, 0.08), points: line }] : [];
  }
  if (type === 'tick' || type === 'cross') return [{ id, type, color: inkOf(color), at: pointOf(x, y) }];
  return type === 'note' ? [{ id, type, text: textOf(text), at: pointOf(x, y) }] : [];
}

export const marksOf = (page: unknown): readonly PageMark[] => listOf(fieldsOf(page)['marks']).flatMap(markOf);

/** As they are stored, for every screen that draws them. */
export function stored(mark: PageMark) {
  if ('points' in mark) return { ...mark, points: mark.points.map(({ x, y }) => [x, y]) };
  const { at, ...rest } = mark;
  return { ...rest, ...at };
}

/** Reads the writing on a page, for a highlight to settle on. */
export const readLines = (picture: HTMLImageElement): void => MarkupSnap.warm(picture);

/** A highlight along a line of writing takes its place, tilt and height. Any other stays as it was drawn. */
export function settled(line: InkLine, picture: HTMLImageElement): InkLine {
  const drawn = { ...line, points: line.points.map(({ x, y }) => [x, y]) };
  MarkupSnap.settle(drawn, picture);
  return { ...line, width: drawn.width, points: drawn.points.map(([x, y]) => pointOf(x, y)) };
}

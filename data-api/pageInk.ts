// Where a page has ink, for a highlight to settle on its line of writing. The web reads a picture's pixels itself
// (pageMarks.ts, settled); an app reads them for the data layer, which has no pictures of its own.
import type { PageId } from './ids.ts';
import './layer.ts';
import type { MkInk } from '../shared/markup-snap.ts';
import { MarkupSnap } from '../shared/markup-snap.ts';
import type { InkLine } from './pageMarks.ts';

const MOST = 12;
const inks = new Map<PageId, MkInk>();

/** `grey`: a letter for each pixel, row by row, from 0 for black to 255 for white. */
export function readInk(pageId: PageId, grey: string, width: number, height: number): void {
  const pixels = new Uint8Array(grey.length * 4);
  for (let i = 0; i < grey.length; i += 1) pixels.fill(grey.charCodeAt(i), i * 4, i * 4 + 3);
  const [oldest] = inks.keys();
  if (oldest && inks.size >= MOST) inks.delete(oldest);
  inks.set(pageId, MarkupSnap.inkOf(pixels, width, height));
}

/** A highlight along a line of writing, in its place and as tall. Any other stays as it was drawn, and so does one on a
    page not read yet. */
export function settledOn(pageId: PageId, line: InkLine): InkLine {
  const ink = line.type === 'highlight' && inks.get(pageId);
  const found =
    ink &&
    MarkupSnap.snap(
      line.points.map(({ x, y }) => [x, y]),
      ink,
    );
  return found ? { ...line, width: found.width, points: found.points.map(([x = 0, y = 0]) => ({ x, y })) } : line;
}

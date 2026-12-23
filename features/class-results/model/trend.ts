// The line of a category's averages, from the earliest to this one.
import type { TrendPoint } from '../../../data-api/results.ts';

export const TREND = { width: 286, height: 44 } as const;

/** Averages closer together than this don't fill the height: a small change would look like a large one. */
const LEAST_SPAN = 10;
const [LOWEST, RISE] = [38, 32];
const tenth = (value: number): number => Math.round(value * 10) / 10;

interface TrendPlace {
  readonly x: number;
  readonly y: number;
}

/** Where each average stands: in the middle of its own column, higher for a better one. */
export function trendPlaces(points: readonly Pick<TrendPoint, 'fill'>[]): readonly TrendPlace[] {
  const fills = points.map(({ fill }) => fill);
  const [low, high] = [Math.min(...fills), Math.max(...fills)];
  const span = Math.max(high - low, LEAST_SPAN);
  const from = (high + low - span) / 2;
  const step = TREND.width / points.length;
  return fills.map((fill, at) => ({
    x: tenth(step * (at + 0.5)),
    y: tenth(LOWEST - ((fill - from) / span) * RISE),
  }));
}

/** Under a point: its day. */
export const dayWords = ({ day, isThis }: Pick<TrendPoint, 'day' | 'isThis'>): string => (isThis ? 'This One' : day);

/** Over the line: "Earlier in Labs". */
export const trendLabel = (category: string): string => (category ? `Earlier in ${category}` : 'Earlier Work');

/** "Earlier in Labs: Lab 1 2.9, this one 3.0". */
export const trendWords = (label: string, points: readonly TrendPoint[]): string =>
  `${label}: ${points.map(({ isThis, title, text }) => `${isThis ? 'this one' : title} ${text}`).join(', ')}`;

/** The line whole, for the Mac. Its places are across from the left, 0 to 1, and down from the top. */
export interface TrendShown {
  readonly label: string;
  readonly words: string;
  readonly points: readonly TrendPoint[];
  readonly places: readonly TrendPlace[];
}

export function trendShown(points: readonly TrendPoint[], category: string): TrendShown | null {
  if (!points.length) return null;
  const label = trendLabel(category);
  const places = trendPlaces(points).map(({ x, y }) => ({ x: x / TREND.width, y }));
  return { label, words: trendWords(label, points), points: points.map(p => ({ ...p, day: dayWords(p) })), places };
}

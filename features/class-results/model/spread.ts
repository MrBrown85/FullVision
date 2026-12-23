// Laying out Score Spread the way the class orders its levels: from no points up, or from full marks down.
import type { ScoreSpread, SpreadDot } from '../../../data-api/scoreSpread.ts';

export type Chart = 'bars' | 'donut' | 'dots';

export interface ChartChoice {
  readonly id: Chart;
  readonly name: string;
  /** "as Bars", beside Score Spread. */
  readonly shown: string;
}

export const CHARTS: readonly ChartChoice[] = [
  { id: 'bars', name: 'Bars', shown: 'as Bars' },
  { id: 'donut', name: 'Donut', shown: 'as a Donut' },
  { id: 'dots', name: 'Dots', shown: 'as Dots' },
];

/** The class puts Extending first. */
const isDown = ({ levels }: Pick<ScoreSpread, 'levels'>): boolean => levels[0]?.level === 4;

/** A place along the chart, from its left, 0, to its right, 1. */
export const placed = (spread: Pick<ScoreSpread, 'levels'>, at: number): number => (isDown(spread) ? 1 - at : at);

/** The same, as a percent. */
export const across = (spread: Pick<ScoreSpread, 'levels'>, at: number): string =>
  `${Math.round(placed(spread, at) * 1000) / 10}%`;

export const medianWords = ({ median }: Pick<ScoreSpread, 'median'>): string => `Median ${median.words}`;

const [TALLEST, UNIT] = [128, 14];

/** The bars, left to right, with each one's levels from the top of it down and their heights. */
export function bars({ levels, bands }: Pick<ScoreSpread, 'levels' | 'bands'>) {
  const most = Math.max(1, ...bands.map(({ students }) => students.length));
  const unit = Math.min(UNIT, Math.floor(TALLEST / most));
  const turned = isDown({ levels });
  const all = bands.map(({ points, students, parts }) => {
    const stack = parts.map(({ level, count }) => ({ level, height: count * unit }));
    return { points, count: students.length, stack: turned ? stack.reverse() : stack };
  });
  return turned ? all.reverse() : all;
}

const [FLOOR, STEP, CEILING] = [4, 15, 136];

/** Each student's dot, over any already at the same score. */
export function stacked(dots: readonly SpreadDot[]): readonly (SpreadDot & { readonly bottom: number })[] {
  const seen = new Map<number, number>();
  return dots.map(dot => {
    const place = Math.round(dot.at * 1000);
    const under = seen.get(place) ?? 0;
    seen.set(place, under + 1);
    return { ...dot, bottom: Math.min(CEILING, FLOOR + under * STEP) };
  });
}

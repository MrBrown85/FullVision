// Dividing a ring among the parts of a class.

/** One part's stretch of the ring, as an SVG circle draws it. */
export interface Arc {
  readonly dashes: string;
  readonly offset: number;
}

const tenth = (value: number): number => Math.round(value * 10) / 10;

/** Each count's share of a ring of this radius, one after another, with a gap after each. Null for none. */
export function arcs(counts: readonly number[], radius: number, gap: number): readonly (Arc | null)[] {
  const total = counts.reduce((sum, count) => sum + count, 0) || 1;
  const round = 2 * Math.PI * radius;
  let start = 0;
  return counts.map(count => {
    const length = (count / total) * round;
    const drawn = Math.max(length - gap, 0);
    const arc = { dashes: `${tenth(drawn)} ${tenth(round - drawn)}`, offset: tenth(-start) };
    start += length;
    return count ? arc : null;
  });
}

/** "28%" of the class. */
export const shareOf = (count: number, total: number): string => `${total ? Math.round((count / total) * 100) : 0}%`;

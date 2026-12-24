// The school year cut into even terms: what Start With offers beside a class's own dates.
import type { Term } from '../../../data-api/classes.ts';

export type Layout = 'quarters' | 'trimesters' | 'semesters';
export const LAYOUTS: readonly Layout[] = ['quarters', 'trimesters', 'semesters'];

/** Month and day. January to June are in the year after the one it starts in. */
const DAYS: Readonly<Record<Layout, readonly (readonly [starts: string, ends: string])[]>> = {
  quarters: [
    ['09-01', '11-15'],
    ['11-16', '01-31'],
    ['02-01', '04-15'],
    ['04-16', '06-30'],
  ],
  trimesters: [
    ['09-01', '11-30'],
    ['12-01', '03-15'],
    ['03-16', '06-30'],
  ],
  semesters: [
    ['09-01', '01-31'],
    ['02-01', '06-30'],
  ],
};

/** The year a school year starts in. From August on it is the coming one. */
export function schoolYearOf(day: string): number {
  const [year, month] = [Number(day.slice(0, 4)), Number(day.slice(5, 7))];
  return month >= 8 ? year : year - 1;
}

export function layoutTerms(layout: Layout, today: string): readonly Term[] {
  const year = schoolYearOf(today);
  const on = (day: string) => `${day < '08' ? year + 1 : year}-${day}`;
  return DAYS[layout].map(([starts, ends], at) => ({
    number: at + 1,
    name: `Term ${at + 1}`,
    starts: on(starts),
    ends: on(ends),
  }));
}

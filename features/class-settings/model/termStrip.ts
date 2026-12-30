// The strip under the terms: each drawn across the school year, so an overlap or a gap is seen while typing.
import type { TermDates } from '../../../data-api/termDates.ts';
import { schoolYearOf } from './termLayouts.ts';
import { daysShown, isDay } from './termProblem.ts';

/** Places are percents of its width. */
interface StripTerm {
  readonly name: string;
  /** "Term 1: Sep 8 – Nov 20" */
  readonly title: string;
  readonly left: number;
  readonly width: number;
}
interface StripPart {
  readonly left: number;
  readonly width: number;
}
interface StripMonth {
  readonly name: string;
  readonly left: number;
}
export interface TermStrip {
  readonly terms: readonly StripTerm[];
  /** Days in two terms, drawn in red. */
  readonly overlaps: readonly StripPart[];
  readonly months: readonly StripMonth[];
}

const MONTHS = ['Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
/** Two terms that share a single day still show it. */
const THINNEST = 0.6;
const dayNumber = (day: string): number => Math.round(Date.parse(`${day}T12:00:00Z`) / 86_400_000);

/** September to June, or longer when a term runs past it. Null with no whole term to draw. */
export function termStrip(terms: readonly TermDates[]): TermStrip | null {
  const whole = terms
    .filter(({ starts, ends }) => isDay(starts) && isDay(ends) && starts <= ends)
    .map(term => ({ ...term, from: dayNumber(term.starts), to: dayNumber(term.ends) }));
  const starts = whole.map(term => term.starts).sort();
  const [first, last] = [starts[0], starts.at(-1)];
  if (first === undefined || last === undefined) return null;
  // By the last to start: a first term from before the summer, as Demo Mode's can be, is still this year's.
  const year = schoolYearOf(last);
  const from = Math.min(dayNumber(`${year}-09-01`), dayNumber(first));
  const to = Math.max(dayNumber(`${year + 1}-06-30`), ...whole.map(term => term.to));
  const leftOf = (day: number) => ((day - from) / (to - from + 1)) * 100;
  const partOf = (starts: number, ends: number) => ({ left: leftOf(starts), width: leftOf(ends + 1) - leftOf(starts) });
  const months = MONTHS.map((name, at) => {
    const month = String(((at + 8) % 12) + 1).padStart(2, '0');
    return { name, day: dayNumber(`${at < 4 ? year : year + 1}-${month}-01`) };
  });
  const inOrder = [...whole].sort((one, other) => one.from - other.from);
  const overlaps = inOrder.flatMap((later, at) =>
    inOrder
      .slice(0, at)
      .filter(earlier => later.from <= earlier.to)
      .map(earlier => partOf(later.from, Math.min(earlier.to, later.to))),
  );
  return {
    terms: whole.map(term => ({
      name: term.name,
      title: `${term.name}: ${daysShown(term)}`,
      ...partOf(term.from, term.to),
    })),
    overlaps: overlaps.map(({ left, width }) => ({ left, width: Math.max(THINNEST, width) })),
    months: months.filter(({ day }) => day >= from && day <= to).map(({ name, day }) => ({ name, left: leftOf(day) })),
  };
}

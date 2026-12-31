// Points and Proficiency's scale as the screens have it: read from what a class keeps, put back the same way, and what a
// percent is on it.
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf } from './check.ts';
import { BC_PERCENTS, finalLetter, levelAtPercent, scaleFrom, STEPS, USUAL } from '../layer/grades/scale.ts';

/** Where Developing, Proficient and Extending start on a points score, and what each step a teacher set counts as in the
    course %: '1' to '4', '3+', '2-'. A + or − left out sits between its neighbours. */
export interface Scale {
  readonly starts: readonly number[];
  readonly percents: Readonly<Record<string, number>>;
}

/** Every step, whatever is stored. */
function stepsOf(percents: Fields): readonly number[] {
  const numbers = Object.entries(percents).map(([key, percent]) => [key, numberOf(percent)] as const);
  return scaleFrom({ percents: Object.fromEntries(numbers) }).percents;
}

/** A class's own scale, or the usual one. */
export function toScale(stored: unknown): Scale {
  const { boundaries, percents } = fieldsOf(stored);
  const rows = listOf(boundaries ?? USUAL.boundaries).map(fieldsOf);
  const steps = stepsOf(fieldsOf(percents ?? USUAL.percents));
  const own = STEPS.flatMap((key, at) =>
    key.length === 1 || numberOf(fieldsOf(percents)[key]) !== null ? [[key, steps[at] ?? 0] as const] : [],
  );
  return {
    starts: [2, 3, 4].map(level => numberOf(rows.find(row => row['proficiency'] === level)?.['min']) ?? 0),
    percents: Object.fromEntries(own),
  };
}

/** What every step counts as, the lowest first: 1, 1+, 2−, 2, 2+, 3−, 3, 3+, 4−, 4. */
export const stepPercents = ({ percents }: Scale): readonly number[] => stepsOf(percents);
/** The proficiency a percent shows as, 1 to 4. */
export const levelAt = (percent: number, scale: Scale): number =>
  levelAtPercent(percent, scaleFrom({ boundaries: stored(scale).boundaries }));
/** "B" */
export const letterAt = (percent: number): string => finalLetter(percent);
export const bcBands = (): Readonly<Record<string, number>> => ({ ...BC_PERCENTS });
export const defaultScale = (): Scale => toScale(USUAL);

/** As the data layer keeps it. */
export function stored({ starts, percents }: Scale, labels: unknown = null) {
  const [two = 0, three = 0, four = 0] = starts;
  const boundaries = [
    { min: four, proficiency: 4 },
    { min: three, proficiency: 3 },
    { min: two, proficiency: 2 },
    { min: 0, proficiency: 1 },
  ];
  return { boundaries, percents: { ...percents }, labels };
}

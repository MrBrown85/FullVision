// The 0 to 4 scale: what a + or − is worth, the level a score out of some points reaches, the percent a level counts as,
// and the letter a percent gets.
import type { Json } from '../change.ts';
import { isFields } from '../reads.ts';
import { clamp, oneDecimal, onPaper, wholeNumber } from './numbers.ts';

/** 0: none. */
export type Level = 0 | 1 | 2 | 3 | 4;

export interface Scale {
  /** The percent each level starts at, the highest first. */
  readonly starts: readonly { readonly min: number; readonly level: Level }[];
  /** What each of STEPS counts as in the course %. */
  readonly percents: readonly number[];
}

/** What a + or − is worth. */
export const THIRD = 1 / 3;

/** The steps a level can be given at, the lowest first. There is no 1− and no 4+. */
export const STEPS = ['1', '1+', '2-', '2', '2+', '3-', '3', '3+', '4-', '4'] as const;
const placeOf = (at: number): number => 1 + at / 3;

/** The usual scale, in the shape a class keeps its own. */
export const USUAL = {
  boundaries: [
    { min: 86, proficiency: 4 },
    { min: 73, proficiency: 3 },
    { min: 50, proficiency: 2 },
    { min: 0, proficiency: 1 },
  ],
  percents: { 1: 25, 2: 50, 3: 75, 4: 100 },
} as const;
const PERCENTS: Readonly<Record<string, number>> = USUAL.percents;
/** What each step counts as on the BC letter bands: Extending an A, Proficient a B that reaches an A with its +, Developing
    a passing C, and only plain Emerging under 50. */
// prettier-ignore
export const BC_PERCENTS: Readonly<Record<string, number>> = {
  4: 100, '4-': 92, '3+': 86, 3: 80, '3-': 73, '2+': 67, 2: 63, '2-': 55, '1+': 50, 1: 45,
};

const toLevel = (value: number): Level => {
  const whole = clamp(Math.round(value), 0, 4);
  return whole === 4 ? 4 : whole === 3 ? 3 : whole === 2 ? 2 : whole === 1 ? 1 : 0;
};

/** A + or − a level can carry: none on 0, 1− or 4+. */
export const signOn = (level: number, sign: number): number =>
  level < 1 || level > 4 || (level === 1 && sign < 0) || (level === 4 && sign > 0) ? 0 : Math.sign(sign);

/** 3+ is 3.33. */
export const valueOf = (level: number, sign: number): number => level + signOn(level, sign) * THIRD;

/** An old scale may hold its numbers as text. */
function numberIn(put: Json | undefined): number | null {
  const value = typeof put === 'string' && put.trim() ? Number(put) : put;
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** A step with no percent of its own is a third of the way between its whole levels. */
function percentsFrom(own: Json | undefined): readonly number[] {
  const given = (key: string): number | null => {
    const percent = isFields(own) ? numberIn(own[key]) : null;
    return percent === null ? null : clamp(percent, 0, 100);
  };
  const whole = (level: number): number => given(String(level)) ?? PERCENTS[level] ?? 0;
  return STEPS.map(step => {
    const level = Number(step.charAt(0));
    if (step.endsWith('+')) return given(step) ?? whole(level) + (whole(level + 1) - whole(level)) / 3;
    if (step.endsWith('-')) return given(step) ?? whole(level) - (whole(level) - whole(level - 1)) / 3;
    return whole(level);
  });
}

/** The class's own scale as it is kept, or the usual one. */
export function scaleFrom(put: Json | undefined): Scale {
  const { boundaries, percents } = isFields(put) ? put : {};
  const rows = Array.isArray(boundaries) ? boundaries : USUAL.boundaries;
  const own = rows.filter(isFields).map((row: Readonly<Record<string, Json>>) => ({
    min: numberIn(row['min']) ?? 0,
    level: toLevel(numberIn(row['proficiency']) ?? 0),
  }));
  return { starts: [...own].sort((one, other) => other.min - one.min), percents: percentsFrom(percents) };
}

/** So many points of so many, as a percent. More than all of them is over 100. */
export const pointsPercent = (earned: number, possible: number): number => (earned / possible) * 100;

/** How full a bar of a grade is, in percent: its percent, or its level out of 4 where that is all there is. */
export const fillOf = (level: number | null, percent: number | null = null): number =>
  clamp(percent ?? pointsPercent(level ?? 0, 4), 0, 100);

/** The level so many points of so many reach. 0 where there are none to earn. */
export function levelOfPoints(earned: number, possible: number, { starts }: Scale): Level {
  if (!(possible > 0)) return 0;
  const percent = onPaper(pointsPercent(earned, possible));
  return starts.find(({ min }) => percent >= min)?.level ?? 1;
}

/** The level a points score at this percent shows as. */
export const levelAtPercent = (percent: number, scale: Scale): Level => levelOfPoints(percent, 100, scale);

/** Whether every step counts as its level out of 4. */
const isEven = ({ percents }: Scale): boolean =>
  percents.every((percent, at) => Math.abs(percent - placeOf(at) * 25) < 1e-9);

/** Between two steps, that far along the line between their percents. Below 1 it runs down to 0. */
export function percentOf(value: number, scale: Scale): number {
  const level = clamp(value, 0, 4);
  if (isEven(scale)) return (level / 4) * 100;
  const [least = 0] = scale.percents;
  if (level <= 1) return least * level;
  const next = STEPS.findIndex((_, at) => at > 0 && level <= placeOf(at) + 1e-9);
  const [from = 0, to = 0] = scale.percents.slice(next - 1, next + 1);
  return from + ((to - from) * (level - placeOf(next - 1))) / THIRD;
}

/** A level as points of 4 in the course %. */
export const pointsOfLevel = (value: number, scale: Scale): number =>
  isEven(scale) ? clamp(value, 0, 4) : (percentOf(value, scale) / 100) * 4;

/** The whole level a value reads as: the figure as it is printed, rounded. 2.47 prints 2.5 and is 3; 2.44 is 2. */
export const levelRead = (value: number): Level => toLevel(wholeNumber(oneDecimal(value)));

/** The whole level whose colour a figure has on the phone. None for one past the four levels. */
export const colourLevel = (value: number): Level => (oneDecimal(value) >= 4.5 ? 0 : levelRead(value));

/** Whether a level reads Proficient or better. */
export const isProficient = (value: number): boolean => levelRead(value) >= 3;

/** The step nearest the figure as it is printed; of two as near, the higher. */
export function stepNearest(value: number): { readonly level: Level; readonly sign: number } {
  const thirds = Math.round(onPaper(oneDecimal(value) / THIRD));
  const level = toLevel(clamp(thirds * THIRD, 1, 4));
  return { level, sign: signOn(level, Math.round((thirds * THIRD - level) / THIRD)) };
}

/** The BC letters, and the level each one's colour is. */
export const LETTERS = [
  { letter: 'A', min: 86, level: 4 },
  { letter: 'B', min: 73, level: 3 },
  { letter: 'C+', min: 67, level: 2 },
  { letter: 'C', min: 60, level: 2 },
  { letter: 'C-', min: 50, level: 1 },
  { letter: 'F', min: 0, level: 1 },
] as const;

/** Under 50 is IE, Insufficient Evidence, until the course is over, and F only then. */
export function letterOf(percent: number, isOver: boolean): string {
  const letter = LETTERS.find(({ min }) => onPaper(percent) >= min)?.letter ?? 'F';
  return letter === 'F' && !isOver ? 'IE' : letter;
}

export const levelOfPercent = (percent: number): Level =>
  LETTERS.find(({ min }) => onPaper(percent) >= min)?.level ?? 1;

/** Whether a percent is a B or better, which is Proficient. */
export const isProficientPercent = (percent: number): boolean => levelOfPercent(percent) >= 3;
/** The letter a percent gets once the course is over. */
export const finalLetter = (percent: number): string => letterOf(percent, true);
/** Under it a percent is IE, or F once the course is over. */
export const isUnderPass = (percent: number): boolean => finalLetter(percent) === 'F';

/** The next letter up, and where it starts. Null from an A. */
export function nextLetter(percent: number): { readonly letter: string; readonly min: number } | null {
  const next = LETTERS.filter(({ min }) => min > onPaper(percent)).at(-1);
  return next ? { letter: next.letter, min: next.min } : null;
}

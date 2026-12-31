// A level, a percent and points as the class reads them: levels in a Proficiency class, percents in a Letter class, both in
// a Both class. Nothing else writes a grade out.
import type { GradedClass, Piece } from './graded-class.ts';
import { clamp, direction, oneDecimal, onPaper, wholeNumber } from './numbers.ts';
import { fillOf, levelRead, percentOf, pointsPercent, stepNearest } from './scale.ts';
import type { Level } from './scale.ts';

type Reads = Pick<GradedClass, 'style' | 'scale'>;

export const NONE = '—';
const NAMES = ['No Evidence', 'Emerging', 'Developing', 'Proficient', 'Extending'] as const;
const CODES = ['IE', 'EMG', 'DEV', 'PRF', 'EXT'] as const;
export const nameOf = (level: Level): string => NAMES[level];
export const codeOf = (level: Level): string => CODES[level];

/** "+", "−" or nothing. shared/constants.ts reads it. @public */
export const signText = (sign: number): string => (sign > 0 ? '+' : sign < 0 ? '−' : '');
/** "+0.2", "−5%", "0%". */
const signed = (change: number, amount: string): string => signText(change) + amount;

/** The figure as it is printed, in tenths, for one figure against another: 2.47 prints 2.5 and is 25. */
export const tenthsOf = (value: number): number => wholeNumber(value * 10);
/** "2.0" */
export function figure(value: number): string {
  const tenths = tenthsOf(value);
  return `${Math.trunc(tenths / 10)}.${tenths % 10}`;
}
export const percentText = (percent: number): string => `${wholeNumber(percent)}%`;
/** "8", "7.25" */
export const pointsText = (points: number): string => String(Math.round(points * 100) / 100);

/** "3+" */
export function stepText(value: number): string {
  const { level, sign } = stepNearest(value);
  return value > 0 ? `${level}${signText(sign)}` : '';
}
/** "Proficient +" */
export function stepName(value: number): string {
  const { level, sign } = stepNearest(value);
  return value > 0 ? `${nameOf(level)}${sign ? ` ${signText(sign)}` : ''}` : '';
}

/** "3.0", "3.0 · 75%" or "75%". `percent`: when it isn't the one the level counts as. */
export function levelText({ style, scale }: Reads, value: number, percent = percentOf(value, scale)): string {
  if (!(value > 0)) return NONE;
  if (style === 'letter') return percentText(percent);
  return style === 'both' ? `${figure(value)} · ${percentText(percent)}` : figure(value);
}

/** The whole level a level's word is: never past Emerging or Extending. */
export const wordLevel = (value: number): Level => levelRead(value) || 1;
/** "Proficient", in any class. '' for no level. */
export const wordOf = (value: number): string => (value > 0 ? nameOf(wordLevel(value)) : '');
/** "PRF", in any class. IE, Insufficient Evidence, for no level. */
export const codeRead = (value: number): string => codeOf(value > 0 ? wordLevel(value) : 0);
/** '' in a Letter class, which doesn't use the words. */
export const classWord = ({ style }: Reads, value: number): string =>
  style === 'letter' || !(value > 0) ? '' : nameOf(levelRead(value));

/** How full a bar of a level is, in percent, to agree with the figure beside it. */
export const barOf = ({ style, scale }: Reads, value: number): number =>
  style === 'proficiency' ? fillOf(value) : percentOf(value, scale);

/** "+0.2", or "+5%" in a Letter class: between the two as they are printed. */
export function changeText({ style, scale }: Reads, before: number, after: number): string {
  if (!(before > 0 && after > 0)) return NONE;
  if (style === 'letter') {
    const change = wholeNumber(percentOf(after, scale)) - wholeNumber(percentOf(before, scale));
    return signed(change, `${Math.abs(change)}%`);
  }
  const change = oneDecimal(oneDecimal(after) - oneDecimal(before));
  return signed(change, figure(Math.abs(change)));
}

/** Between two course %s, to one decimal: "+4.3%". */
export function percentChangeText(before: number | null, after: number | null): string {
  if (before === null || after === null) return NONE;
  const change = oneDecimal(after - before);
  return signed(change, `${Math.abs(change)}%`);
}

/** What students and families read. They are never given a level's figure: only its word, and a % where the class has one. */
export const forStudents = {
  /** An average: "Proficient", "Proficient · 80%", or "80%". */
  level({ style, scale }: Reads, value: number): string {
    const percent = percentText(percentOf(value, scale));
    if (!(value > 0)) return NONE;
    return style === 'letter'
      ? percent
      : [classWord({ style, scale }, value), ...(style === 'both' ? [percent] : [])].join(' · ');
  },
  /** One piece's level, with its + or −: "Proficient +". */
  mark({ style, scale }: Reads, value: number, percent = percentOf(value, scale)): string {
    if (!(value > 0)) return NONE;
    if (style === 'letter') return percentText(percent);
    return [stepName(value), ...(style === 'both' ? [percentText(percent)] : [])].join(' · ');
  },
  change(of: Reads, before: number, after: number): string {
    if (!(before > 0 && after > 0)) return NONE;
    if (of.style === 'letter') return changeText(of, before, after);
    return { '-1': '↓ Down', '0': 'Same', '1': '↑ Up' }[direction(wordLevel(after) - wordLevel(before))];
  },
};

/** "8 / 9 · 89%" */
export const pointsRead = (points: number, outOf: number): string =>
  `${pointsText(points)} / ${pointsText(outOf)} · ${percentText(pointsPercent(points, outOf))}`;

/** A score times its Factor, beside the score: 5 of 6 at 4× is 20 of 24. Null: it counts once. */
export const factored = ({ factor }: Piece, points: number, outOf: number) =>
  factor !== 1 ? { points: points * factor, outOf: outOf * factor } : null;

/** A share of a whole: "70%", "< 1%". `isRough`: "≈ 70%" where it only rounds to it. */
export function shareText(share: number, isRough: boolean): string {
  const percent = share * 100;
  if (!(percent > 0)) return '0%';
  if (percent < 0.5) return '< 1%';
  const whole = Math.round(percent);
  return `${isRough && Math.abs(percent - whole) > 1e-9 ? '≈ ' : ''}${whole}%`;
}

/** How the class works out a level: "Average of the last 3 scores". */
export function methodText({
  method,
  recentLimit,
  decay,
}: Pick<GradedClass, 'method' | 'recentLimit' | 'decay'>): string {
  const of = recentLimit ? ` of the last ${recentLimit} scores` : '';
  switch (method) {
    case 'highest':
      return `Highest score${of}`;
    case 'average':
      return recentLimit ? `Average${of}` : 'Average of all scores';
    case 'median':
      return `Median score${of}`;
    case 'mode':
      return `Most common score${of}`;
    case 'decayingAvg':
      return `Decaying average${of}: newer work counts more (${Math.round(onPaper(clamp(decay, 0.01, 1) * 100))}%)`;
    case 'mostRecent':
      return 'Most recent score';
  }
}

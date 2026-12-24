// Points and Proficiency as numbers: where each proficiency starts on a points score, and what each step counts as in the
// course %. A draft of it is changed here; nothing is saved, and no grade is worked out.
import type { Scale } from '../../../data-api/percentSetup.ts';
import { bcBands, defaultScale, letterAt, levelAt, stepPercents } from '../../../data-api/percentSetup.ts';

export const STEPS = ['1', '1+', '2-', '2', '2+', '3-', '3', '3+', '4-', '4'] as const;
type Step = (typeof STEPS)[number];
/** A marker (a step), or the start of a proficiency from Developing (2) up. */
export type Handle = { readonly step: Step } | { readonly level: number };
const LEVEL_NAMES = ['Emerging', 'Developing', 'Proficient', 'Extending'] as const;
export const levelName = (level: number): string => LEVEL_NAMES[level - 1] ?? '';

/** Markers closer than this, in percent, go on two rows. */
const CLOSE = 7.6;
/** Two percents nearer than this are the same. */
const SAME = 0.049;
const isWhole = (step: string): boolean => step.length === 1;
const isSame = (one: number, other: number): boolean => Math.abs(one - other) <= SAME;

/** 2- reads 2−. */
export const stepName = (step: string): string => step.replace('-', '−');
/** 86, or 91.7 */
export const percentText = (percent: number): string => String(Math.round(percent * 10) / 10);
export const startOf = ({ starts }: Scale, level: number): number => starts[level - 2] ?? 0;
export const handleKey = (handle: Handle): string => ('step' in handle ? handle.step : `from-${handle.level}`);
export const valueOf = (scale: Scale, handle: Handle): number =>
  'step' in handle ? (stepPercents(scale)[STEPS.indexOf(handle.step)] ?? 0) : startOf(scale, handle.level);

const isRising = (values: readonly number[]): boolean =>
  values.every((value, at) => at === 0 || value > (values[at - 1] ?? 0));

/** What a scale breaks, in words. '' when it can be saved. */
function scaleProblem(scale: Scale): string {
  if (!isRising([0, ...scale.starts])) return 'Each proficiency must start higher than the one below it.';
  return isRising(stepPercents(scale)) ? '' : 'Each step must count for more than the one below it.';
}

export interface Edited {
  readonly scale: Scale;
  /** Why what was typed isn't taken. */
  readonly problem: string;
}

/** A marker or a start typed, nudged or dragged. Emptying a + or −, or typing the value it would have, puts it back in
    between. Blank for the others leaves them. */
export function editScale(scale: Scale, handle: Handle, typed: string): Edited {
  const value = Number.parseFloat(typed);
  const isNumber = Number.isFinite(value);
  let next = scale;
  if ('level' in handle) {
    if (!isNumber) return { scale, problem: '' };
    const start = Math.max(0, Math.min(99, Math.trunc(value)));
    next = { ...scale, starts: scale.starts.map((was, at) => (at === handle.level - 2 ? start : was)) };
  } else {
    const { step } = handle;
    const { [step]: own, ...others } = scale.percents;
    const percent = Math.round(Math.max(0, Math.min(100, value)) * 10) / 10;
    if (!isNumber && (isWhole(step) || typed.trim())) return { scale, problem: '' };
    const isBetween = !isNumber || (own === undefined && percentText(percent) === percentText(valueOf(scale, handle)));
    next = { ...scale, percents: !isWhole(step) && isBetween ? others : { ...others, [step]: percent } };
  }
  const problem = scaleProblem(next);
  return problem ? { scale, problem } : { scale: next, problem: '' };
}

/** How far a drag can take it: between its neighbours. */
export function rangeOf(scale: Scale, handle: Handle): readonly [low: number, high: number] {
  if ('level' in handle) {
    const { level } = handle;
    return [(level === 2 ? 0 : startOf(scale, level - 1)) + 1, level === 4 ? 99 : startOf(scale, level + 1) - 1];
  }
  const [steps, at] = [stepPercents(scale), STEPS.indexOf(handle.step)];
  const low = at > 0 ? (steps[at - 1] ?? 0) + 0.1 : 0;
  const high = at < steps.length - 1 ? (steps[at + 1] ?? 100) - 0.1 : 100;
  return [Math.ceil(low * 10) / 10, Math.floor(high * 10) / 10];
}

export type Preset = 'bc' | 'match' | 'reset';

/** Where each band starts: Extending halfway to 100, and Emerging at 50, or half of Developing's start when that is 50 or
    less. */
function matched({ starts: [two = 0, three = 0, four = 0] }: Scale): Readonly<Record<string, number>> {
  return { 4: Math.round(four + (100 - four) / 2), 3: three, 2: two, 1: two > 50 ? 50 : Math.round(two / 2) };
}

export function presetScale(preset: Preset, scale: Scale): Scale {
  if (preset === 'reset') return defaultScale();
  return { ...scale, percents: preset === 'bc' ? bcBands() : matched(scale) };
}

const withLetter = (percent: number): string => `${percentText(percent)}% (${letterAt(percent)})`;

/** "Extending counts as 100% (A), Proficient 80% (B) and Emerging 45% (F)" */
function countsAs(pairs: readonly (readonly [name: string, percent: number | undefined])[]): string {
  const said = pairs.map(([name, percent = 0], at) => `${name} ${at ? '' : 'counts as '}${withLetter(percent)}`);
  return `${said.slice(0, -1).join(', ')} and ${said.at(-1)}`;
}

export interface PresetLine {
  readonly id: Preset;
  readonly name: string;
  readonly about: string;
}

/** The three, each with what it would save for this class. */
export function presetLines(scale: Scale): readonly PresetLine[] {
  const [bc, match, first] = [bcBands(), matched(scale), defaultScale()];
  const bands = countsAs([
    ['Extending', bc['4']],
    ['Proficient', bc['3']],
    ['Proficient +', bc['3+']],
    ['Developing', bc['2']],
    ['Emerging', bc['1']],
  ]);
  const columns = countsAs([
    ['Proficient', match['3']],
    ['Developing', match['2']],
  ]);
  const [two, three, four] = first.starts;
  return [
    {
      id: 'bc',
      name: 'BC Letter Bands',
      about: `Moves the markers onto the BC letter scale. ${bands}, with the + and − in between. The bands don’t move.`,
    },
    {
      id: 'match',
      name: 'Match Columns',
      about: `Moves the markers to where each band starts, so a proficiency score and a points score agree. For this class, ${columns}. Extending counts as halfway from its start to 100% (${match['4']}%), and Emerging as ${match['1']}%. The bands don’t move.`,
    },
    {
      id: 'reset',
      name: 'Reset to Defaults',
      about: `Each score counts as its level out of 4 (Proficient ${first.percents['3']}%), and the bands go back to ${two}%, ${three}% and ${four}%.`,
    },
  ];
}

export interface Marker {
  readonly step: Step;
  readonly level: number;
  readonly percent: number;
  /** The second row, when the first has no room. */
  readonly isLow: boolean;
  /** "3+ counts as 83.3%", and what a whole level shows as when that is another. */
  readonly says: string;
}

export function markersOf(scale: Scale): readonly Marker[] {
  const last = [-Infinity, -Infinity];
  return stepPercents(scale).map((percent, at) => {
    const step = STEPS[at] ?? '1';
    const [top = 0, low = 0] = last;
    const isLow = percent - top < CLOSE && (percent - low >= CLOSE || top > low);
    last[isLow ? 1 : 0] = percent;
    const shows = levelAt(percent, scale);
    const other = isWhole(step) && shows !== Number(step) ? `, which shows as ${levelName(shows)}` : '';
    const says = `${stepName(step)} counts as ${percentText(percent)}%${other}`;
    return { step, level: Number(step[0]), percent, isLow, says };
  });
}

/** What moved since the scale was saved, to say and to put back. */
export interface Moved {
  readonly handle: Handle;
  readonly name: string;
  readonly from: number;
  readonly to: number;
  /** "3: 75% → 80%." */
  readonly line: string;
  /** "Put 3 back at 75%" */
  readonly back: string;
}

export function movedOf(saved: Scale, now: Scale): readonly Moved[] {
  const [was, is] = [stepPercents(saved), stepPercents(now)];
  const steps = STEPS.flatMap((step, at): readonly Moved[] => {
    const [from, to] = [was[at] ?? 0, is[at] ?? 0];
    if (isSame(from, to)) return [];
    const [name, before] = [stepName(step), percentText(from)];
    const line = `${name}: ${before}% → ${percentText(to)}%.`;
    return [{ handle: { step }, name, from, to, line, back: `Put ${name} back at ${before}%` }];
  });
  const starts = [2, 3, 4].flatMap((level): readonly Moved[] => {
    const [from, to, name] = [startOf(saved, level), startOf(now, level), levelName(level)];
    if (from === to) return [];
    const line = `${name} starts at ${from}% → ${to}%.`;
    return [{ handle: { level }, name, from, to, line, back: `Put ${name} back at ${from}%` }];
  });
  return [...steps, ...starts];
}

/** Puts one marker, or one start, back where it was saved. */
export function putBack(saved: Scale, now: Scale, handle: Handle): Edited {
  if ('level' in handle) return editScale(now, handle, String(startOf(saved, handle.level)));
  const { [handle.step]: _, ...others } = now.percents;
  const own = saved.percents[handle.step];
  const next = { ...now, percents: own === undefined ? others : { ...others, [handle.step]: own } };
  const problem = scaleProblem(next);
  return problem ? { scale: now, problem } : { scale: next, problem: '' };
}

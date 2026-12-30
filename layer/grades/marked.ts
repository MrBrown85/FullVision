// One student's mark on one piece of work, as the grades read it.
import type { Held, Json, MarkState } from '../change.ts';
import { amount, isOn, number, orNull } from '../reads.ts';
import { fieldIn } from '../view.ts';
import type { Piece } from './graded-class.ts';
import { hasPoints } from './graded-class.ts';
import { signOn, valueOf } from './scale.ts';

/** A level as it was given: 3 and + is worth 3.33. */
export interface Given {
  readonly level: number;
  readonly sign: number;
  readonly value: number;
}

/** `kept`: the sign as it was clicked. A level of the teacher's own above Extending is a 4 with a +, and one below Emerging
    a 1 with a −. Both count as plain ones, so no sum reads it: only what names the level does. */
interface Clicked extends Given {
  readonly kept: number;
}

export interface Marked {
  readonly status: 'missing' | 'excused' | 'late' | null;
  /** Points and Complete/Incomplete: 0 is a score, and null is none. */
  readonly score: number | null;
  /** This student's own total, when it isn't the piece's. */
  readonly ownOutOf: number | null;
  /** By what each is kept under: a rubric's row, a competency, or '' for the whole of it. */
  readonly levels: ReadonlyMap<string, Clicked>;
  /** A reading benchmark's: words right, errors, maze right and maze wrong, by when in the year. */
  readonly readings: Readonly<Partial<Record<Period, Readings>>>;
  /** The day it counts from. */
  readonly day: string;
}

export type Period = 'start' | 'middle' | 'end';
type Readings = readonly (number | null)[];

export function given(level: number, sign: number): Given {
  return { level, sign: signOn(level, sign), value: valueOf(level, sign) };
}

function levelsIn(parts: readonly Held[]): Marked['levels'] {
  const levels = parts.flatMap(({ part, criterion, competency, put }) => {
    const level = part === 'level' ? number(fieldIn(put, 'level')) : 0;
    const kept = number(fieldIn(put, 'sign'));
    return level > 0 ? [[criterion ?? competency ?? '', { ...given(level, kept), kept }] as const] : [];
  });
  return new Map(levels);
}

const readingsIn = (parts: readonly Held[]): Marked['readings'] =>
  Object.fromEntries(
    parts.flatMap(({ part, period, put }) =>
      part === 'reading' && period && Array.isArray(put) ? [[period, put.map((each: Json) => amount(each))]] : [],
    ),
  );

/** What was given stays as it was when the work is scored another way. Points above 0 are Complete and a 0 is Incomplete.
    A Complete or Incomplete is no points: the work has no grade until some are given. */
export function scoreIn(
  { scoring }: Pick<Piece, 'scoring'>,
  parts: readonly Held[],
): Pick<Marked, 'score' | 'ownOutOf'> {
  const put = parts.find(({ part }) => part === 'score')?.put;
  const points = amount(fieldIn(put, 'points'));
  if (scoring === 'complete')
    return { score: put ? Number(isOn(fieldIn(put, 'complete')) || (points ?? 0) > 0) : null, ownOutOf: null };
  return { score: points, ownOutOf: number(fieldIn(put, 'outOf')) || null };
}

/** returned: only what the student has been given, so a Draft is never in it. Missing and Excused are never Drafts. */
export function readMark(piece: Piece, mark: MarkState, which: 'all' | 'returned', today: string): Marked {
  const parts = which === 'all' ? Object.values(mark.parts) : (mark.returned.given ?? []);
  return {
    status: orNull('missing', 'excused', 'late')(mark.parts['status/']?.put),
    ...(hasPoints(piece) ? scoreIn(piece, parts) : { score: null, ownOutOf: null }),
    levels: piece.scoring === 'levels' ? levelsIn(parts) : new Map(),
    // A record, never returned.
    readings: readingsIn(Object.values(mark.parts)),
    day: piece.date || mark.firstDay || today,
  };
}

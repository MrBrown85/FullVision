// What may be given, and why not. Clearing is always allowed.
import type { MarkState } from './change.ts';
import type { Cell, Work } from './work.ts';

interface OnRow {
  readonly criterion?: string;
  readonly competency?: string;
}

/** Whose words these are in a group: typed in the group's box, or on the line for this one student. Not said, a comment is the
    group's, or their own while they are Missing or Excused. */
export type Whose = 'group' | 'student';

/** One part of one student's mark, as a screen gives it. Null, false or no words: cleared. */
export type Give = Cell &
  (
    | { readonly part: 'score'; readonly put: Points | { readonly complete: boolean } | null }
    | ({ readonly part: 'level'; readonly put: { readonly level: number; readonly sign: number } | null } & OnRow)
    | ({ readonly part: 'line' | 'beyond'; readonly put: string | null; readonly whose?: Whose } & OnRow)
    | ({ readonly part: 'own'; readonly put: string | null } & OnRow)
    | { readonly part: 'status'; readonly put: 'missing' | 'excused' | 'late' | null }
    | { readonly part: 'note'; readonly put: string | null }
    | { readonly part: 'comment'; readonly put: string | null; readonly whose?: Whose }
    | { readonly part: 'tick'; readonly checkbox: string; readonly put: boolean }
    | {
        readonly part: 'reading';
        readonly period: 'start' | 'middle' | 'end';
        readonly put: readonly (number | null)[] | null;
      }
  );

type Points = {
  readonly points: number;
  /** The student's own total, when it isn't the work's. */
  readonly outOf: number | null;
};

/** Locked: the work is Missing or Excused, which takes no score. */
type Why = 'locked' | 'not here' | 'not possible';

export interface Refusal extends Cell {
  readonly why: Why;
}

/** Extra credit stops at twice the total. */
export const MOST_CREDIT = 2;
const MOST_IN_NOTE = 300;
const LOCKED_PARTS = new Set(['score', 'level', 'line', 'beyond', 'own', 'tick']);

export const isMissing = ({ parts }: MarkState): boolean => parts['status/']?.put === 'missing';

/** Missing or Excused: the work takes no score, and a member of a group no group grade. */
export const isWithheld = ({ parts }: MarkState): boolean =>
  ['missing', 'excused'].some(status => parts['status/']?.put === status);

function isPointsPossible({ points, outOf }: Points, total: number | null): boolean {
  const most = (outOf ?? total ?? Infinity) * MOST_CREDIT;
  return Number.isFinite(points) && points >= 0 && points <= most && (outOf === null || outOf > 0);
}

const isLevelPossible = (level: number, sign: number, hasOwnLevels: boolean): boolean =>
  [1, 2, 3, 4].includes(level) &&
  [-1, 0, 1].includes(sign) &&
  (hasOwnLevels || !((level === 4 && sign === 1) || (level === 1 && sign === -1)));

function isRowHere(give: OnRow, { rows, scoring }: Work, isWholeAllowed: boolean): boolean {
  const row = give.criterion ?? give.competency;
  return scoring === 'levels' && (row ? rows.includes(row) : isWholeAllowed && rows.length === 0);
}
const isBeside = ({ competency }: OnRow, { besides }: Work): boolean =>
  competency !== undefined && besides.includes(competency);

function problem(give: Give, work: Work): Why | null {
  switch (give.part) {
    case 'score': {
      if (!give.put) return null;
      if (work.scoring !== ('complete' in give.put ? 'complete' : 'points')) return 'not here';
      return 'complete' in give.put || isPointsPossible(give.put, work.total) ? null : 'not possible';
    }
    case 'level': {
      const isExtra = isBeside(give, work);
      if (!isExtra && !isRowHere(give, work, true)) return 'not here';
      const hasOwnLevels = work.hasOwnLevels && !isExtra;
      return !give.put || isLevelPossible(give.put.level, give.put.sign, hasOwnLevels) ? null : 'not possible';
    }
    case 'line':
    case 'beyond':
    case 'own':
      return isRowHere(give, work, false) ? null : 'not here';
    case 'tick':
      return give.checkbox in work.boxes ? null : 'not here';
    case 'reading':
      return work.scoring === 'reading' ? null : 'not here';
    case 'note':
      return Array.from(give.put ?? '').length <= MOST_IN_NOTE ? null : 'not possible';
    case 'status':
    case 'comment':
      return null;
  }
}

/** Why this can't be given, or null. */
export function refusal(give: Give, work: Work, mark: MarkState): Why | null {
  const why = problem(give, work);
  if (why) return why;
  return give.put && LOCKED_PARTS.has(give.part) && isWithheld(mark) ? 'locked' : null;
}

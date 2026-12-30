// How a class and its work are set up for the grades: the same whether they are read from what the layer keeps
// (for-class.ts) or from a student's page (../student-page/graded.ts). A setting nobody has chosen gets its usual value.
import type { GradingSettings } from '../grading-fields.ts';
import { number } from '../reads.ts';
import type { GradedClass, Piece, Row } from './graded-class.ts';
import { onPaper } from './numbers.ts';
import { scaleFrom } from './scale.ts';

/** 65%, where the class has chosen none. */
const DECAY = 0.65;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The day it was where the class is, at this moment. */
export function dayAt(moment: string, timeZone: string): string {
  if (DAY.test(moment) || Number.isNaN(Date.parse(moment))) return moment;
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(moment))
    .map(({ type, value }): [string, string] => [type, value]);
  const { year, month, day } = Object.fromEntries(parts);
  return `${year}-${month}-${day}`;
}

/** BC's report cards show a whole % from Grade 10. */
function isWholePercent({ roundPercent, grade }: GradingSettings): boolean {
  const year = Number(/\d+/.exec(grade ?? '')?.[0]);
  return roundPercent ?? (year >= 10 && year <= 12);
}

/** What the grades need of a class beside what it has in it, as its teacher set it up. */
export const settingsOf = (
  own: GradingSettings,
): Omit<GradedClass, 'today' | 'categories' | 'folders' | 'competencies' | 'work'> => ({
  style: own.gradingStyle,
  method: own.method,
  decay: own.decay || DECAY,
  recentLimit: own.recentLimit,
  typeWeights: own.typeWeights
    ? { summative: number(own.typeWeights['summative']), formative: number(own.typeWeights['formative']) }
    : { summative: 1, formative: 0 },
  foldersAsOne: own.foldersAsOne,
  coursesEqual: own.coursesEqual,
  isWholePercent: isWholePercent(own),
  scale: scaleFrom(own.scale ?? undefined),
  terms: own.terms ?? [],
});

interface Made {
  readonly id: string;
  readonly madeAt: string | null;
}
/** By the server's clock. Those not sent yet are the last made, in the order they are listed. */
export const madeFirst = (one: Made, other: Made): number => {
  const at = ({ madeAt }: Made): number => (madeAt === null ? Infinity : Date.parse(madeAt));
  return at(one) === at(other) ? one.id.localeCompare(other.id) : at(one) - at(other);
};

/** A quiz's total, less what is dropped, unless that is all of it. */
export const totalLess = (all: number, dropped: number): number =>
  dropped > 0 && dropped < all ? onPaper(all - dropped) : all;

/** `points`: what each level is worth. None, or one left out: the level itself. */
interface RowTold extends Omit<Row, 'points' | 'weight'> {
  readonly points: { readonly [level: number]: number | undefined } | null;
  /** None: it counts once. */
  readonly weight: number | null;
}
interface PieceTold extends Omit<Piece, 'outOf' | 'rubric'> {
  readonly outOf: number | null;
  /** What a quiz's questions dropped for everyone take off its total. */
  readonly dropped: number;
  readonly rubric: { readonly rows: readonly RowTold[]; readonly competencies: Piece['competencies'] } | null;
}

function rowFrom({ points, weight, ...row }: RowTold): Row {
  const worth = (level: number): number => points?.[level] ?? level;
  return { ...row, weight: weight ?? 1, points: [worth(1), worth(2), worth(3), worth(4)] };
}

/** A piece as the grades see it. A Factor of nothing counts once, and a rubric with no rows is none. */
export function pieceFrom({ outOf, dropped, rubric, ...piece }: PieceTold): Piece {
  return {
    ...piece,
    outOf: piece.scoring === 'complete' ? 1 : totalLess(outOf ?? 0, dropped),
    factor: piece.factor > 0 ? piece.factor : 1,
    rubric: rubric?.rows.length ? { rows: rubric.rows.map(rowFrom), competencies: rubric.competencies } : null,
  };
}

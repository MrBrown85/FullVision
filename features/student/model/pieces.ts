// A piece of the student's work as the Overview and the Grades tab both list it: how its score reads, and which pieces a
// filter lets through.
import type { AssessmentId } from '../../../data-api/ids.ts';
import type { PieceStatus, StudentPiece } from '../../../data-api/studentPieces.ts';
import { LABELS } from './labels.ts';
import { shortDay } from './words.ts';

export type PieceFilter = 'all' | 'assessed' | 'missing';

export const PIECE_FILTERS: readonly { readonly id: PieceFilter; readonly name: string }[] = [
  { id: 'all', name: LABELS.all },
  { id: 'assessed', name: LABELS.assessed },
  { id: 'missing', name: LABELS.missing },
];

/** missing: it costs the grade. quiet: it says why there is no score. */
type ScoreLook = 'missing' | 'quiet';

export interface PieceScore {
  /** "81%", "3+", "0%", "Not assessed yet". */
  readonly main: string;
  /** Under it: "65 / 80", "Not in yet". */
  readonly under: string;
  /** Its colour, 0 for none. */
  readonly level: number;
  readonly look: ScoreLook | null;
}

const isAssessed = ({ status, isScored }: StudentPiece) => status !== 'missing' && status !== 'excused' && isScored;

export const passes = (filter: PieceFilter) => (piece: StudentPiece) =>
  filter === 'all' || (filter === 'missing' ? piece.status === 'missing' : isAssessed(piece));

export const countsOf = (pieces: readonly StudentPiece[]): Readonly<Record<PieceFilter, number>> => ({
  all: pieces.length,
  assessed: pieces.filter(isAssessed).length,
  missing: pieces.filter(({ status }) => status === 'missing').length,
});

/** `hasPercent`: the student has a percent, which Missing work counts in as 0. */
export function scoreOf(piece: StudentPiece, hasPercent: boolean): PieceScore {
  const { status, isScored, score, points, level } = piece;
  if (status === 'missing') {
    return { main: hasPercent ? '0%' : LABELS.missing, under: LABELS.notInYet, level: 0, look: 'missing' };
  }
  if (status === 'excused') return { main: LABELS.doesntCount, under: '', level: 0, look: 'quiet' };
  if (!isScored) return { main: LABELS.notAssessedYet, under: '', level: 0, look: 'quiet' };
  return { main: score, under: points, level, look: null };
}

export const newestFirst = (pieces: readonly StudentPiece[]): readonly StudentPiece[] =>
  [...pieces].sort((a, b) => b.date.localeCompare(a.date));

interface PieceFact {
  readonly name: string;
  readonly text: string;
  /** What handing it in would add. */
  readonly isGain: boolean;
}

export interface PieceRow {
  readonly id: AssessmentId;
  readonly title: string;
  readonly status: PieceStatus | null;
  /** "Oct 4". */
  readonly day: string;
  readonly score: PieceScore;
  /** What a missing piece asks for, so the student can see what to do. '' for the rest. */
  readonly task: string;
  readonly facts: readonly PieceFact[];
}

const fact = (name: string, text: string, isGain = false): PieceFact => ({ name, text, isGain });

function factsOf(piece: StudentPiece): readonly PieceFact[] {
  const { status, due, date, wasDue, gain, category } = piece;
  const when =
    status === 'missing'
      ? fact(LABELS.wasDue, shortDay(wasDue))
      : due
        ? fact(LABELS.due, shortDay(due))
        : fact(LABELS.date, shortDay(date));
  return [
    when,
    fact(LABELS.handedIn, status === 'late' ? LABELS.late : ''),
    fact(LABELS.addsAbout, gain > 0 ? `+${gain}% to your grade` : '', true),
    fact(LABELS.category, category),
  ].filter(({ text }) => text);
}

export const rowOf = (piece: StudentPiece, hasPercent: boolean): PieceRow => ({
  id: piece.id,
  title: piece.title,
  status: piece.status,
  day: shortDay(piece.date),
  score: scoreOf(piece, hasPercent),
  task: piece.status === 'missing' ? piece.description : '',
  facts: factsOf(piece),
});

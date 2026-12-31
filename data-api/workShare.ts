// What each assessment counts as, in a few words under its Factor in Bulk Edit.
import type { GradedClass, Piece } from '../layer/grades/graded-class.ts';
import { worthOf } from '../layer/grades/worth.ts';
import { kept } from './changes.ts';
import { classGrades } from './classGrades.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import { shareText } from './movesGrade.ts';

export interface WorkShare {
  /** 1 where it isn't set. */
  readonly factor: number;
  /** "≈ 12% of its category". '' where there is nothing to say. */
  readonly words: string;
}

function wordsOf(of: GradedClass, piece: Piece): string {
  if (piece.scoring === 'reading') return 'Counts toward no grade';
  const kind = worthOf(of, piece)?.kind;
  if (!kind) return '';
  if (kind === 'uncategorized') return 'Not in the course %';
  if (kind === 'zero') return 'Its category counts 0%';
  return `${shareText(of, piece)} of ${of.categories.length ? 'its category' : 'the course %'}`;
}

export const readShares = kept((classId: ClassId): Readonly<Record<AssessmentId, WorkShare>> => {
  const of = classGrades(classId)?.of;
  return Object.fromEntries(
    of?.work.map(piece => [piece.id, { factor: piece.factor, words: wordsOf(of, piece) }]) ?? [],
  );
});

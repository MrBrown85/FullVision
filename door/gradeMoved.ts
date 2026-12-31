// What a change to an assessment does to grades, so the teacher can be asked first: its Factor, its category, its Date
// Assigned across a term's end, and its points, competencies, scoring or rubric on work that is scored.
import type { Fields as Opaque } from '../data-api/check.ts';
import { isSame } from '../data-api/same.ts';
import type { Fields } from '../layer/fields.ts';
import { pieceOf } from '../layer/grades/for-class.ts';
import { formatFactor } from '../shared/constants.ts';
import { scoredOn } from './assessmentEdit.ts';
import { pieceFrom } from './assessmentFields.ts';
import { classGrades } from './classGrades.ts';
import type { AssessmentId, CategoryId, ClassId } from './ids.ts';
import { toAssessmentId } from './ids.ts';
import { countsIn, shareText, termCrossed } from './movesGrade.ts';
import { layer } from './parts.ts';
import { isPartOf } from './separate.ts';

export type Move =
  /** `was` and `now` are its share of its category, when both can be said and differ. */
  | { readonly what: 'factor'; readonly times: string; readonly was: string; readonly now: string }
  | {
      readonly what: 'category';
      /** '' for none. */
      readonly from: string;
      readonly to: string;
      /** `to` is worth 0%. */
      readonly isNothing: boolean;
      /** `from` was worth 0%. */
      readonly isStart: boolean;
    }
  | { readonly what: 'date'; readonly term: string; readonly isOut: boolean }
  /** Its points, competencies, scoring or rubric, on scored work. */
  | { readonly what: 'scoring' };

type Piece = Fields<'assessment'> & { readonly id: AssessmentId };

/** What each writes, for taking it back. */
export const MOVED: Readonly<Record<Move['what'], readonly string[]>> = {
  factor: ['factor'],
  category: ['category'],
  date: ['assigned'],
  scoring: ['scoring', 'outOf', 'rubric', 'competencies'],
};

function shareOf(classId: ClassId, piece: Piece): string {
  const of = classGrades(classId)?.of;
  return of ? shareText(of, pieceOf(layer(), classId, piece)) : '';
}

function factorMove(classId: ClassId, before: Piece, after: Piece): Move | null {
  if (before.factor === after.factor) return null;
  const stays = before.category === after.category;
  const [was, now] = stays ? [shareOf(classId, before), shareOf(classId, after)] : ['', ''];
  const isSaid = was && now && was !== now;
  return { what: 'factor', times: formatFactor(after.factor), was: isSaid ? was : '', now: isSaid ? now : '' };
}

function categoryMove(classId: ClassId, { category: from }: Piece, { category: to }: Piece): Move | null {
  const [was, now] = [countsIn(classId, from), countsIn(classId, to)];
  if (from === to || (classGrades(classId)?.of.style === 'proficiency' && was === now)) return null;
  const nameOf = (id: CategoryId | null): string => (id && layer().things.read(classId, 'category', id)?.name) || '';
  return { what: 'category', from: nameOf(from), to: nameOf(to), isNothing: !now, isStart: !was };
}

function dateMove(classId: ClassId, before: Piece, after: Piece): Move | null {
  const crossed = termCrossed(classId, before.assigned, after.assigned);
  return crossed && { what: 'date', term: crossed.name, isOut: crossed.isOut };
}

/** Whether anyone has a mark on it as it was or as it will be. A level on a rubric's row stops counting once the rubric is
    off, and counts again when it is back. */
function hasScores(classId: ClassId, before: Piece, after: Piece): boolean {
  const [was, now] = [before, after].map(piece => isPartOf(layer().work.workAs(classId, piece)));
  return scoredOn(classId, before.id, held => Boolean(was?.(held) || now?.(held))) > 0;
}

function scoringMove(classId: ClassId, before: Piece, after: Piece): Move | null {
  const told = ({ scoring, outOf, rubric, competencies }: Piece) => [scoring, outOf, rubric, [...competencies].sort()];
  return isSame(told(before), told(after)) || !hasScores(classId, before, after) ? null : { what: 'scoring' };
}

/** What the change moves, in the order it is said. None for a reading benchmark, which counts toward no grade. */
export function movesOf(classId: ClassId, before: Opaque, after: Opaque): readonly Move[] {
  const [was, now] = [before, after].map(each => ({ ...pieceFrom(each), id: toAssessmentId(each['id']) }));
  if (!was || !now || was.scoring === 'reading') return [];
  return [factorMove, categoryMove, dateMove, scoringMove].flatMap(find => find(classId, was, now) ?? []);
}

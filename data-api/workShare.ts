// What each assessment counts as, in a few words under its Factor in Bulk Edit (teacher/assign-list.ts, shareText).
import { kept } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { AssessmentId, ClassId } from './ids.ts';
import './layer.ts';
import { assessmentCategoryShare, formatShare, getAssessmentWeight } from '../shared/calc.ts';
import { isDibelsScored } from '../shared/constants.ts';
import { getAssessments } from '../shared/data-assessments.ts';

export interface WorkShare {
  /** 1 where it isn't set. */
  readonly factor: number;
  /** "≈ 12% of its category". '' where there is nothing to say. */
  readonly words: string;
}

function wordsOf(classId: ClassId, piece: Readonly<Record<string, unknown>>): string {
  if (isDibelsScored(piece)) return 'Counts toward no grade';
  const info = fieldsOf(assessmentCategoryShare(classId, piece));
  if (info['kind'] === 'uncategorized') return 'Not in the course %';
  if (info['kind'] === 'zero') return 'Its category counts 0%';
  if (info['kind'] !== 'share') return '';
  const share = textOf(formatShare(numberOf(info['share']) ?? 0, true));
  return `${share} of ${info['category'] ? 'its category' : 'the course %'}`;
}

export const readShares = kept((classId: ClassId): Readonly<Record<AssessmentId, WorkShare>> =>
  Object.fromEntries(
    listOf(getAssessments(classId))
      .map(fieldsOf)
      .map(piece => [textOf(piece['id']), { factor: getAssessmentWeight(piece), words: wordsOf(classId, piece) }]),
  ),
);

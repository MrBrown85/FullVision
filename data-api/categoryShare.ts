// What an assessment being filled in would be worth: its share of its category, as the course percent counts it.
import type { NewAssessment } from './assessmentFields.ts';
import { storedFrom } from './assessmentFields.ts';
import { textOf } from './check.ts';
import type { ClassId } from './ids.ts';
import './layer.ts';
import { assessmentCategoryShare, formatShare } from '../shared/calc.ts';
import { formatFactor } from '../shared/constants.ts';
import type { WholeRubric } from './wholeRubric.ts';
import { toStored } from './wholeRubric.ts';

/** "2×" */
export const factorName = (factor: number): string => formatFactor(factor);

interface SharePart {
  /** '' for this one, before it has a title. */
  readonly title: string;
  readonly isThis: boolean;
  /** From 0 to 1, for how wide to draw it. */
  readonly size: number;
  /** "25%" */
  readonly words: string;
}

export type CategoryShare =
  /** No percent is shown, or it counts toward no grade. */
  | { readonly kind: 'none' }
  /** The class has categories, and it has none. */
  | { readonly kind: 'uncategorized' }
  | { readonly kind: 'zero'; readonly category: string }
  /** `category` is '' in a class with none: the share is then of the course percent. */
  | { readonly kind: 'share'; readonly words: string; readonly category: string; readonly parts: readonly SharePart[] };

/** `rubric` is one made on the form and not saved yet, which the class can't be asked for. */
export function shareOf(classId: ClassId, work: NewAssessment, rubric: WholeRubric | null = null): CategoryShare {
  const piece = { ...storedFrom(classId, work), id: work.id, ...(rubric && { rubric: toStored(rubric) }) };
  const share = assessmentCategoryShare(classId, piece);
  if (!share) return { kind: 'none' };
  if (share.kind === 'uncategorized') return { kind: 'uncategorized' };
  if (share.kind === 'zero') return { kind: 'zero', category: textOf(share.category) };
  if (share.kind !== 'share') return { kind: 'none' };
  return {
    kind: 'share',
    words: formatShare(share.share, true),
    category: textOf(share.category),
    parts: share.parts.map(({ title, self, share: size }) => ({
      title: textOf(title),
      isThis: self,
      size,
      words: formatShare(size, false),
    })),
  };
}

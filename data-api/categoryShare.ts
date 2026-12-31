// What an assessment being filled in would be worth: its share of its category, as the course percent counts it.
import { pieceOf } from '../layer/grades/for-class.ts';
import { sharesOfCategory, worthOf } from '../layer/grades/worth.ts';
import { shareText } from '../layer/grades/words.ts';
import { formatFactor } from '../shared/constants.ts';
import type { NewAssessment } from './assessmentFields.ts';
import { pieceFrom, storedFrom } from './assessmentFields.ts';
import { classGrades } from './classGrades.ts';
import type { ClassId } from './ids.ts';
import { toCompetencyId, toCriterionId } from './ids.ts';
import { layer } from './parts.ts';
import type { WholeRubric } from './wholeRubric.ts';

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

/** "2×" */
export const factorName = (factor: number): string => formatFactor(factor);

/** A rubric not saved yet, as the grades see one. */
const told = ({ rows, tagIds }: WholeRubric) => ({
  competencies: tagIds.map(toCompetencyId),
  rows: rows.map(({ id, weight, points, tagIds: ids }) => ({
    origin: toCriterionId(id),
    weight,
    points,
    competencies: ids.map(toCompetencyId),
  })),
});

/** `rubric` is one made on the form and not saved yet, which the class can't be asked for. */
export function shareOf(classId: ClassId, work: NewAssessment, rubric: WholeRubric | null = null): CategoryShare {
  const of = classGrades(classId)?.of;
  if (!of) return { kind: 'none' };
  const fields = { ...pieceFrom(storedFrom(classId, work)), id: work.id };
  const piece = pieceOf(layer(), classId, fields, rubric ? told(rubric) : undefined);
  const worth = worthOf(of, piece);
  const category =
    layer()
      .things.list(classId, 'category')
      .find(({ id }) => id === piece.category)?.name ?? '';
  if (!worth) return { kind: 'none' };
  if (worth.kind === 'uncategorized') return { kind: 'uncategorized' };
  if (worth.kind === 'zero') return { kind: 'zero', category };
  const shares = sharesOfCategory(of, piece) ?? [];
  const titleOf = (id: string): string =>
    layer()
      .work.list(classId)
      .find(each => each.id === id)?.title ?? '';
  return {
    kind: 'share',
    words: shareText(shares[0]?.share ?? 0, true),
    category,
    parts: shares.map(({ work: id, share }, at) => ({
      title: at ? titleOf(id) : work.title.trim(),
      isThis: at === 0,
      size: share,
      words: shareText(share, false),
    })),
  };
}

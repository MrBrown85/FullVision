// How much one piece of work counts toward the course %.
import type { AssessmentId, CategoryId } from '../ids.ts';
import { isCounted } from './graded-class.ts';
import type { GradedClass, Piece } from './graded-class.ts';
import { sum, wholeNumber } from './numbers.ts';
import { pointsIn } from './piece.ts';

type Worth =
  /** The class has categories, and it is in none. */
  | { readonly kind: 'uncategorized' }
  /** Its category is worth 0%. */
  | { readonly kind: 'zero' }
  /** So many points: `base` times its Factor. */
  | { readonly kind: 'points'; readonly points: number; readonly base: number }
  /** One percent among others, counted its Factor times. */
  | { readonly kind: 'percent' };

/** Null: the class has no course %, or it counts toward no grade. */
export function worthOf({ style, categories }: GradedClass, piece: Piece): Worth | null {
  if (style === 'proficiency' || piece.scoring === 'reading') return null;
  const category = categories.find(({ id }) => id === piece.category);
  if (categories.length && !category) return { kind: 'uncategorized' };
  if (category && !(category.weight > 0)) return { kind: 'zero' };
  if (category?.counting === 'percent') return { kind: 'percent' };
  const base = pointsIn(piece);
  return { kind: 'points', points: base * piece.factor, base };
}

/** Beside the others in its category: its points, or its Factor where each piece's percent is averaged. */
function weightOf(of: GradedClass, piece: Piece): number {
  const worth = worthOf(of, piece);
  if (worth?.kind === 'points') return worth.points;
  return worth?.kind === 'percent' ? piece.factor : 0;
}

/** Those it is counted with: its category's, or all of them in a class with none. */
const isBeside =
  ({ categories }: GradedClass, category: CategoryId | null) =>
  (other: Piece) =>
    !categories.length || other.category === category;

/** Each piece's share of its category, this one first, as if all were graded. A piece being edited stands in for itself as
    it was saved. Null: it has none. */
export function sharesOfCategory(
  of: GradedClass,
  piece: Piece,
): readonly { readonly work: AssessmentId; readonly share: number }[] | null {
  const kind = worthOf(of, piece)?.kind;
  if (kind !== 'points' && kind !== 'percent') return null;
  const others = of.work.filter(({ id, isDraft }) => id !== piece.id && !isDraft).filter(isBeside(of, piece.category));
  const weights = [piece, ...others].map(each => ({ work: each.id, weight: weightOf(of, each) }));
  const all = sum(weights.map(({ weight }) => weight));
  return weights
    .filter(({ weight }, at) => at === 0 || weight > 0)
    .map(({ work, weight }) => ({ work, share: all > 0 ? weight / all : 0 }));
}

/** Roughly its part of the whole course %, in percent, with every piece in `work` graded. Null: it has none. */
export function shareOfCourse(of: GradedClass, work: readonly Piece[], piece: Piece): number | null {
  const own = weightOf(of, piece);
  const counted = work.filter(each => each.scoring !== 'reading' && isCounted(each, of));
  const total = sum(counted.filter(isBeside(of, piece.category)).map(each => weightOf(of, each)));
  if (!(own > 0) || !(total > 0)) return null;
  const used = of.categories.filter(({ id, weight }) => weight > 0 && counted.some(({ category }) => category === id));
  const mine = used.find(({ id }) => id === piece.category)?.weight ?? 0;
  const ofCourse = used.length ? mine / sum(used.map(({ weight }) => weight)) : 1;
  return ofCourse > 0 ? wholeNumber(ofCourse * (own / total) * 100) : null;
}

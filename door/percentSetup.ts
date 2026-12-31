// Course Percentage, and Points and Proficiency: the categories and their weights, how the % is shown, and what each score
// counts as. They are changed together and saved as one change.
import type { Scale } from '../data-api/percentScale.ts';
import { stored, toScale } from '../data-api/percentScale.ts';
import { editsOf } from '../layer/things.ts';
import { editsTo } from '../layer/whole.ts';
import type { Edits } from './asIf.ts';
import { classEdits, saveEdits } from './asIf.ts';
import { kept } from './changes.ts';
import { classGrades } from './classGrades.ts';
import { readTerms } from './classes.ts';
import type { GradeMove } from './classMoves.ts';
import { gradeMoves } from './classMoves.ts';
import type { CategoryId, ClassId, AssessmentId } from './ids.ts';
import { layer } from './parts.ts';
import { isSame } from '../data-api/same.ts';

export { bcBands, defaultScale, letterAt, levelAt, stepPercents, stored, toScale } from '../data-api/percentScale.ts';
export type { Scale } from '../data-api/percentScale.ts';

/** points: adds up every assessment's points. percent: each assessment counts the same. */
export type CategoryMode = 'points' | 'percent';

export interface WeightedCategory {
  readonly id: CategoryId;
  readonly name: string;
  readonly weight: number;
  readonly mode: CategoryMode;
}

export interface PercentSetup {
  readonly categories: readonly WeightedCategory[];
  /** Shown as 86%, not 85.9%. */
  readonly isWhole: boolean;
  readonly scale: Scale;
}

export interface CategorizedWork {
  readonly id: AssessmentId;
  /** Null for none, or one that is gone. */
  readonly categoryId: CategoryId | null;
}

/** What Save changes. Null for a part left as it is. */
export interface PercentChange {
  readonly categories: readonly WeightedCategory[] | null;
  /** Work given another category. */
  readonly moves: readonly CategorizedWork[];
  readonly isWhole: boolean | null;
  readonly scale: Scale | null;
}

/** Why the categories on screen are not the ones last typed or copied here.
 * changed: another device's list came first. copied: Copy Grading Setup's was not sent. kept: an older FullVision kept them. */
export interface CategoryNotice {
  readonly kind: 'changed' | 'copied' | 'offline' | 'kept';
  /** The class they were being copied from. */
  readonly from: string;
  /** The rest of that copy was made. */
  readonly isRestCopied: boolean;
  readonly typed: readonly WeightedCategory[];
}

export const readPercentSetup = kept((classId: ClassId): PercentSetup => ({
  categories: layer()
    .things.list(classId, 'category')
    .map(({ id, name, weight, counting }) => ({ id, name, weight, mode: counting })),
  isWhole: classGrades(classId)?.of.isWholePercent ?? false,
  scale: toScale(layer().things.read(classId, 'class', classId)?.scale),
}));

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a new id, for a category
export const newCategoryId = (): CategoryId => crypto.randomUUID() as string as CategoryId;

/** Every assessment, drafts too, with its category. */
export const readCategorized = kept((classId: ClassId): readonly CategorizedWork[] => {
  const ids = new Set(readPercentSetup(classId).categories.map(({ id }) => id));
  return layer()
    .work.list(classId)
    .map(({ id, category }) => ({ id, categoryId: category && ids.has(category) ? category : null }));
});

const isGone = ({ part, put }: Edits[number]): boolean => part === 'here' && put === false;

/** The class with these categories and no others, and work moved among them: before any category goes. */
export function categoryEdits(
  classId: ClassId,
  categories: readonly WeightedCategory[] | null,
  moves: readonly CategorizedWork[],
): Edits {
  const { changes, things } = layer();
  const had = things.list(classId, 'category').map(({ id }) => ({ thing: 'category' as const, id }));
  const wanted = categories?.map(({ id, name, weight, mode }, position) => ({
    thing: 'category' as const,
    id,
    fields: { name: name.trim(), weight, counting: mode, position },
  }));
  const rows = wanted ? editsTo(changes, classId, wanted, had) : [];
  const moved = moves.flatMap(({ id, categoryId }) =>
    categoryId ? editsOf('assessment', id, { category: categoryId }) : [],
  );
  return [...rows.filter(edit => !isGone(edit)), ...moved, ...rows.filter(isGone)];
}

/** As the class keeps it, with its own names for the levels. */
export const scaleEdits = (classId: ClassId, scale: Scale): Edits =>
  editsOf('class', classId, {
    scale: stored(scale, layer().things.read(classId, 'class', classId)?.scale?.['labels'] ?? null),
  });

const editsFor = (classId: ClassId, { categories, moves, isWhole, scale }: PercentChange): Edits => [
  ...categoryEdits(classId, categories, moves),
  ...(isWhole === null ? [] : classEdits(classId, { roundPercent: isWhole })),
  ...(scale ? scaleEdits(classId, scale) : []),
];

/** Whose grade it would change, this year so far and on each report. */
export const movesOfPercent = (classId: ClassId, change: PercentChange): readonly GradeMove[] | null =>
  gradeMoves(classId, editsFor(classId, change));

export const savePercent = (classId: ClassId, change: PercentChange): Promise<boolean> =>
  Promise.resolve(saveEdits(classId, editsFor(classId, change)));

/** Puts back the scale from before a save, unless another has been saved since. */
export const undoScale = (classId: ClassId, saved: Scale, before: Scale): boolean =>
  isSame(readPercentSetup(classId).scale, saved) && saveEdits(classId, scaleEdits(classId, before));

/** The first reporting term that has ended: "Term 1". Null when none has. */
export const readEndedTerm = kept((classId: ClassId): string | null => {
  const today = layer().today(classId);
  const ended = readTerms(classId).find(({ ends }) => ends && ends < today);
  return ended ? ended.name || `Term ${ended.number}` : null;
});

/** None here: a change to one category never takes the place of another device's change to the rest. */
export const readCategoryNotice = (_classId: ClassId): CategoryNotice | null => null;

export const dismissCategoryNotice = (_classId: ClassId): void => undefined;

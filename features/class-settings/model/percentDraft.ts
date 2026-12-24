// Course Percentage and Points and Proficiency as they are being changed. One Edit opens both, and nothing is saved until
// Save. Each press answers with the draft after it.
import type { CategoryId, ClassId } from '../../../data-api/ids.ts';
import type {
  CategorizedWork,
  CategoryMode,
  PercentChange,
  PercentSetup,
  Scale,
  WeightedCategory,
} from '../../../data-api/percentSetup.ts';
import {
  newCategoryId,
  readCategorized,
  readCategoryNotice,
  readPercentSetup,
} from '../../../data-api/percentSetup.ts';
import { movedOf } from './scale.ts';

export interface PercentDraft extends PercentSetup {
  /** As Edit found it. */
  readonly saved: PercentSetup;
  /** Work given another category, by its id. */
  readonly moves: readonly CategorizedWork[];
}

/** Edit. Categories an older FullVision kept on this device come back as they were typed. */
export function editPercent(classId: ClassId): PercentDraft {
  const saved = readPercentSetup(classId);
  const notice = readCategoryNotice(classId);
  const categories = notice?.kind === 'kept' ? notice.typed : saved.categories;
  return { ...saved, categories, saved, moves: [] };
}

const same = (one: unknown, other: unknown): boolean => JSON.stringify(one) === JSON.stringify(other);
const areCategoriesChanged = ({ categories, saved }: PercentDraft): boolean => !same(categories, saved.categories);
const isScaleChanged = ({ scale, saved }: PercentDraft): boolean => movedOf(saved.scale, scale).length > 0;

/** What Save sends: only what changed. */
export const changeOf = (draft: PercentDraft): PercentChange => ({
  categories: areCategoriesChanged(draft) ? draft.categories : null,
  moves: draft.moves,
  isWhole: draft.isWhole === draft.saved.isWhole ? null : draft.isWhole,
  scale: isScaleChanged(draft) ? draft.scale : null,
});

export function isPercentChanged(draft: PercentDraft): boolean {
  const { categories, moves, isWhole, scale } = changeOf(draft);
  return Boolean(categories ?? scale) || moves.length > 0 || isWhole !== null;
}

export const totalOf = (categories: readonly WeightedCategory[]): number =>
  Math.round(categories.reduce((sum, { weight }) => sum + weight, 0) * 1e6) / 1e6;

/** Why the categories can't be saved as they are. '' when they can. */
export function categoriesProblem({ categories }: Pick<PercentDraft, 'categories'>): string {
  if (!categories.length) return '';
  if (totalOf(categories) !== 100) return 'weights must total 100';
  return categories.every(({ name }) => name.trim()) ? '' : 'every category needs a name';
}

export const canSavePercent = (draft: PercentDraft): boolean => isPercentChanged(draft) && !categoriesProblem(draft);

export const addCategory = (draft: PercentDraft): PercentDraft => ({
  ...draft,
  categories: [...draft.categories, { id: newCategoryId(), name: '', weight: 0, mode: 'points' }],
});

export const changeCategory = (
  draft: PercentDraft,
  id: CategoryId,
  to: { readonly name?: string; readonly weight?: number; readonly mode?: CategoryMode },
): PercentDraft => ({
  ...draft,
  categories: draft.categories.map(each => (each.id === id ? { ...each, ...to } : each)),
});

/** Emptied, it counts as 0. */
export const weightTyped = (typed: string): number => Math.max(0, Number.parseFloat(typed) || 0);

/** Dragged, or moved by a key, to a new place. */
export function placeCategory(draft: PercentDraft, id: CategoryId, at: number): PercentDraft {
  const moved = draft.categories.find(each => each.id === id);
  if (!moved || at < 0 || at >= draft.categories.length) return draft;
  const others = draft.categories.filter(each => each.id !== id);
  return { ...draft, categories: [...others.slice(0, at), moved, ...others.slice(at)] };
}

/** The line between a category and the next moved so the first has `weight`: whole percents, and the two keep their total. */
export function splitWeights(draft: PercentDraft, at: number, weight: number): PercentDraft {
  const [one, other] = [draft.categories[at], draft.categories[at + 1]];
  if (!one || !other) return draft;
  const pair = one.weight + other.weight;
  const first = Math.max(0, Math.min(Math.floor(pair), Math.round(weight)));
  const second = Math.round((pair - first) * 1e6) / 1e6;
  return changeCategory(changeCategory(draft, one.id, { weight: first }), other.id, { weight: second });
}

/** The class's work with what was moved here and not saved yet. */
function workOf(classId: ClassId, draft: PercentDraft): readonly CategorizedWork[] {
  const moved = new Map(draft.moves.map(({ id, categoryId }) => [id, categoryId]));
  return readCategorized(classId).map(work => ({ ...work, categoryId: moved.get(work.id) ?? work.categoryId }));
}

/** The assessments in a category. With null, those in none, or in one that is gone. */
export function workIn(classId: ClassId, draft: PercentDraft, id: CategoryId | null): readonly CategorizedWork[] {
  const ids = draft.categories.map(each => each.id);
  return workOf(classId, draft).filter(({ categoryId }) =>
    id === null ? !categoryId || !ids.includes(categoryId) : categoryId === id,
  );
}

/** Gives a category's work, or the work in none, another. It is sent with Save. */
export function moveWork(classId: ClassId, draft: PercentDraft, from: CategoryId | null, to: CategoryId): PercentDraft {
  const moving = workIn(classId, draft, from).map(({ id }) => ({ id, categoryId: to }));
  const others = draft.moves.filter(({ id }) => !moving.some(each => each.id === id));
  return { ...draft, moves: [...others, ...moving] };
}

export const dropCategory = (draft: PercentDraft, id: CategoryId): PercentDraft => ({
  ...draft,
  categories: draft.categories.filter(each => each.id !== id),
});

export type Deleting = 'gone' | 'move' | 'ask' | 'wait';
/** What the × of a category does. gone: at once. move: its work needs another first. ask: it is the only one. wait: the
    others aren't saved yet, so its work can't go to them. */
export function deletingCategory(classId: ClassId, draft: PercentDraft, id: CategoryId): Deleting {
  if (!workIn(classId, draft, id).length) return 'gone';
  if (savedOthers(draft, id).length) return 'move';
  return draft.categories.length > 1 ? 'wait' : 'ask';
}

/** The saved categories a category's work can go to. */
export const savedOthers = (draft: PercentDraft, id: CategoryId | null): readonly WeightedCategory[] =>
  draft.categories.filter(each => each.id !== id && draft.saved.categories.some(was => was.id === each.id));

export const setScale = (draft: PercentDraft, scale: Scale): PercentDraft => ({ ...draft, scale });
export const setWhole = (draft: PercentDraft, isWhole: boolean): PercentDraft => ({ ...draft, isWhole });

/** What was typed over settings another device changed first. */
export interface TypedOver {
  readonly scale: readonly string[];
  readonly categories: readonly WeightedCategory[];
}

export interface Rebased {
  readonly draft: PercentDraft;
  readonly lost: TypedOver | null;
}

/** The draft over the settings as they are now. What was typed over a part that changed is let go, and said. */
export function rebasePercent(draft: PercentDraft, now: PercentSetup): Rebased {
  const isScaleNew = movedOf(draft.saved.scale, now.scale).length > 0;
  const areCategoriesNew = !same(draft.saved.categories, now.categories);
  const lost = {
    scale: isScaleNew ? movedOf(draft.saved.scale, draft.scale).map(({ line }) => line) : [],
    categories: areCategoriesNew && areCategoriesChanged(draft) ? draft.categories : [],
  };
  return {
    draft: {
      saved: now,
      scale: isScaleNew ? now.scale : draft.scale,
      categories: areCategoriesNew ? now.categories : draft.categories,
      moves: areCategoriesNew ? [] : draft.moves,
      isWhole: draft.isWhole === draft.saved.isWhole ? now.isWhole : draft.isWhole,
    },
    lost: lost.scale.length || lost.categories.length ? lost : null,
  };
}

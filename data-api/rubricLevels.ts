// The levels of a rubric: the four every class has, or its own, 2 to 6 of them, each counting as one of the ten steps from
// Emerging to Extending. How they are added, taken away and spread is the data layer's (shared/rubric-scale.ts).
import type { ClassId } from './ids.ts';
import './layer.ts';
import { levelOrderFor, PROF_LABELS } from '../shared/constants.ts';
import { RubricScale } from '../shared/rubric-scale.ts';
import type { WholeRubric } from './wholeRubric.ts';
import { toStored, toWhole } from './wholeRubric.ts';

export interface RubricLevel {
  /** Its place, 1 the lowest. The words, points and boxes of a row are kept by it. */
  readonly k: number;
  readonly name: string;
  /** The level whose colour it has, 1 to 4. */
  readonly tone: number;
  /** "Proficient +", for one of its own. '' for the plain four. */
  readonly countsAs: string;
}

export const MOST_LEVELS = RubricScale.MAX;
export const LEAST_LEVELS = RubricScale.MIN;

/** Of the four every class has: "Proficient". */
export const levelName = (level: number): string => PROF_LABELS[level] ?? '';

/** The four, in the class's own order. */
export const levelOrder = (classId: ClassId): readonly number[] => levelOrderFor(classId);

/** In the class's own order, Extending first unless it says otherwise. Single-Point has one, for Proficient. */
export function levelsOf(classId: ClassId, rubric: WholeRubric): readonly RubricLevel[] {
  const order = levelOrderFor(classId);
  if (rubric.style === 'single_point') return [{ k: 3, name: levelName(3), tone: 3, countsAs: '' }];
  if (!rubric.levels) return order.map(k => ({ k, name: levelName(k), tone: k, countsAs: '' }));
  const stored = toStored(rubric);
  return RubricScale.keys(stored, order).map(k => ({
    k,
    name: RubricScale.name(stored, k),
    tone: RubricScale.tone(stored, k),
    countsAs: RubricScale.countsAs(stored, k),
  }));
}

/** The changes work on a copy in the data layer's own shape. Boxes left empty are kept: the teacher is still writing. */
function changed(rubric: WholeRubric, change: (draft: ReturnType<typeof draftOf>) => unknown): WholeRubric {
  const draft = draftOf(rubric);
  change(draft);
  const next = toWhole(draft);
  return { ...rubric, levels: next.levels, rows: next.rows };
}

const draftOf = (rubric: WholeRubric) => {
  const stored = toStored(rubric);
  const criteria = stored.criteria.map((row, at) => ({
    ...row,
    checks: (rubric.rows[at]?.boxes ?? []).map((box, displayOrder) => ({ ...box, displayOrder })),
    comments: (rubric.rows[at]?.comments ?? []).map(comment => ({ ...comment })),
  }));
  return { ...stored, criteria };
};

/** The name of a level just added, for the teacher to type over. */
export const NEW_LEVEL = 'New Level';

/** Adds a level beside this one, on the side the teacher sees it, or at the grid's far end. */
export function withLevel(
  classId: ClassId,
  rubric: WholeRubric,
  beside: { readonly k: number; readonly isAfter: boolean } | null,
): WholeRubric {
  const isLowFirst = levelOrderFor(classId)[0] === 1;
  return changed(rubric, draft => {
    const levels = RubricScale.columns(draft);
    const at = levels.findIndex(({ k }) => k === beside?.k);
    const end = isLowFirst ? levels.length : 0;
    RubricScale.insertLevel(draft, beside ? at + (beside.isAfter === isLowFirst ? 1 : 0) : end, NEW_LEVEL);
  });
}

/** Without it, its words and its boxes. The others spread evenly over the ten steps. */
export const withoutLevel = (rubric: WholeRubric, k: number): WholeRubric =>
  changed(rubric, draft => RubricScale.removeLevel(draft, k));

/** A level named otherwise is the rubric's own. Put back to the plain four, it has none. */
export const withLevelNamed = (rubric: WholeRubric, k: number, name: string): WholeRubric =>
  changed(rubric, draft => RubricScale.renameLevel(draft, k, name));

export interface CountsAs {
  /** "3:1" for Proficient +. */
  readonly id: string;
  readonly name: string;
}

/** What one of its own levels may count as: a step between its neighbours'. */
export const stepsFor = (rubric: WholeRubric, k: number): readonly CountsAs[] =>
  RubricScale.stepsFor(toStored(rubric), k).map(({ level, mod, text }) => ({ id: `${level}:${mod}`, name: text }));

export function stepOf({ levels }: WholeRubric, k: number): string {
  const own = levels?.find(level => level.k === k);
  return own ? `${own.level}:${own.mod}` : `${k}:0`;
}

export function withStep(rubric: WholeRubric, k: number, id: string): WholeRubric {
  const [level, mod] = id.split(':').map(Number);
  return changed(rubric, draft => RubricScale.setLevelCounts(draft, k, level, mod));
}

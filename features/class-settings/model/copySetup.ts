// Copy Grading Setup: what can be copied, and every change it would make to a class, said before any is made.
import type { SetupCopy, SetupPart, SetupToCopy } from '../../../data-api/copySetup.ts';
import { movesOfCopy, readSetupToCopy } from '../../../data-api/copySetup.ts';
import { readClass } from '../../../data-api/classes.ts';
import type { CategoryId, ClassId } from '../../../data-api/ids.ts';
import { toCategoryId } from '../../../data-api/ids.ts';
import type { CategorizedWork, Scale, WeightedCategory } from '../../../data-api/percentSetup.ts';
import { newCategoryId, readCategorized, readEndedTerm } from '../../../data-api/percentSetup.ts';
import { LEVEL_ORDERS, methodName, STYLES } from './grading.ts';
import { LABELS } from './labels.ts';
import { movesSaid } from './moves.ts';
import { modeName } from './percentWords.ts';
import { movedOf } from './scale.ts';

export interface PartLine {
  readonly id: SetupPart;
  readonly name: string;
  /** What would be copied: "Mean", "Tests 60%, Labs 40%". */
  readonly value: string;
  /** Nothing to copy, so it can't be switched on. */
  readonly isOff: boolean;
}

const NAMES: readonly (readonly [SetupPart, string])[] = [
  ['gradingSystem', 'Grading System'],
  ['categories', 'Categories and Weights'],
  ['calcMethod', 'Calculation Method'],
  ['gradingScale', 'Points and Proficiency'],
  ['roundPercent', 'Course %'],
  ['levelOrder', 'Rubric Levels'],
  ['lateWorkPolicy', 'Late Work Policy'],
  ['reportingTerms', 'Reporting Terms'],
];
const nameOfPart = (part: SetupPart): string => NAMES.find(([id]) => id === part)?.[1] ?? '';
const nameOf = (classId: ClassId): string => readClass(classId)?.name ?? '';

/** Terms start off: their dates belong to one school year. */
export const partsAtFirst = (): readonly SetupPart[] => NAMES.map(([id]) => id).filter(id => id !== 'reportingTerms');

function methodSaid({ method, newer, recent, areFoldersOne, areCoursesEqual }: SetupToCopy): string {
  return [
    `${methodName(method)}${method === 'decayingAvg' ? ` (${newer}%)` : ''}`,
    recent && method !== 'mostRecent' && `last ${recent} scores`,
    !areFoldersOne && 'folders not counted as one',
    areCoursesEqual && 'each course counted equally',
  ]
    .filter(Boolean)
    .join(', ');
}

const styleSaid = ({ style }: SetupToCopy): string => STYLES.find(({ id }) => id === style)?.name ?? '';
const levelsSaid = ({ levels }: SetupToCopy): string => LEVEL_ORDERS.find(({ id }) => id === levels)?.name ?? '';
const wholeSaid = ({ isWhole }: SetupToCopy): string => (isWhole ? 'Whole Number' : 'One Decimal');
const termsSaid = ({ terms }: SetupToCopy): string =>
  terms.map(({ name, starts, ends }) => `${name} (${starts} to ${ends})`).join(', ');
const categoriesSaid = ({ categories }: SetupToCopy): string =>
  categories.map(({ name, weight }) => `${name || LABELS.unnamed} ${weight}%`).join(', ');

const SAYS: Readonly<Record<SetupPart, (setup: SetupToCopy) => string>> = {
  gradingSystem: styleSaid,
  categories: categoriesSaid,
  calcMethod: methodSaid,
  gradingScale: () => '',
  roundPercent: wholeSaid,
  levelOrder: levelsSaid,
  lateWorkPolicy: ({ lateWork }) => lateWork || LABELS.none,
  reportingTerms: ({ terms }) => terms.map(({ name }) => name).join(', ') || LABELS.none,
};

/** What to Copy, for the class it is copied from. */
export function partLines(from: ClassId): readonly PartLine[] {
  const setup = readSetupToCopy(from);
  return NAMES.map(([id, name]) => {
    const isOff = id === 'categories' && !setup.categories.length;
    return { id, name, value: isOff ? `none in ${nameOf(from)}` : SAYS[id](setup), isOff };
  });
}

/** Work that needs a category once the list is copied. */
export interface WorkToMove {
  /** The category that goes, or null for work in none. */
  readonly from: CategoryId | null;
  readonly says: string;
  /** A category's id: a guess for one that goes, and '' for work in none until the teacher chooses. 'none' leaves it. */
  readonly to: string;
}

interface PartChange {
  readonly part: SetupPart;
  readonly name: string;
  readonly lines: readonly string[];
}

interface ScalesCopied {
  readonly now: Scale;
  readonly after: Scale;
}

export interface CopyPlan {
  readonly classId: ClassId;
  readonly name: string;
  readonly from: ClassId;
  readonly changes: readonly PartChange[];
  /** "Already the same: Course %." */
  readonly same: string;
  readonly note: string;
  readonly categories: readonly WeightedCategory[];
  readonly removed: readonly WeightedCategory[];
  readonly work: readonly WorkToMove[];
  /** The markers now and after, when they are copied. */
  readonly scales: ScalesCopied | null;
}

const plain = (name: string): string => name.trim().toLowerCase().replaceAll(/\s+/g, ' ');
const assessments = (count: number): string => `${count} ${count === 1 ? 'assessment' : 'assessments'}`;

/** A category that shares the first word ("Quizzes" to "Quizzes & Checks"), else the first. */
function guess(name: string, categories: readonly WeightedCategory[]): CategoryId | '' {
  const [word = ''] = plain(name).split(/[^a-z0-9]+/);
  const like =
    word &&
    categories.find(each =>
      plain(each.name)
        .split(/[^a-z0-9]+/)
        .includes(word),
    );
  return (like || categories[0])?.id ?? '';
}

/** Categories are matched by name, and one the class has keeps its id, so its work stays in it. */
function planCategories(from: SetupToCopy, to: SetupToCopy, work: readonly CategorizedWork[]) {
  const left = [...to.categories];
  const pairs = from.categories.map(each => {
    const at = left.findIndex(({ name }) => plain(name) === plain(each.name));
    const [was] = at < 0 ? [] : left.splice(at, 1);
    return { was, now: { ...each, id: was?.id ?? newCategoryId() } };
  });
  const countIn = (id: CategoryId | null) => work.filter(({ categoryId }) => categoryId === id).length;
  const kept = pairs.flatMap(({ was }) => (was ? [to.categories.indexOf(was)] : []));
  const lines = [
    ...pairs.flatMap(({ was, now }) => categoryLines(was, now)),
    ...left.map(({ id, name }) => {
      const count = countIn(id);
      const moving = count ? ` (${assessments(count)} ${count === 1 ? 'moves' : 'move'})` : '';
      return `Remove ${name || LABELS.unnamed}${moving}.`;
    }),
    ...(kept.some((place, at) => at > 0 && place < (kept[at - 1] ?? 0))
      ? ['Put the categories in the same order.']
      : []),
  ];
  const categories = pairs.map(({ now }) => now);
  const uncategorized = lines.length ? countIn(null) : 0;
  const moving = left.filter(({ id }) => countIn(id) > 0);
  return {
    lines,
    categories,
    removed: moving,
    work: [
      ...moving.map(({ id, name }) => ({
        from: id,
        says: `Move the ${assessments(countIn(id))} in ${name} to`,
        to: guess(name, categories),
      })),
      ...(uncategorized
        ? [{ from: null, says: `Put the ${assessments(uncategorized)} with no category in`, to: '' }]
        : []),
    ],
  };
}

function categoryLines(was: WeightedCategory | undefined, now: WeightedCategory): readonly string[] {
  if (!was) return [`Add ${now.name} at ${now.weight}%.`];
  return [
    ...(was.weight === now.weight ? [] : [`${now.name}: ${was.weight}% → ${now.weight}%.`]),
    ...(was.name === now.name ? [] : [`Rename ${was.name} to ${now.name}.`]),
    ...(was.mode === now.mode ? [] : [`${now.name}: ${modeName(was.mode)} → ${modeName(now.mode)}.`]),
  ];
}

/** "Mean → Mode." for a part that is one value. None when the two are the same. */
function valueLines(part: SetupPart, from: SetupToCopy, to: SetupToCopy): readonly string[] {
  if (part === 'gradingScale') return movedOf(to.scale, from.scale).map(({ line }) => line);
  if (part === 'reportingTerms') {
    if (termsSaid(from) === termsSaid(to)) return [];
    return [from.terms.length ? `Use ${termsSaid(from)}.` : 'Remove the reporting terms.'];
  }
  if (part === 'lateWorkPolicy') {
    if (from.lateWork === to.lateWork) return [];
    return [from.lateWork ? `Use “${from.lateWork}”.` : 'Clear the late work policy.'];
  }
  const [was, now] = [SAYS[part](to), SAYS[part](from)];
  return was === now ? [] : [`${was} → ${now}.`];
}

/** Every change these parts would make to one class. Both are loaded. */
export function planCopy(fromId: ClassId, toId: ClassId, parts: readonly SetupPart[]): CopyPlan {
  const [from, to] = [readSetupToCopy(fromId), readSetupToCopy(toId)];
  const hasNone = parts.includes('categories') && !from.categories.length;
  const list = parts.includes('categories') && !hasNone ? planCategories(from, to, readCategorized(toId)) : null;
  const all = parts
    .filter(part => part !== 'categories' || list)
    .map(part => {
      const lines = part === 'categories' && list ? list.lines : valueLines(part, from, to);
      return { part, name: nameOfPart(part), lines };
    });
  const same = all.filter(({ lines }) => !lines.length).map(({ name }) => name);
  return {
    classId: toId,
    name: nameOf(toId),
    from: fromId,
    changes: all.filter(({ lines }) => lines.length),
    same: same.length ? `Already the same: ${same.join(', ')}.` : '',
    note: hasNone ? `${nameOf(fromId)} has no categories, so the categories here stay.` : '',
    categories: list?.categories ?? [],
    removed: list?.removed ?? [],
    work: list?.work ?? [],
    scales: parts.includes('gradingScale') ? { now: to.scale, after: from.scale } : null,
  };
}

/** The plan with a choice of where work goes. */
export const chooseMove = (plan: CopyPlan, from: CategoryId | null, to: string): CopyPlan => ({
  ...plan,
  work: plan.work.map(each => (each.from === from ? { ...each, to } : each)),
});

/** Work in no category waits for the teacher's choice. */
export const isAnswered = (plans: readonly CopyPlan[]): boolean =>
  plans.every(({ work }) => work.every(({ to }) => to !== ''));

export function copyOf(plan: CopyPlan): SetupCopy {
  const { classId, from, changes, categories, removed, work } = plan;
  const moves = readCategorized(classId).flatMap(({ id, categoryId }) => {
    const to = work.find(each => each.from === categoryId)?.to;
    return to && to !== 'none' ? [{ id, categoryId: toCategoryId(to) }] : [];
  });
  return { from, to: classId, parts: changes.map(({ part }) => part), categories, removed, moves };
}

/** Whose grades it would change in a class, and the term there that has ended. Empty when none would. */
export function copySays(plan: CopyPlan): readonly string[] {
  const moves = movesOfCopy(copyOf(plan));
  if (!moves) return [LABELS.cantSayMoves];
  if (!moves.length) return [];
  const ended = readEndedTerm(plan.classId);
  return [
    movesSaid(moves),
    ...(ended
      ? [
          `This changes the grade for every term, including ${ended}, which has already ended. Report cards printed before today won’t match.`,
        ]
      : []),
  ];
}

export const copiedSaid = (plans: readonly CopyPlan[]): string =>
  `Copied the grading setup to ${plans.map(({ name }) => name).join(', ')}.`;
export const alreadySaid = (plans: readonly CopyPlan[]): string =>
  plans.length === 1 ? `${plans[0]?.name} already has this setup.` : LABELS.allHaveSetup;

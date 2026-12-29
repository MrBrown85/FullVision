// The classes an assessment goes to beside this one: its dates in each, what to check before it is added, and the same
// change in classes that have it already. The words are today's (teacher/assessment-copy.ts).
import { may } from '../../../data-api/access.ts';
import type { CopyPlan, Target } from '../../../data-api/classCopies.ts';
import { planCopy, readTargets, takesWork } from '../../../data-api/classCopies.ts';
import type { Fields } from '../../../data-api/check.ts';
import type { CategoryId, ClassId } from '../../../data-api/ids.ts';
import type { LinkedChange } from '../../../data-api/linkedCopies.ts';
import type { OtherClass } from '../../../data-api/otherClasses.ts';
import { readOtherClasses } from '../../../data-api/otherClasses.ts';
import type { AssessmentDraft } from './draft.ts';
import { MOVES_GRADES } from './questions.ts';
import { isWhole } from './ready.ts';
import { LABELS } from './labels.ts';

export interface ClassDates {
  readonly assigned: string;
  readonly due: string;
}

export interface ClassesDraft {
  readonly ticked: readonly ClassId[];
  /** Each class has dates of its own. */
  readonly isPerClass: boolean;
  /** By class. One not set has the assessment's. */
  readonly dates: Readonly<Record<string, ClassDates>>;
}

export const JUST_HERE: ClassesDraft = { ticked: [], isPerClass: false, dates: {} };

/** A new assessment goes where the last one made in this class went. */
export function firstClasses(classId: ClassId): ClassesDraft {
  const ticked = readTargets(classId);
  return ticked.length ? { ...JUST_HERE, ticked } : JUST_HERE;
}

/** The others that work can be added to, the same course first. */
export const classesFor = (classId: ClassId): readonly OtherClass[] =>
  readOtherClasses(classId).filter(({ id }) => may(id, 'edit'));

export function withTicked(classes: ClassesDraft, id: ClassId): ClassesDraft {
  const isOn = classes.ticked.includes(id);
  return { ...classes, ticked: isOn ? classes.ticked.filter(each => each !== id) : [...classes.ticked, id] };
}

/** A class's dates: its own, or the assessment's. */
export function datesIn({ classes, assigned, due }: AssessmentDraft, id: ClassId): ClassDates {
  const own = classes.isPerClass ? classes.dates[id] : undefined;
  return { assigned: own?.assigned || assigned, due: own ? own.due : due };
}

export const withDates = (draft: AssessmentDraft, id: ClassId, change: Partial<ClassDates>): ClassesDraft => ({
  ...draft.classes,
  dates: { ...draft.classes.dates, [id]: { ...datesIn(draft, id), ...change } },
});

/** Where a save gives it, and when. `today` is for one with no Date Assigned. */
export const targetsOf = (draft: AssessmentDraft, today: string): readonly Target[] =>
  draft.classes.ticked.map(classId => {
    const { assigned, due } = datesIn(draft, classId);
    return { classId, assigned: assigned || today, due };
  });

function listed(names: readonly string[]): string {
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] ?? '');
}

/** Under the chips, for work already in other classes. */
export const alreadyIn = (names: readonly string[]): string =>
  names.length ? `Already in ${listed(names)}. Saving offers to update those copies too.` : '';

export interface Planned {
  readonly plans: readonly CopyPlan[];
  /** Why it isn't added to some. '' for nothing to say. */
  readonly refused: string;
}

const nameSeenFrom = (from: ClassId, id: ClassId): string =>
  readOtherClasses(from).find(each => each.id === id)?.name ?? '';

/** The classes it could not be added to. '' for none. */
export function notAddedWords(from: ClassId, targets: readonly Target[]): string {
  const names = targets.map(({ classId }) => nameSeenFrom(from, classId));
  return names.length ? `Not added to ${listed(names)}. Check your internet connection, then try again.` : '';
}

/** What adding it to each class would do, once their work is here. */
export function plansFor(from: ClassId, piece: Fields, targets: readonly Target[]): Planned {
  const here = targets.filter(({ classId }) => isWhole(classId));
  const taken = here.filter(({ classId }) => takesWork(classId, piece));
  const names = here.filter(target => !taken.includes(target)).map(({ classId }) => nameSeenFrom(from, classId));
  const unread = targets.filter(target => !here.includes(target));
  const words = [
    names.length ? `Not added to ${listed(names)}: DIBELS is only for ELA and Social Studies 8 classes.` : '',
    notAddedWords(from, unread),
  ];
  return { plans: taken.map(target => planCopy(from, piece, target)), refused: words.filter(Boolean).join(' ') };
}

/** The other class has its categories, and none by the name. */
export const mustPickCategory = ({ categories, categoryId }: CopyPlan): boolean => categories.length > 0 && !categoryId;

/** What a teacher should know before it is added. */
export function planNotes(plan: CopyPlan): readonly string[] {
  const { dropped, className, rubricCopied, moduleLost } = plan;
  const which = dropped.length === 1 ? 'This competency isn’t' : 'These competencies aren’t';
  return [
    ...(dropped.length ? [`${which} in ${className} and will be left off: ${dropped.join(', ')}.`] : []),
    ...(rubricCopied ? [`The rubric “${rubricCopied}” will be copied into ${className}.`] : []),
    ...(moduleLost ? [`${className} has no module named “${moduleLost}”, so it goes in No Module.`] : []),
    ...(plan.losesTeams ? [LABELS.losesTeams] : []),
  ];
}

/** A lost module, or pairs and groups, are said in the window but don't open it, as today. */
export const needsCheck = (plan: CopyPlan): boolean =>
  mustPickCategory(plan) || plan.dropped.length > 0 || Boolean(plan.rubricCopied);

export const addWords = (plans: readonly CopyPlan[]): string =>
  `Add to ${plans.length === 1 ? (plans[0]?.className ?? '') : `${plans.length} Classes`}`;

export const withCategory = (plan: CopyPlan, categoryId: CategoryId | null): CopyPlan => ({ ...plan, categoryId });

export const addedWords = (plans: readonly CopyPlan[], refused: string): string =>
  [plans.length ? `Added to ${listed(plans.map(({ className }) => className))}.` : '', refused]
    .filter(Boolean)
    .join(' ');

export const updateQuestion = (changes: readonly LinkedChange[]): string =>
  `This assessment is also in ${listed(changes.map(({ copy }) => copy.className))}. Make the same change there?`;

/** Under a class's changes. */
export const updateNotes = ({ keeps, moves }: LinkedChange): readonly string[] => [
  ...(keeps.length ? [`Its own ${listed(keeps)} stays as it is.`] : []),
  ...(moves.length ? [MOVES_GRADES] : []),
];

export const updatedWords = (changes: readonly LinkedChange[]): string =>
  changes.length ? `Updated in ${listed(changes.map(({ copy }) => copy.className))}.` : '';

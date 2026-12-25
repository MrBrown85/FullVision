// What Course Percentage and Points and Proficiency say, and what Save asks.
import type { ClassId } from '../../../data-api/ids.ts';
import type { CategoryMode, CategoryNotice, WeightedCategory } from '../../../data-api/percentSetup.ts';
import { movesOfPercent, readEndedTerm } from '../../../data-api/percentSetup.ts';
import { LABELS } from './labels.ts';
import type { SettingsQuestion } from './moves.ts';
import { movesSaid } from './moves.ts';
import type { PercentDraft } from './percentDraft.ts';
import { categoriesProblem, changeOf, totalOf } from './percentDraft.ts';
import { movedOf, percentText } from './scale.ts';

export const MODES: readonly { readonly id: CategoryMode; readonly name: string }[] = [
  { id: 'points', name: 'Total Points' },
  { id: 'percent', name: 'Average of Percentages' },
];
export const modeName = (mode: CategoryMode): string => MODES.find(({ id }) => id === mode)?.name ?? '';

export const ROUNDINGS = [
  { id: 'whole', name: 'Whole Number (86%)' },
  { id: 'decimal', name: 'One Decimal (85.9%)' },
] as const;

/** "Total: 90 / 100% (weights must total 100)" */
export function totalSaid(draft: PercentDraft): string {
  const problem = categoriesProblem(draft);
  return `Total: ${totalOf(draft.categories)} / 100%${problem && ` (${problem})`}`;
}

/** "3 assessments have no category, so they don’t count toward the letter grade." */
export const uncategorizedSaid = (count: number): string =>
  count === 1
    ? '1 assessment has no category, so it doesn’t count toward the letter grade.'
    : `${count} assessments have no category, so they don’t count toward the letter grade.`;

export const movingSaid = (count: number, name: string): string =>
  `Move ${count} ${count === 1 ? 'assessment' : 'assessments'} in ${name || 'this category'} to`;

export const askDeleteOnly = (count: number): SettingsQuestion => ({
  title: 'Delete Category',
  words: [
    `${count} ${count === 1 ? 'assessment' : 'assessments'} will have no category. The course % will count all work by total points, so it can change.`,
  ],
  yes: 'Delete',
});

export const typedLine = ({ name, weight, mode }: WeightedCategory): string =>
  `${name || LABELS.unnamed} · ${percentText(weight)}% · ${modeName(mode)}`;

export function noticeSaid({ kind, from, isRestCopied }: CategoryNotice): string {
  if (kind === 'changed') return LABELS.categoriesChanged;
  if (kind === 'kept') return LABELS.categoriesKept;
  const why =
    kind === 'copied'
      ? 'they changed on another device first. These are the current ones.'
      : 'there was no connection.';
  const rest = isRestCopied ? ' Everything else was copied.' : '';
  return `The categories were not copied from ${from || 'the other class'}: ${why}${rest}`;
}

/** The five rules under the categories, one with this class's own figure. */
export const percentRules = (proficientCounts: number): readonly string[] => [
  'With no categories, the % is total points earned out of total points possible.',
  'A category with no marked work for a student is left out, and the other categories share its weight.',
  'A category set to Average of Percentages turns each assessment into a percent first, so each counts the same however many points it has.',
  `Proficiency work counts as the percent set under Counts As in Points and Proficiency. Proficient counts as ${percentText(proficientCounts)}% now.`,
  'The letter comes from the % as shown. Shown as a whole number, 85.5% becomes 86% and an A. Shown to one decimal, 85.94% stays 85.9% and a B.',
];

/** Asked before changes not saved are left. The other button is `LABELS.keepEditing`. */
export const askDiscard = (): SettingsQuestion => ({
  title: LABELS.discardTitle,
  words: [LABELS.discardWords],
  yes: LABELS.discard,
});

const isModeChanged = ({ saved, categories }: PercentDraft): boolean =>
  categories.some(({ id, mode }) => saved.categories.some(was => was.id === id && was.mode !== mode));

/** What Save asks when a grade would change, and only then: what moved, whose grades, and the term that has ended. */
export function askPercent(classId: ClassId, draft: PercentDraft): SettingsQuestion | null {
  const change = changeOf(draft);
  const moves = movesOfPercent(classId, change);
  if (moves && !moves.length) return null;
  const ended = readEndedTerm(classId);
  const words = [
    ...movedOf(draft.saved.scale, draft.scale).map(({ line }) => line),
    moves ? movesSaid(moves) : LABELS.cantSayMoves,
    ...(ended
      ? [
          `This changes the grade for every term, including ${ended}, which has already ended. Report cards printed before today won’t match.`,
        ]
      : []),
  ];
  return { title: LABELS.changeCoursePercent, words, yes: ended && isModeChanged(draft) ? LABELS.change : LABELS.save };
}

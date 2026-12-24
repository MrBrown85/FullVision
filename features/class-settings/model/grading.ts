// The Grading tab's first half: how the class shows a grade, and how a competency's proficiency comes from its scores.
import { kept } from '../../../data-api/changes.ts';
import type { GradingStyle } from '../../../data-api/classes.ts';
import type { GradeCount, GradingSetup, LevelOrder, Method, SetupChange } from '../../../data-api/gradingSetup.ts';
import { countSetup, methodExample, readGradingSetup } from '../../../data-api/gradingSetup.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { LABELS } from './labels.ts';
import type { SettingsQuestion } from './moves.ts';

export interface StyleCard {
  readonly id: GradingStyle;
  readonly name: string;
  readonly about: string;
  readonly sample: string;
}
export const STYLES: readonly StyleCard[] = [
  { id: 'proficiency', name: 'Proficiency', about: 'Emerging to Extending, out of 4', sample: 'Proficient' },
  { id: 'letter', name: 'Letter', about: 'Letter grade and %', sample: 'B 82%' },
  { id: 'both', name: 'Both', about: 'Proficiency day to day, letter and % on reports', sample: 'Proficient · B 82%' },
];

export const LEVEL_ORDERS: readonly { readonly id: LevelOrder; readonly name: string }[] = [
  { id: 'asc', name: 'Emerging First' },
  { id: 'desc', name: 'Extending First' },
];

interface MethodWords {
  readonly id: Method;
  readonly name: string;
  readonly about: string;
}
export const METHODS: readonly MethodWords[] = [
  { id: 'mostRecent', name: 'Most Recent Score', about: 'Only the latest score counts.' },
  { id: 'highest', name: 'Highest Score', about: 'The best score counts.' },
  { id: 'decayingAvg', name: 'Decaying Average', about: 'Every score counts; newer ones count more.' },
  { id: 'average', name: 'Mean', about: 'Every score counts the same.' },
  { id: 'median', name: 'Median', about: 'The middle score.' },
  { id: 'mode', name: 'Mode', about: 'The score that comes up most.' },
];
const RULES: Readonly<Record<Exclude<Method, 'decayingAvg'>, string>> = {
  mostRecent: 'The score with the latest date counts. Earlier scores are ignored.',
  highest: 'The highest score counts, whenever it was earned.',
  average: 'Add the scores and divide by how many there are. An assessment with a higher weight counts more.',
  median:
    'Sort the scores and take the middle one. With an even number of scores, take the halfway point between the two middle scores.',
  mode: 'The proficiency that comes up most, counted by whole level, so 3+ and 3 both count as 3. A tie goes to the most recent of the tied scores, keeping its + or −.',
};
/** What a method's example is worked out from, the oldest first. */
const EXAMPLE = [1, 2, 2, 3, 4];
const LIMITS = [3, 5];

export const methodName = (method: Method): string => METHODS.find(({ id }) => id === method)?.name ?? '';

/** The method in words. `newer` follows the slider as it moves. */
export const methodRule = (method: Method, newer: number): string =>
  method === 'decayingAvg'
    ? `Start with the oldest score. Each newer score moves the average: new average = old average × ${100 - newer}% + new score × ${newer}%.`
    : RULES[method];

interface MethodLine extends MethodWords {
  /** What it makes of the example's scores: "2.4". */
  readonly makes: string;
}

interface LimitChoice {
  /** 'all', or how many. */
  readonly id: string;
  readonly name: string;
}

export interface GradingTab extends GradingSetup {
  readonly methods: readonly MethodLine[];
  readonly examples: string;
  readonly methodNote: string;
  readonly ruleTitle: string;
  readonly limitNote: string;
  readonly limits: readonly LimitChoice[];
  readonly limitHint: string;
  readonly coursesHint: string;
}

function coursesHint({ courses, areCoursesEqual }: GradingSetup): string {
  if (!areCoursesEqual) return 'A course with more competencies or folders counts for more in the overall.';
  return courses.length === 2
    ? `${courses.join(' and ')} each make up half of the overall.`
    : `Each of the ${courses.length} courses makes up an equal share of the overall.`;
}

export const readGradingTab = kept((classId: ClassId): GradingTab => {
  const setup = readGradingSetup(classId);
  const { method, newer, recent } = setup;
  const isLatest = method === 'mostRecent';
  const counts = recent && recent < EXAMPLE.length ? ` (the last ${recent} count)` : '';
  // A limit saved elsewhere that isn't listed still shows.
  const limits = recent && !LIMITS.includes(recent) ? [...LIMITS, recent] : LIMITS;
  return {
    ...setup,
    methods: METHODS.map(each => ({ ...each, makes: methodExample(EXAMPLE, each.id, newer, recent) })),
    examples: `Example scores, oldest first: ${EXAMPLE.join(', ')}${counts}`,
    methodNote: setup.style === 'letter' ? LABELS.letterMethodNote : '',
    ruleTitle: `Exactly How ${methodName(method)} Works`,
    limitNote: recent && !isLatest ? `Only the most recent ${recent} scores count.` : '',
    limits: [
      { id: 'all', name: LABELS.allScores },
      ...limits.map(limit => ({ id: String(limit), name: `${limit} Scores` })),
    ],
    limitHint: isLatest ? LABELS.limitNotUsed : LABELS.limitHint,
    coursesHint: coursesHint(setup),
  };
});

/** "This changes the overall proficiency for 4 of your 27 students. For example, …" */
export function countSaid({ changed, total, example, isLetter }: GradeCount): readonly string[] {
  const what = isLetter ? 'competency proficiency' : 'overall proficiency';
  return [
    `This changes the ${what} for ${changed} of your ${total} students.`,
    ...(example ? [`For example, ${example.name} goes from ${example.before} to ${example.after}.`] : []),
    ...(isLetter ? ['It does not change the %.'] : []),
    'Marks you’ve already copied into MyEd won’t change there.',
  ];
}

/** Null when no student's grade would change: it saves at once. */
export const countQuestion = (title: string, yes: string, count: GradeCount, more = ''): SettingsQuestion | null =>
  count.changed ? { title, yes, words: [...countSaid(count), ...(more ? [more] : [])] } : null;

/** What to ask before a choice of the tab is saved. */
export function askSetup(classId: ClassId, change: SetupChange): SettingsQuestion | null {
  const count = countSetup(classId, change);
  if ('method' in change)
    return countQuestion(`Change Calculation Method to ${methodName(change.method)}?`, LABELS.changeMethod, count);
  if ('newer' in change) return countQuestion(`Count Newer Work ${change.newer}%?`, LABELS.change, count);
  if ('recent' in change) {
    const title = change.recent ? `Count Only the Most Recent ${change.recent} Scores?` : 'Count All Scores?';
    return countQuestion(title, LABELS.change, count);
  }
  const title = change.areCoursesEqual ? 'Count Each Course Equally?' : 'Count Courses by Their Competencies?';
  return countQuestion(title, LABELS.change, count, LABELS.sentStays);
}

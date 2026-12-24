// One card of the Assignments page: its chips, its dates, its counts, and what an open one says. The words are today's
// (teacher/assign-dibels.ts, assign-form-tips.ts, assign-draft.ts).
import type { Assignment } from '../../../data-api/classAssignments.ts';
import { NEEDS_CATEGORY, shortDay } from '../../../data-api/classAssignments.ts';
import { rowKeyOf } from '../../../data-api/changes.ts';
import type { AssessmentId, CategoryId, StudentId } from '../../../data-api/ids.ts';
import type { CopyThere } from '../../../data-api/otherClasses.ts';
import type { ShowLists } from '../../../data-api/showLists.ts';
import type { WorkShow } from './asked.ts';
import { LABELS } from './labels.ts';

const SHOWS = ['submitted', 'toGrade', 'toReturn', 'notIn'] as const;

/** Something a card says of its work in a word or two, with what that means for a tip. */
export interface WorkChip {
  readonly look:
    | 'category'
    | 'needs'
    | 'outline'
    | 'rubric'
    | 'core'
    | 'blue'
    | 'draft'
    | 'missing'
    | 'toGrade'
    | 'toReturn'
    | 'plain';
  readonly name: string;
  /** The tip's first line, where it is not the chip's own name. */
  readonly about: string;
  readonly tip: string;
  /** What one with a tip is called to a screen reader: its name, what that is where it says more, and the tip. */
  readonly spoken: string;
  /** What an open card says of it, where a tip can't be reached. '' where its name says enough. */
  readonly means: string;
  /** Its own colours, '' for its look's. */
  readonly fill: string;
  readonly words: string;
  readonly edge: string;
}

export interface WorkCard {
  readonly id: AssessmentId;
  /** The card's own name in the list, which stays when the server names new work (`rowKeyOf`). */
  readonly key: string;
  readonly title: string;
  readonly isDraft: boolean;
  readonly isOpen: boolean;
  readonly chips: readonly WorkChip[];
  /** "Oct 10 → Oct 17": assigned, then due, with the year in another school year. */
  readonly dates: string;
  readonly counts: readonly WorkChip[];
  /** What an open card says: its description, or what a Draft is. */
  readonly body: string;
  /** What an open card's chips mean, in one run of text in the chips' order, but for those whose name says enough. */
  readonly means: string;
  /** What its category's pill filters the list to. Null where a press on it only opens the card. */
  readonly categoryId: CategoryId | null;
  /** The same work in the teacher's other classes. */
  readonly copies: readonly CopyThere[];
  /** The students an open card is for, while Show keeps some out. Null for everyone it was given to. */
  readonly students: readonly StudentId[] | null;
  /** Work waits to be graded, so an open card offers to start. Never with one student picked. */
  readonly mayGradeWork: boolean;
  /** Whose. */
  readonly toGrade: readonly StudentId[];
  /** "24 Min" of recordings still to listen to. '' for none. */
  readonly listening: string;
  /** "3 Groups Asking". '' for none. */
  readonly asking: string;
  /** The choices of Show's that would keep it on the page, to dim it while the pointer rests on another. */
  readonly fits: readonly WorkShow[];
}

/** What a card is made from besides its work. */
export interface CardMakes {
  readonly today: string;
  readonly studentsHavePage: boolean;
  readonly isOpen: boolean;
  /** Counted over the students on the page. Null in a class with nothing to grade or return. */
  readonly lists: ShowLists | null;
  /** Everyone, or the one picked. */
  readonly isOneStudent: boolean;
  readonly copies: readonly CopyThere[];
  readonly students: readonly StudentId[] | null;
  /** Minutes of recordings to grade. Null for work that takes none. */
  readonly minutes: number | null;
  /** How many groups wait for an OK. */
  readonly asking: number;
}

const chip = (look: WorkChip['look'], name: string, tip = '', more: Partial<WorkChip> = {}): WorkChip => ({
  look,
  name,
  about: name,
  tip,
  spoken: tip && `${[name, more.about].filter(Boolean).join(', ')}: ${tip}`,
  means: '',
  fill: '',
  words: '',
  edge: '',
  ...more,
});

export const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

function categoryChip({ category }: Assignment): WorkChip {
  if (!category) return chip('needs', NEEDS_CATEGORY.name, NEEDS_CATEGORY.tip, { means: NEEDS_CATEGORY.tip });
  const { name, weight, fill, words } = category;
  const worth = weight ? `Category worth ${weight}% of the course grade.` : LABELS.noWeightTip;
  const none = category.isGone ? LABELS.goneCategoryTip : LABELS.noCategoryTip;
  const tip = weight === null ? none : worth;
  return chip('category', name, tip, { fill, words, means: tip === LABELS.noCategoryTip ? '' : tip });
}

/** How it is scored, unless its rubric's chip already says so. */
function scoringChip({ scoring, points, rubric }: Assignment): readonly WorkChip[] {
  if (scoring === 'points') return [chip('outline', `${points} Points`, LABELS.pointsTip)];
  if (scoring === 'complete') return [chip('outline', LABELS.complete, LABELS.completeTip)];
  if (scoring === 'dibels') return [chip('outline', LABELS.dibels, LABELS.dibelsTip, { means: LABELS.dibelsTip })];
  return rubric === null ? [chip('outline', LABELS.competencies, LABELS.competenciesTip)] : [];
}

/** Draft, or on assigned work whose day hasn't come, "Students See It Nov 20". */
function seenChip({ isDraft, assigned }: Assignment, { today, studentsHavePage }: CardMakes): readonly WorkChip[] {
  if (isDraft) return [chip('draft', LABELS.draft, LABELS.draftTip)];
  return assigned > today && studentsHavePage ? [chip('blue', `Students See It ${shortDay(assigned, today)}`)] : [];
}

function chipsOf(work: Assignment, makes: CardMakes): readonly WorkChip[] {
  const { rubric, factor, factorTimes } = work;
  const counts = `Counts ${factorTimes} times as much as work at Factor 1×.`;
  return [
    categoryChip(work),
    ...(rubric === null ? [] : [chip('rubric', rubric, LABELS.rubricTip)]),
    ...scoringChip(work),
    ...(factor ? [chip('outline', `Factor ${factor}`, counts, { means: counts })] : []),
    ...work.coreCompetencies.map(({ code, name, colour, words }) =>
      chip('core', code, LABELS.coreCompetency, { about: name, edge: colour, words, means: `${code}:\u00a0${name}` }),
    ),
    ...(work.together ? [chip('blue', work.together === 'pair' ? 'Pair' : 'Group')] : []),
    ...(makes.minutes === null ? [] : [chip('blue', LABELS.recordings)]),
    ...seenChip(work, makes),
  ];
}

/** One run of text: a space after a sentence, a dot after anything else. No line of it starts with the dot, nor ends
    between a code and its name. */
const meaningOf = (chips: readonly WorkChip[]): string =>
  chips
    .map(({ means }) => means)
    .filter(Boolean)
    .join('\u00a0· ')
    .replaceAll('.\u00a0· ', '. ');

/** Missing is the whole class's. With one student picked, what is to grade and to return is theirs alone. */
function countsOf({ counts }: Assignment, { lists, isOneStudent }: CardMakes): readonly WorkChip[] {
  const { missing } = counts;
  const own = isOneStudent && lists ? { toGrade: lists.toGradeCount, toReturn: lists.toReturn.length } : counts;
  const returned = isOneStudent ? 0 : counts.returned;
  return [
    missing && chip('missing', `${missing} Missing`, `${plural(missing, 'student', 'students')} labelled Missing`),
    own.toGrade && chip('toGrade', `${own.toGrade} To Grade`),
    own.toReturn && chip('toReturn', `${own.toReturn} To Return`),
    returned && chip('plain', `${returned} Returned`),
  ].filter(each => each !== 0);
}

/** An open Draft has no grading: it says why, and from when students would see it. */
function bodyOf({ isDraft, description, assigned }: Assignment, today: string): string {
  if (!isDraft) return description;
  const when = assigned > today ? ` Once assigned, students see it from ${shortDay(assigned, today)}.` : '';
  return LABELS.draftBody + when;
}

export function toCard(work: Assignment, makes: CardMakes): WorkCard {
  const { isOpen, today, isOneStudent, lists } = makes;
  const chips = chipsOf(work, makes);
  return {
    id: work.id,
    key: rowKeyOf(work.id),
    title: work.title,
    isDraft: work.isDraft,
    isOpen,
    chips,
    dates: [work.assigned, work.due]
      .filter(Boolean)
      .map(day => shortDay(day, today))
      .join(' → '),
    counts: countsOf(work, makes),
    body: isOpen ? bodyOf(work, today) : '',
    means: isOpen ? meaningOf(chips) : '',
    categoryId: work.category ? work.categoryId : null,
    copies: makes.copies,
    students: makes.students,
    mayGradeWork: !isOneStudent && (lists?.toGradeCount ?? 0) > 0,
    toGrade: lists?.toGrade ?? [],
    listening: makes.minutes ? `${makes.minutes} Min` : '',
    asking: makes.asking ? `${plural(makes.asking, 'Group', 'Groups')} Asking` : '',
    fits: SHOWS.filter(show => (lists?.[show].length ?? 0) > 0),
  };
}

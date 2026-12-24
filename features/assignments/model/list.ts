// The Assignments page's list: the class's assessments in the teacher's order, in their module folders, and what each
// card says. The words are today's (teacher/assign-dibels.ts, assign-form-tips.ts, assign-draft.ts).
import type { Assignment } from '../../../data-api/classAssignments.ts';
import {
  NEEDS_CATEGORY,
  readAssignments,
  readClosedModules,
  readStudentsHavePage,
  shortDay,
} from '../../../data-api/classAssignments.ts';
import { kept, rowKeyOf } from '../../../data-api/changes.ts';
import type { ClassState } from '../../../data-api/classes.ts';
import { readClassState } from '../../../data-api/classes.ts';
import { readToday } from '../../../data-api/classObservations.ts';
import type { Module } from '../../../data-api/competencies.ts';
import { readModules } from '../../../data-api/competencies.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { assessmentIdNow } from '../../../data-api/ids.ts';
import { LABELS } from './labels.ts';

/** The class as it is now. */
export interface WorkListed {
  readonly state: ClassState;
  readonly assignments: readonly Assignment[];
  readonly modules: readonly Module[];
  /** The folders left closed, with the teacher's settings (`readClosedModules`). */
  readonly closed: readonly string[];
  /** "2026-10-16", where the class is. */
  readonly today: string;
  readonly studentsHavePage: boolean;
}

/** What the teacher has opened on this visit. */
export interface WorkAsked {
  readonly open: readonly AssessmentId[];
  /** Ungrouped Assignments, pressed with nothing in it. */
  readonly isUngroupedShown: boolean;
}

export const NOTHING_ASKED: WorkAsked = { open: [], isUngroupedShown: false };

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
}

/** The key of the folder for work in no module. */
export const UNGROUPED = '__none__';

export interface WorkFolder {
  readonly key: string;
  readonly name: string;
  /** '' for Ungrouped Assignments, which is a plain heading. */
  readonly colour: string;
  /** "3 Assignments". '' until the class is known to have none. */
  readonly count: string;
  readonly isOpen: boolean;
  readonly cards: readonly WorkCard[];
  /** What an open folder with no work says. '' until the class is known to have none. */
  readonly hint: string;
}

interface NoWork {
  readonly title: string;
  readonly hint: string;
  readonly canTryAgain: boolean;
}

export interface WorkList {
  /** Above everything else. Null when there are assessments, and while they are on their way. */
  readonly empty: NoWork | null;
  /** None in a class with no modules: its cards are `loose`. */
  readonly folders: readonly WorkFolder[];
  readonly loose: readonly WorkCard[];
  /** The class is known to have none, so the page offers to make the first. */
  readonly hasNone: boolean;
  /** Not while the page says the class didn't load. */
  readonly mayMake: boolean;
  /** A quiz is for students with a page to take it on. */
  readonly mayMakeQuiz: boolean;
}

const FAILED: NoWork = {
  title: 'Assignments Didn’t Load',
  hint: 'Check your internet connection, then try again. Nothing you saved is lost.',
  canTryAgain: true,
};
const NONE: NoWork = {
  title: 'No Assessments Yet',
  hint: 'Create your first assessment to start grading.',
  canTryAgain: false,
};
const CHECKING: NoWork = { title: LABELS.checking, hint: '', canTryAgain: false };
const EMPTY = { failed: FAILED, offline: NONE, here: NONE, unchecked: CHECKING, coming: null };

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

const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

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
function seenChip({ isDraft, assigned }: Assignment, { today, studentsHavePage }: WorkListed): readonly WorkChip[] {
  if (isDraft) return [chip('draft', LABELS.draft, LABELS.draftTip)];
  return assigned > today && studentsHavePage ? [chip('blue', `Students See It ${shortDay(assigned, today)}`)] : [];
}

function chipsOf(work: Assignment, listed: WorkListed): readonly WorkChip[] {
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
    ...seenChip(work, listed),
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

function countsOf({ counts }: Assignment): readonly WorkChip[] {
  const { missing, toGrade, toReturn, returned } = counts;
  return [
    missing && chip('missing', `${missing} Missing`, `${plural(missing, 'student', 'students')} labelled Missing`),
    toGrade && chip('toGrade', `${toGrade} To Grade`),
    toReturn && chip('toReturn', `${toReturn} To Return`),
    returned && chip('plain', `${returned} Returned`),
  ].filter(each => each !== 0);
}

/** An open Draft has no grading: it says why, and from when students would see it. */
function bodyOf({ isDraft, description, assigned }: Assignment, today: string): string {
  if (!isDraft) return description;
  const when = assigned > today ? ` Once assigned, students see it from ${shortDay(assigned, today)}.` : '';
  return LABELS.draftBody + when;
}

function toCard(work: Assignment, listed: WorkListed, asked: WorkAsked): WorkCard {
  const isOpen = asked.open.some(id => assessmentIdNow(id) === work.id);
  const chips = chipsOf(work, listed);
  return {
    id: work.id,
    key: rowKeyOf(work.id),
    title: work.title,
    isDraft: work.isDraft,
    isOpen,
    chips,
    dates: [work.assigned, work.due]
      .filter(Boolean)
      .map(day => shortDay(day, listed.today))
      .join(' → '),
    counts: countsOf(work),
    body: isOpen ? bodyOf(work, listed.today) : '',
    means: isOpen ? meaningOf(chips) : '',
  };
}

/** A folder shows itself open while a card in it is open. Ungrouped with no work is a heading until it is pressed. */
function toFolder(
  { id: key, name, colour }: { readonly id: string; readonly name: string; readonly colour: string },
  cards: readonly WorkCard[],
  { closed, state }: WorkListed,
  { isUngroupedShown }: WorkAsked,
): WorkFolder {
  const none = key === UNGROUPED ? LABELS.noUngrouped : LABELS.emptyModule;
  const isOpenAsLeft = key === UNGROUPED && !cards.length ? isUngroupedShown : !closed.includes(key);
  const isKnown = cards.length > 0 || EMPTY[state] === NONE;
  return {
    key,
    name,
    colour,
    count: isKnown ? plural(cards.length, 'Assignment', 'Assignments') : '',
    isOpen: isOpenAsLeft || cards.some(card => card.isOpen),
    cards,
    hint: isKnown && !cards.length ? none : '',
  };
}

export function listOf(listed: WorkListed, asked: WorkAsked): WorkList {
  const { assignments, modules, studentsHavePage: mayMakeQuiz } = listed;
  const cards = assignments.map(work => ({ in: work.moduleId, card: toCard(work, listed, asked) }));
  const empty = assignments.length ? null : EMPTY[listed.state];
  const offers = { hasNone: empty === NONE, mayMake: empty !== FAILED, mayMakeQuiz };
  if (!modules.length) return { empty, folders: [], loose: cards.map(({ card }) => card), ...offers };
  const known = new Set<string>(modules.map(({ id }) => id));
  const inFolder = (key: string) =>
    cards
      .filter(each => (each.in !== null && known.has(each.in) ? each.in : UNGROUPED) === key)
      .map(({ card }) => card);
  return {
    empty,
    folders: [...modules, { id: UNGROUPED, name: LABELS.ungrouped, colour: '' }].map(module =>
      toFolder(module, inFolder(module.id), listed, asked),
    ),
    loose: [],
    ...offers,
  };
}

/** A card's header pressed: it opens, or closes. */
export function pressCard(asked: WorkAsked, id: AssessmentId): WorkAsked {
  const others = asked.open.filter(each => assessmentIdNow(each) !== id);
  return { ...asked, open: others.length < asked.open.length ? others : [...others, id] };
}

/** A folder's header pressed: one showing open is kept closed (`keepFolderClosed`), and the cards open in it close too,
    so none holds it open. One showing closed is let open. */
export function pressFolder(asked: WorkAsked, folder: WorkFolder): WorkAsked {
  const { key, isOpen, cards } = folder;
  const isUngroupedShown = key === UNGROUPED ? !isOpen : asked.isUngroupedShown;
  return {
    open: asked.open.filter(id => !isOpen || !cards.some(card => card.id === assessmentIdNow(id))),
    isUngroupedShown,
  };
}

const listNow = kept(
  (classId: ClassId, state: ClassState, today: string, open: readonly AssessmentId[], ungrouped: string): WorkList => {
    const listed = {
      state,
      assignments: readAssignments(classId),
      modules: readModules(classId),
      closed: readClosedModules(classId),
      today,
      studentsHavePage: readStudentsHavePage(classId),
    };
    return listOf(listed, { open, isUngroupedShown: ungrouped !== '' });
  },
);

/** The whole page, for what the teacher has opened: one rule answers for it, on the web and on the Mac. */
export function readWorkList(classId: ClassId, asked: WorkAsked): WorkList {
  const ungrouped = asked.isUngroupedShown ? UNGROUPED : '';
  return listNow(classId, readClassState(classId), readToday(classId), asked.open, ungrouped);
}

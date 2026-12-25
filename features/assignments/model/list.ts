// The Assignments page's list: the class's assessments in the teacher's order, in their module folders, as searched,
// filtered and shown. One rule answers for the whole page, on the web and on the Mac.
import type { Assignment } from '../../../data-api/classAssignments.ts';
import { readAssignments, readClosedModules, readStudentsHavePage } from '../../../data-api/classAssignments.ts';
import type { Category } from '../../../data-api/assessments.ts';
import { readCategories } from '../../../data-api/assessments.ts';
import { keptAsked } from '../../../data-api/changes.ts';
import type { ClassState } from '../../../data-api/classes.ts';
import { readClassState } from '../../../data-api/classes.ts';
import { readToday } from '../../../data-api/classObservations.ts';
import type { Module } from '../../../data-api/competencies.ts';
import { readModules } from '../../../data-api/competencies.ts';
import type { AssessmentId, CategoryId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { readGroupsAsking } from '../../../data-api/groupsAsking.ts';
import { readListening } from '../../../data-api/recordings.ts';
import type { CopyThere } from '../../../data-api/otherClasses.ts';
import { readCopiesThere } from '../../../data-api/otherClasses.ts';
import { classTakesWork, readShowLists } from '../../../data-api/showLists.ts';
import { readStudents } from '../../../data-api/students.ts';
import { offersNewQuiz } from '../../../data-api/quizMaking.ts';
import type { WorkShow, WorkAsked } from './asked.ts';
import { hasFilters, isCardOpen, opensFolders, UNGROUPED } from './asked.ts';
import type { WorkCard } from './card.ts';
import { plural, toCard } from './card.ts';
import { LABELS } from './labels.ts';
import type { Lists, WorkShowBar } from './show.ts';
import { barOf, isListed, showNow, studentsShown } from './show.ts';

/** The class as it is now. */
export interface WorkListed {
  readonly state: ClassState;
  readonly assignments: readonly Assignment[];
  readonly modules: readonly Module[];
  readonly categories: readonly Category[];
  /** The folders left closed, with the teacher's settings (`readClosedModules`). */
  readonly closed: readonly string[];
  /** "2026-10-16", where the class is. */
  readonly today: string;
  readonly studentsHavePage: boolean;
  readonly takesWork: boolean;
  /** Over the students on the page: everyone, or the one picked. */
  readonly lists: Lists;
  readonly copies: Readonly<Record<AssessmentId, readonly CopyThere[]>>;
  /** Minutes of recordings to grade, for work that takes one. */
  readonly listening: Readonly<Record<string, number>>;
  /** Groups waiting for an OK. */
  readonly asking: Readonly<Record<string, number>>;
}

export interface WorkFolder {
  readonly key: string;
  readonly name: string;
  /** '' for Ungrouped Assignments, which is a plain heading. */
  readonly colour: string;
  /** "3 Assignments": those shown. '' until the class is known to have none. */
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

/** A filter that is on, for its chip. */
interface FilterOn {
  /** Null for Ungraded Only. */
  readonly categoryId: CategoryId | null;
  readonly name: string;
}

export interface WorkList {
  /** Above everything else. Null when there are assessments, and while they are on their way. */
  readonly empty: NoWork | null;
  /** The search, the filters or Show leave none of the class's assessments. */
  readonly hasNoMatch: boolean;
  /** None in a class with no modules: its cards are `loose`. */
  readonly folders: readonly WorkFolder[];
  readonly loose: readonly WorkCard[];
  /** The class is known to have none, so the page offers to make the first. */
  readonly hasNone: boolean;
  /** Not while the page says the class didn't load. */
  readonly mayMake: boolean;
  /** A quiz is for students with a page to take it on. */
  readonly mayMakeQuiz: boolean;
  /** Null when it offers nothing but All. */
  readonly show: WorkShowBar | null;
  readonly filters: readonly FilterOn[];
  /** Something hides work, so modules can't be added or moved for now. */
  readonly isNarrowed: boolean;
  readonly mayExpand: boolean;
  readonly mayCollapse: boolean;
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

/** A folder shows itself open while a card in it is open. Ungrouped with no work is a heading until it is pressed. */
function isFolderOpen(key: string, cards: readonly WorkCard[], closed: readonly string[], asked: WorkAsked): boolean {
  if (opensFolders(asked)) return !asked.closedFound.includes(key);
  const isAsLeft = key === UNGROUPED && !cards.length ? asked.isUngroupedShown : !closed.includes(key);
  return isAsLeft || cards.some(card => card.isOpen);
}

function toFolder(
  { id: key, name, colour }: { readonly id: string; readonly name: string; readonly colour: string },
  cards: readonly WorkCard[],
  { closed, state }: WorkListed,
  asked: WorkAsked,
): WorkFolder {
  const none = key === UNGROUPED ? LABELS.noUngrouped : LABELS.emptyModule;
  const isKnown = cards.length > 0 || EMPTY[state] === NONE;
  return {
    key,
    name,
    colour,
    count: isKnown ? plural(cards.length, 'Assignment', 'Assignments') : '',
    isOpen: isFolderOpen(key, cards, closed, asked),
    cards,
    hint: isKnown && !cards.length ? none : '',
  };
}

/** What Search and Filter leave. */
export function matching(assignments: readonly Assignment[], asked: WorkAsked): readonly Assignment[] {
  const sought = asked.search.trim().toLowerCase();
  return assignments.filter(
    ({ seek, categoryId, isUngraded }) =>
      seek.includes(sought) &&
      (!asked.categories.length || (categoryId !== null && asked.categories.includes(categoryId))) &&
      (!asked.isUngradedOnly || isUngraded),
  );
}

function filtersOn({ categories }: WorkListed, asked: WorkAsked): readonly FilterOn[] {
  const chosen = categories.filter(({ id }) => asked.categories.includes(id));
  return [
    ...chosen.map(({ id, name }) => ({ categoryId: id, name })),
    ...(asked.isUngradedOnly ? [{ categoryId: null, name: LABELS.ungradedOnly }] : []),
  ];
}

const cardFor = (listed: WorkListed, asked: WorkAsked, show: WorkShow) => (work: Assignment) =>
  toCard(work, {
    today: listed.today,
    studentsHavePage: listed.studentsHavePage,
    isOpen: isCardOpen(asked, work.id),
    lists: listed.lists[work.id] ?? null,
    isOneStudent: asked.student !== null,
    copies: listed.copies[work.id] ?? [],
    minutes: listed.listening[work.id] ?? null,
    asking: listed.asking[work.id] ?? 0,
    students: studentsShown(work.id, listed.lists, show, asked),
  });

function foldersOf(
  listed: WorkListed,
  work: readonly Assignment[],
  cards: readonly WorkCard[],
  asked: WorkAsked,
  isNarrowed: boolean,
): readonly WorkFolder[] {
  const { modules } = listed;
  if (!modules.length) return [];
  const known = new Set<string>(modules.map(({ id }) => id));
  const keyOf = ({ moduleId }: Assignment) => (moduleId !== null && known.has(moduleId) ? moduleId : UNGROUPED);
  return [...modules, { id: UNGROUPED, name: LABELS.ungrouped, colour: '' }]
    .map(module =>
      toFolder(
        module,
        cards.filter((_, at) => work[at] && keyOf(work[at]) === module.id),
        listed,
        asked,
      ),
    )
    .filter(({ cards: inside }) => !isNarrowed || inside.length > 0);
}

export function listOf(listed: WorkListed, asked: WorkAsked): WorkList {
  const { assignments, modules, lists, takesWork } = listed;
  const found = matching(assignments, asked);
  const show = showNow(found, lists, asked, takesWork);
  const now = show === asked.show ? asked : { ...asked, show };
  const work = found.filter(({ id }) => isListed(id, lists, show, now));
  const cards = work.map(cardFor(listed, now, show));
  const empty = assignments.length ? null : EMPTY[listed.state];
  const isNarrowed = opensFolders(now) || show !== 'all';
  return {
    empty,
    hasNoMatch: assignments.length > 0 && !work.length,
    folders: foldersOf(listed, work, cards, now, isNarrowed),
    loose: modules.length ? [] : cards,
    hasNone: empty === NONE,
    mayMake: empty !== FAILED,
    mayMakeQuiz: listed.studentsHavePage,
    show: barOf(found, lists, show, takesWork),
    filters: hasFilters(now) ? filtersOn(listed, now) : [],
    isNarrowed,
    mayExpand: cards.some(card => !card.isOpen),
    mayCollapse: cards.some(card => card.isOpen),
  };
}

function studentsOn(classId: ClassId, student: StudentId | null): readonly StudentId[] {
  return student ? [student] : readStudents(classId, 'lastName').map(({ id }) => id);
}

export function readListed(classId: ClassId, student: StudentId | null): WorkListed {
  return {
    state: readClassState(classId),
    assignments: readAssignments(classId),
    modules: readModules(classId),
    categories: readCategories(classId),
    closed: readClosedModules(classId),
    today: readToday(classId),
    studentsHavePage: readStudentsHavePage(classId),
    takesWork: classTakesWork(classId),
    lists: readShowLists(classId, studentsOn(classId, student)),
    copies: readCopiesThere(classId),
    listening: readListening(classId),
    asking: readGroupsAsking(classId),
  };
}

/** The whole page, for what the teacher has asked of it. */
export function readWorkList(classId: ClassId, asked: WorkAsked): WorkList {
  return listNow(classId, asked);
}

const listNow = keptAsked((classId: ClassId, asked: WorkAsked): WorkList => ({
  ...listOf(readListed(classId, asked.student), asked),
  mayMakeQuiz: offersNewQuiz(classId),
}));

// What the teacher has opened, searched for, filtered by and picked on this visit to the Assignments page, and what each
// press does to it. It is all let go when the class changes or the page opens afresh.
import type { AssessmentId, CategoryId, StudentId } from '../../../data-api/ids.ts';
import { assessmentIdNow } from '../../../data-api/ids.ts';

/** submitted: work sent in, graded or not. toGrade: waiting to be graded. toReturn: with a draft. notIn: nothing sent. */
export type WorkShow = 'all' | 'submitted' | 'toGrade' | 'toReturn' | 'notIn';

/** What Show has put on the page since it was pressed, by assessment: grading takes none of it away until Show changes. */
type Listed = Readonly<Record<AssessmentId, readonly StudentId[]>>;

export interface WorkAsked {
  readonly open: readonly AssessmentId[];
  /** Ungrouped Assignments, pressed with nothing in it. */
  readonly isUngroupedShown: boolean;
  readonly search: string;
  readonly categories: readonly CategoryId[];
  readonly isUngradedOnly: boolean;
  readonly show: WorkShow;
  readonly listed: Listed;
  /** The one student every card is for. */
  readonly student: StudentId | null;
  /** They were picked with no card open, so every card is, but for those in `closed`. */
  readonly isAllOpen: boolean;
  readonly closed: readonly AssessmentId[];
  /** Folders closed while a search or a filter shows them open. It is for now: what is kept of them stays. */
  readonly closedFound: readonly string[];
  /** Rubric work graded by its competencies for now. */
  readonly byCompetency: readonly AssessmentId[];
}

export const NOTHING_ASKED: WorkAsked = {
  open: [],
  isUngroupedShown: false,
  search: '',
  categories: [],
  isUngradedOnly: false,
  show: 'all',
  listed: {},
  student: null,
  isAllOpen: false,
  closed: [],
  closedFound: [],
  byCompetency: [],
};

const has = (ids: readonly AssessmentId[], id: AssessmentId): boolean =>
  ids.some(each => assessmentIdNow(each) === assessmentIdNow(id));
const without = (ids: readonly AssessmentId[], id: AssessmentId): readonly AssessmentId[] =>
  ids.filter(each => assessmentIdNow(each) !== assessmentIdNow(id));

/** With one student picked while none was open, every card is open until it is closed. */
export const isCardOpen = (asked: WorkAsked, id: AssessmentId): boolean =>
  asked.student && asked.isAllOpen ? !has(asked.closed, id) : has(asked.open, id);

/** A search or a filter opens every folder with a match. Submitted, To Grade and Not In leave folders as they are. */
export const opensFolders = ({ search, categories, isUngradedOnly, show }: WorkAsked): boolean =>
  search.trim() !== '' || categories.length > 0 || isUngradedOnly || show === 'toReturn';

export const hasFilters = ({ categories, isUngradedOnly }: WorkAsked): boolean =>
  categories.length > 0 || isUngradedOnly;

/** Once nothing opens the folders, each goes back to how it was left. */
const settled = (asked: WorkAsked): WorkAsked => (opensFolders(asked) ? asked : { ...asked, closedFound: [] });

/** A card's header pressed: it opens, or closes. */
export function pressCard(asked: WorkAsked, id: AssessmentId): WorkAsked {
  const isOpen = isCardOpen(asked, id);
  if (asked.student && asked.isAllOpen)
    return { ...asked, closed: isOpen ? [...asked.closed, id] : without(asked.closed, id) };
  return { ...asked, open: isOpen ? without(asked.open, id) : [...asked.open, id] };
}

/** Opens a card, and leaves it open if it is. */
export const openCard = (asked: WorkAsked, id: AssessmentId): WorkAsked =>
  isCardOpen(asked, id) ? asked : pressCard(asked, id);

/** Expand All, over the cards on the page, and Collapse All with none. */
export const openOnly = (asked: WorkAsked, open: readonly AssessmentId[]): WorkAsked => ({
  ...asked,
  open,
  isAllOpen: false,
  closed: [],
});

/** A folder's header pressed: one showing open closes, and the cards open in it close too, so none holds it open. One
    showing closed opens. */
export function pressFolder(asked: WorkAsked, folder: PressedFolder): WorkAsked {
  const { key, isOpen, cards } = folder;
  if (opensFolders(asked)) {
    const others = asked.closedFound.filter(each => each !== key);
    return { ...asked, closedFound: isOpen ? [...others, key] : others };
  }
  const inside = cards.map(({ id }) => id);
  const closing = isOpen ? inside.filter(id => isCardOpen(asked, id)) : [];
  const isUngroupedShown = key === UNGROUPED ? !isOpen : asked.isUngroupedShown;
  return closing.reduce(pressCard, { ...asked, isUngroupedShown });
}

/** The key of the folder for work in no module. */
export const UNGROUPED = '__none__';

interface PressedFolder {
  readonly key: string;
  readonly isOpen: boolean;
  readonly cards: readonly PressedCard[];
}
interface PressedCard {
  readonly id: AssessmentId;
}

export const searchFor = (asked: WorkAsked, search: string): WorkAsked => settled({ ...asked, search });

export function pressCategory(asked: WorkAsked, id: CategoryId): WorkAsked {
  const others = asked.categories.filter(each => each !== id);
  return settled({ ...asked, categories: others.length < asked.categories.length ? others : [...others, id] });
}

export const pressUngraded = (asked: WorkAsked): WorkAsked =>
  settled({ ...asked, isUngradedOnly: !asked.isUngradedOnly });

/** Clear Filters leaves Search where it is. */
export const clearFilters = (asked: WorkAsked): WorkAsked =>
  settled({ ...asked, categories: [], isUngradedOnly: false });

/** Everything that hides work: the link under No Matching Assessments. */
export const clearAll = (asked: WorkAsked): WorkAsked =>
  settled({ ...clearFilters(asked), search: '', show: 'all', listed: {} });

/** The lit choice pressed again lets go, as All does. */
export const pressShow = (asked: WorkAsked, show: WorkShow): WorkAsked =>
  settled({ ...asked, show: show === asked.show ? 'all' : show, listed: {} });

/** A student picked in the class list, or null for the whole class again. Cards already open stay open. */
export function pickStudent(asked: WorkAsked, student: StudentId | null): WorkAsked {
  if (student === asked.student) return asked;
  if (!student) return { ...asked, student, isAllOpen: false, closed: [], listed: {} };
  const isAllOpen = asked.student ? asked.isAllOpen : asked.open.length === 0;
  return { ...asked, student, isAllOpen, listed: {} };
}

/** Grade by Competencies, or by its rubric again. */
export const pressByCompetency = (asked: WorkAsked, id: AssessmentId): WorkAsked => ({
  ...asked,
  byCompetency: has(asked.byCompetency, id) ? without(asked.byCompetency, id) : [...asked.byCompetency, id],
});

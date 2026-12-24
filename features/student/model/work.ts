// The Work tab: the student's work that is in, narrowed by competency, by how far along it is and by category.
import { readCategories } from '../../../data-api/assessments.ts';
import { kept } from '../../../data-api/changes.ts';
import { readCompetencyStandings } from '../../../data-api/competencyLevels.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import type { StudentHandIn } from '../../../data-api/studentHandIns.ts';
import { readHandIns } from '../../../data-api/studentHandIns.ts';
import { LABELS } from './labels.ts';
import { counted, shortDay } from './words.ts';

/** All, or a `HandInState`. */
export type HandInShow = 'all' | 'toGrade' | 'toReturn' | 'returned';
export type WorkSort = 'new' | 'old';

export interface WorkPicks {
  /** '' for every competency, and every category. */
  readonly competency: string;
  readonly category: string;
  readonly show: HandInShow;
  readonly sort: WorkSort;
}
export const ALL_WORK: WorkPicks = { competency: '', category: '', show: 'all', sort: 'new' };

const SHOWS: readonly { readonly id: HandInShow; readonly name: string }[] = [
  { id: 'all', name: LABELS.all },
  { id: 'toGrade', name: LABELS.toGrade },
  { id: 'toReturn', name: LABELS.toReturn },
  { id: 'returned', name: LABELS.returned },
];
export const WORK_SORTS: readonly { readonly id: WorkSort; readonly name: string }[] = [
  { id: 'new', name: LABELS.newestFirst },
  { id: 'old', name: LABELS.oldestFirst },
];

interface HandInChoice {
  readonly id: string;
  readonly name: string;
}

interface HandInShowChoice {
  readonly id: HandInShow;
  readonly name: string;
  readonly count: number;
}

export interface HandInCard {
  readonly id: AssessmentId;
  readonly title: string;
  readonly day: string;
  readonly handIn: StudentHandIn;
  /** In place of a first page. '' when there is one, or some writing. */
  readonly noPage: string;
  /** "To Grade", "3+". '' for none. */
  readonly mark: string;
  /** Its colour, 0 for none. */
  readonly level: number;
  readonly isToGrade: boolean;
  readonly isDraft: boolean;
}

export interface WorkTab {
  /** What is on now: a competency or category that has gone is off. */
  readonly picks: WorkPicks;
  /** None unless the work covers more than one. */
  readonly competencies: readonly HandInChoice[];
  /** None unless it is in two or more. */
  readonly categories: readonly HandInChoice[];
  readonly shows: readonly HandInShowChoice[];
  readonly cards: readonly HandInCard[];
  /** "2 Pieces", or "1 of 2 Pieces". */
  readonly count: string;
  readonly hasWork: boolean;
}

const noPageOf = ({ pages, writing, isOnPaper, links }: StudentHandIn): string => {
  if (pages.length || writing.length) return '';
  if (isOnPaper) return LABELS.onPaper;
  return links.length ? LABELS.aLink : LABELS.noPages;
};

const cardOf = (handIn: StudentHandIn): HandInCard => {
  const isToGrade = handIn.state === 'toGrade';
  return {
    id: handIn.assessmentId,
    title: handIn.title,
    day: shortDay(handIn.day),
    handIn,
    noPage: noPageOf(handIn),
    mark: isToGrade ? LABELS.toGrade : handIn.mark,
    level: handIn.level,
    isToGrade,
    isDraft: handIn.isDraft,
  };
};

/** The class's own competencies and categories, those this work is in, when there is more than one to choose from. */
function choicesOf(classId: ClassId, studentId: StudentId, work: readonly StudentHandIn[]) {
  const [on, inside] = [
    new Set<string>(work.flatMap(({ competencyIds }) => competencyIds)),
    new Set<string>(work.flatMap(({ categoryId }) => categoryId ?? [])),
  ];
  const several = (all: readonly HandInChoice[]) => (all.length > 1 ? all.map(({ id, name }) => ({ id, name })) : []);
  return {
    competencies: several(readCompetencyStandings(classId, studentId).competencies.filter(({ id }) => on.has(id))),
    categories: several(readCategories(classId).filter(({ id }) => inside.has(id))),
  };
}

const WORK_WORDS = ['Piece', 'Pieces'] as const;

export const readWorkTab = kept(
  (
    classId: ClassId,
    studentId: StudentId,
    competency: string,
    category: string,
    show: HandInShow,
    sort: WorkSort,
  ): WorkTab => {
    const work = readHandIns(classId, studentId);
    const { competencies, categories } = choicesOf(classId, studentId, work);
    const stands = (id: string, all: readonly HandInChoice[]) => (all.some(each => each.id === id) ? id : '');
    const picks = {
      competency: stands(competency, competencies),
      category: stands(category, categories),
      show,
      sort,
    };
    const inView = work.filter(
      ({ competencyIds, categoryId }) =>
        (!picks.competency || competencyIds.some(id => id === picks.competency)) &&
        (!picks.category || categoryId === picks.category),
    );
    const shown = inView.filter(({ state }) => show === 'all' || state === show);
    const total = counted(work.length, ...WORK_WORDS);
    return {
      picks,
      competencies,
      categories,
      shows: SHOWS.map(({ id, name }) => ({
        id,
        name,
        count: id === 'all' ? inView.length : inView.filter(({ state }) => state === id).length,
      })),
      cards: (sort === 'old' ? [...shown].reverse() : shown).map(cardOf),
      count: shown.length === work.length ? total : `${shown.length} of ${total}`,
      hasWork: work.length > 0,
    };
  },
);

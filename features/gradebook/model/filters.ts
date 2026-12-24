// Which rows and columns the Gradebook shows: its search, its filters and Newest First.
import type { Assessment, Category } from '../../../data-api/assessments.ts';
import { kept } from '../../../data-api/changes.ts';
import type { ClassCompetencies, Module } from '../../../data-api/competencies.ts';
import type { AssessmentId, CategoryId, CompetencyId, ModuleId, StudentId } from '../../../data-api/ids.ts';
import { categoryIdNow, competencyIdNow, moduleIdNow, studentIdNow } from '../../../data-api/ids.ts';
import { isSame } from '../../../data-api/same.ts';
import type { Student } from '../../../data-api/students.ts';
import { folderTick } from '../../../data-api/ticks.ts';

type Competency = ClassCompetencies['loose'][number];

export interface Filters {
  readonly categories: readonly CategoryId[];
  readonly competencies: readonly CompetencyId[];
  readonly modules: readonly ModuleId[];
  /** Only these students: a link from another page, or Show Only This Student. Empty for everyone. */
  readonly students: readonly StudentId[];
  /** Only this work: a link from another page. Empty for all of it. */
  readonly assessments: readonly AssessmentId[];
}

export const NO_FILTERS: Filters = { categories: [], competencies: [], modules: [], students: [], assessments: [] };

const named = kept(
  (
    categories: Filters['categories'],
    competencies: Filters['competencies'],
    modules: Filters['modules'],
    students: Filters['students'],
    assessments: Filters['assessments'],
  ): Filters => ({
    categories: categories.map(categoryIdNow),
    competencies: competencies.map(competencyIdNow),
    modules: modules.map(moduleIdNow),
    students: students.map(studentIdNow),
    assessments,
  }),
);

/** The filters by the ids things go by now: one just made may have been ticked before the server named it. The same
    filters back when nothing was renamed. */
export function filtersNow(filters: Filters): Filters {
  const now = named(filters.categories, filters.competencies, filters.modules, filters.students, filters.assessments);
  return isSame(now, filters) ? filters : now;
}

/** Any but the students and the assessments, which aren't in the panel. */
export const hasFilters = ({ categories, competencies, modules }: Filters): boolean =>
  categories.length + competencies.length + modules.length > 0;

/** Clear Filters unticks the panel and keeps what a link narrowed the page to, as today's page does. With nothing ticked,
 * the link's work is all there is to clear: none of it is in the class any more. */
export const cleared = (filters: Filters): Filters => ({
  ...filters,
  categories: [],
  competencies: [],
  modules: [],
  ...(!hasFilters(filters) && { assessments: [] }),
});

/** `items` with `item` put in, or taken out if it was there. */
export const toggled = <T>(items: readonly T[], item: T): readonly T[] =>
  items.includes(item) ? items.filter(other => other !== item) : [...items, item];

/** A search matches any part of the shown name, the first or last name, or the student number. */
export function shownStudents(
  students: readonly Student[],
  search: string,
  only: Filters['students'],
): readonly Student[] {
  const words = search.trim().toLowerCase();
  return students.filter(
    student =>
      (!only.length || only.includes(student.id)) &&
      [student.name, student.firstName, student.lastName, student.number].some(text =>
        text.toLowerCase().includes(words),
      ),
  );
}

/** One kind of filter lets a column through when it has any of the choices ticked, or when none is. */
const passes = <T>(ticked: readonly T[], has: readonly (T | null)[]): boolean =>
  !ticked.length || ticked.some(choice => has.includes(choice));

/** The columns every filter lets through, oldest first or newest first. */
export function shownAssessments(
  assessments: readonly Assessment[],
  { categories, competencies, modules, assessments: only }: Filters,
  newestFirst: boolean,
): readonly Assessment[] {
  const byDate = assessments
    .filter(
      piece =>
        passes(categories, [piece.categoryId]) &&
        passes(competencies, piece.competencyIds) &&
        passes(modules, [piece.moduleId]) &&
        passes(only, [piece.id]),
    )
    .sort((a, b) => a.assigned.localeCompare(b.assigned));
  return newestFirst ? byDate.reverse() : byDate;
}

/** The work the filters leave, whatever Show is on. Null when they leave it all. */
export const filteredWork = (
  left: readonly Assessment[],
  all: readonly Assessment[],
): readonly AssessmentId[] | null => (left.length < all.length ? left.map(({ id }) => id) : null);

export interface Chip {
  readonly key: string;
  readonly text: string;
  /** The filters once its × is pressed. */
  readonly without: Filters;
}

const less = <T>(from: readonly T[], gone: readonly T[]): readonly T[] => from.filter(id => !gone.includes(id));

function competencyChips(filters: Filters, { folders, loose }: ClassCompetencies): readonly Chip[] {
  const ticked = filters.competencies;
  const chip = (key: string, text: string, ids: readonly CompetencyId[]): Chip => ({
    key,
    text,
    without: { ...filters, competencies: less(ticked, ids) },
  });
  const each = (list: readonly Competency[]): readonly Chip[] =>
    list.filter(({ id }) => ticked.includes(id)).map(({ id, name }) => chip(id, name, [id]));
  const inFolders = folders.flatMap(folder => {
    if (folderTick(folder, ticked) !== 'all') return each(folder.competencies);
    return [
      chip(
        folder.id,
        folder.name,
        folder.competencies.map(({ id }) => id),
      ),
    ];
  });
  return [...inFolders, ...each(loose)];
}

/** What a class's columns can be filtered by. */
export interface FilterLists {
  readonly categories: readonly Category[];
  readonly modules: readonly Module[];
  readonly competencies: ClassCompetencies;
}

/** "Showing 3 Students", when a link or a menu named them. */
const onlyChip = (key: string, count: number, [one, many]: readonly [string, string], without: Filters) =>
  count ? [{ key, text: `Showing ${count} ${count === 1 ? one : many}`, without }] : [];

/** A chip for each filter that is on, one for a whole folder, in the panel's order. */
export function chips(chosen: Filters, has: FilterLists): readonly Chip[] {
  const filters = filtersNow(chosen);
  const { categories, modules, students, assessments } = filters;
  return [
    ...has.categories
      .filter(({ id }) => categories.includes(id))
      .map(({ id, name }) => ({ key: id, text: name, without: { ...filters, categories: less(categories, [id]) } })),
    ...has.modules
      .filter(({ id }) => modules.includes(id))
      .map(({ id, name }) => ({ key: id, text: name, without: { ...filters, modules: less(modules, [id]) } })),
    ...competencyChips(filters, has.competencies),
    ...onlyChip('students', students.length, ['Student', 'Students'], { ...filters, students: [] }),
    ...onlyChip('assessments', assessments.length, ['Assessment', 'Assessments'], { ...filters, assessments: [] }),
  ];
}

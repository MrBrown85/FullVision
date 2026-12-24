// Bulk Edit: every assessment as a row to change in place, with filters, a sort and ticks of its own. The rules and the
// words are today's (teacher/assign-list.ts), but that a change reaches only the ticked rows that are shown (Colin,
// 2026-12-23, Assignments 4).
import type { Category } from '../../../data-api/assessments.ts';
import { readCategories } from '../../../data-api/assessments.ts';
import type { Assignment } from '../../../data-api/classAssignments.ts';
import { readAssignments, readStudentsHavePage, shortDay } from '../../../data-api/classAssignments.ts';
import { keptAsked, rowKeyOf } from '../../../data-api/changes.ts';
import type { Term } from '../../../data-api/classes.ts';
import { readTerms } from '../../../data-api/classes.ts';
import { readToday } from '../../../data-api/classObservations.ts';
import type { Module } from '../../../data-api/competencies.ts';
import { readModules } from '../../../data-api/competencies.ts';
import type { AssessmentId, CategoryId, ClassId, ModuleId } from '../../../data-api/ids.ts';
import { assessmentIdNow } from '../../../data-api/ids.ts';
import type { LateShown } from '../../../data-api/lateWork.ts';
import { readLateWork } from '../../../data-api/lateWork.ts';
import { classTakesWork } from '../../../data-api/showLists.ts';
import type { Sends } from '../../../data-api/workChanges.ts';
import { sendsOn } from '../../../data-api/workChanges.ts';
import type { WorkShare } from '../../../data-api/workShare.ts';
import { readShares } from '../../../data-api/workShare.ts';
import type { WorkAsked } from './asked.ts';
import { matching } from './list.ts';

export type BulkSort = 'title' | 'module' | 'category' | 'assigned' | 'due' | 'factor';
export type BulkScoring = 'rubric' | 'competencies' | 'points' | 'complete' | 'dibels';

/** What the teacher has asked of the list. It is let go when the class changes or the page opens again. */
export interface BulkAsked {
  /** '' for every one, 'none' for No Module. */
  readonly module: ModuleId | 'none' | '';
  /** A term's number. Null for the whole year. */
  readonly term: number | null;
  readonly scoring: BulkScoring | '';
  readonly isNoDue: boolean;
  readonly isDrafts: boolean;
  readonly isClosed: boolean;
  readonly sort: BulkSort | null;
  readonly isDown: boolean;
  readonly ticked: readonly AssessmentId[];
  /** The last row ticked, where Shift and a press begin. */
  readonly last: AssessmentId | null;
}

export const NOTHING_BULK: BulkAsked = {
  module: '',
  term: null,
  scoring: '',
  isNoDue: false,
  isDrafts: false,
  isClosed: false,
  sort: null,
  isDown: false,
  ticked: [],
  last: null,
};

export interface BulkRow {
  readonly id: AssessmentId;
  readonly key: string;
  readonly title: string;
  readonly isDraft: boolean;
  readonly moduleId: ModuleId | null;
  readonly categoryId: CategoryId | null;
  /** It needs a category and has none, or one that is gone. */
  readonly needsCategory: boolean;
  readonly assigned: string;
  readonly due: string;
  /** "Students see it Nov 20", while that day is ahead. */
  readonly seen: string;
  /** Due before it is assigned. */
  readonly isEarly: boolean;
  readonly scoring: BulkScoring;
  /** "20 Points", or the rubric's name. */
  readonly scoringWords: string;
  readonly share: WorkShare;
  readonly sends: Sends;
  readonly late: LateShown | null;
}

export interface BulkChoice<Id> {
  readonly id: Id;
  readonly name: string;
}

export interface BulkList {
  readonly rows: readonly BulkRow[];
  readonly total: number;
  readonly modules: readonly Module[];
  readonly categories: readonly Category[];
  readonly terms: readonly Term[];
  /** Each filter is there only when the class has something for it to find, or it is on. */
  readonly scorings: readonly BulkChoice<BulkScoring>[];
  readonly hasDrafts: boolean;
  readonly hasClosed: boolean;
  readonly takesWork: boolean;
  readonly studentsHavePage: boolean;
  /** Those a change on the bar reaches. */
  readonly ticked: readonly AssessmentId[];
  readonly tickedDrafts: readonly AssessmentId[];
  readonly isAllTicked: boolean;
}

export const SCORINGS: readonly BulkChoice<BulkScoring>[] = [
  { id: 'rubric', name: 'Rubric' },
  { id: 'competencies', name: 'Competencies' },
  { id: 'points', name: 'Points' },
  { id: 'complete', name: 'Complete/Incomplete' },
  { id: 'dibels', name: 'DIBELS' },
];

function scoringOf({ scoring, rubric }: Assignment): BulkScoring {
  if (scoring !== 'levels') return scoring;
  return rubric === null ? 'competencies' : 'rubric';
}

/** "12 Points", its rubric's name, or how it is scored. */
export function scoringWords(work: Assignment): string {
  if (work.scoring === 'points') return `${work.points} Points`;
  return work.rubric ?? SCORINGS.find(({ id }) => id === scoringOf(work))?.name ?? '';
}

function toRow(classId: ClassId, work: Assignment, today: string, hasPage: boolean): BulkRow {
  const { id, title, isDraft, moduleId, categoryId, assigned, due } = work;
  return {
    id,
    title,
    isDraft,
    moduleId,
    categoryId,
    assigned,
    due,
    key: rowKeyOf(id),
    needsCategory: work.scoring !== 'dibels' && (work.category === null || work.category.isGone),
    seen: hasPage && assigned > today ? `Students see it ${shortDay(assigned, today)}` : '',
    isEarly: due !== '' && assigned !== '' && due < assigned,
    scoring: scoringOf(work),
    scoringWords: scoringWords(work),
    share: readShares(classId)[id] ?? { factor: 1, words: '' },
    sends: sendsOn(classId, id),
    late: readLateWork(classId)[id] ?? null,
  };
}

function isShown(row: BulkRow, asked: BulkAsked, terms: readonly Term[]): boolean {
  const term = terms.find(({ number }) => number === asked.term);
  return (
    (asked.module === '' || (row.moduleId ?? 'none') === asked.module) &&
    (asked.scoring === '' || row.scoring === asked.scoring) &&
    (!asked.isNoDue || !row.due) &&
    (!asked.isDrafts || row.isDraft) &&
    (!asked.isClosed || row.late?.isClosed === true) &&
    (!term || (row.assigned !== '' && row.assigned >= term.starts && row.assigned <= term.ends))
  );
}

/** Rows with nothing there go last, whichever way it runs. Ties keep the class's order. */
export function sorted(rows: readonly BulkRow[], asked: BulkAsked, names: ReadonlyMap<string, string>) {
  const { sort, isDown } = asked;
  if (!sort) return rows;
  const valueOf = (row: BulkRow): string | number => {
    if (sort === 'factor') return row.share.factor;
    if (sort === 'module') return names.get(row.moduleId ?? '') ?? '';
    if (sort === 'category') return names.get(row.categoryId ?? '') ?? '';
    return row[sort].toLowerCase();
  };
  const compare = (a: string | number, b: string | number): number => {
    if (a === '' || b === '') return Number(a === '') - Number(b === '');
    const by = typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b));
    return isDown ? -by : by;
  };
  return [...rows].sort((a, b) => compare(valueOf(a), valueOf(b)));
}

const namesOf = (rows: readonly { readonly id: string; readonly name: string }[]) =>
  rows.map(({ id, name }) => [id, name] as const);

/** The list, as searched and filtered in the toolbar, then by its own filters. */
export const readBulk = (classId: ClassId, asked: WorkAsked, bulk: BulkAsked): BulkList =>
  bulkNow(classId, { asked, bulk });

const bulkNow = keptAsked((classId: ClassId, { asked, bulk }: BothAsked): BulkList => bulkOf(classId, asked, bulk));
interface BothAsked {
  readonly asked: WorkAsked;
  readonly bulk: BulkAsked;
}

function bulkOf(classId: ClassId, asked: WorkAsked, bulk: BulkAsked): BulkList {
  const [work, modules, categories] = [readAssignments(classId), readModules(classId), readCategories(classId)];
  const [terms, today, hasPage] = [readTerms(classId), readToday(classId), readStudentsHavePage(classId)];
  const late = Object.values(readLateWork(classId));
  const names = new Map<string, string>([...namesOf(modules), ...namesOf(categories)]);
  const all = matching(work, asked).map(each => toRow(classId, each, today, hasPage));
  const rows = sorted(
    all.filter(row => isShown(row, bulk, terms)),
    bulk,
    names,
  );
  const now = bulk.ticked.map(assessmentIdNow);
  const ticked = rows.filter(({ id }) => now.includes(id));
  return {
    rows,
    total: work.length,
    modules,
    categories,
    terms,
    scorings: SCORINGS.filter(({ id }) => id !== 'dibels' || work.some(each => each.scoring === 'dibels')),
    hasDrafts: bulk.isDrafts || work.some(({ isDraft }) => isDraft),
    hasClosed: bulk.isClosed || late.some(({ isClosed }) => isClosed),
    takesWork: classTakesWork(classId),
    studentsHavePage: hasPage,
    ticked: ticked.map(({ id }) => id),
    tickedDrafts: ticked.filter(({ isDraft }) => isDraft).map(({ id }) => id),
    isAllTicked: rows.length > 0 && ticked.length === rows.length,
  };
}

/** The class's own order, with the sort's put in its place: every assessment, filtered out or not. */
export function orderSorted(classId: ClassId, bulk: BulkAsked): readonly AssessmentId[] {
  const today = readToday(classId);
  const names = new Map<string, string>([...namesOf(readModules(classId)), ...namesOf(readCategories(classId))]);
  const rows = readAssignments(classId).map(each => toRow(classId, each, today, false));
  return sorted(rows, bulk, names).map(({ id }) => id);
}

/** A heading pressed sorts by it, and pressed again turns it round. */
export const pressSort = (bulk: BulkAsked, sort: BulkSort): BulkAsked => ({
  ...bulk,
  sort,
  isDown: bulk.sort === sort && !bulk.isDown,
});

/** A row's box. With Shift, every row from the last one ticked takes the same. */
export function pressTick(
  bulk: BulkAsked,
  rows: readonly BulkRow[],
  id: AssessmentId,
  isOn: boolean,
  isRun: boolean,
): BulkAsked {
  const order = rows.map(row => row.id);
  const [from, to] = [bulk.last ? order.indexOf(bulk.last) : -1, order.indexOf(id)];
  const run = isRun && from >= 0 ? order.slice(Math.min(from, to), Math.max(from, to) + 1) : [id];
  const others = bulk.ticked.filter(each => !run.includes(each));
  return { ...bulk, ticked: isOn ? [...others, ...run] : others, last: id };
}

/** The heading's box: every row shown, or none of them. One a filter hides keeps its tick. */
export function pressTickAll(bulk: BulkAsked, rows: readonly BulkRow[], isOn: boolean): BulkAsked {
  const shown = rows.map(({ id }) => id);
  const others = bulk.ticked.filter(id => !shown.includes(id));
  return { ...bulk, ticked: isOn ? [...others, ...shown] : others };
}

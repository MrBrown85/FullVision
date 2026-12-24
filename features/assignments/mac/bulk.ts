// Bulk Edit for the Mac: every row with its boxes, the bar over the ticked ones, and what each change asks and does.
import { readTerms } from '../../../data-api/classes.ts';
import { readModules } from '../../../data-api/competencies.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { factorStepped, factorTyped } from '../../../data-api/workChanges.ts';
import { saveWorkOrder } from '../../../data-api/workOrder.ts';
import type { WorkAsked } from '../model/asked.ts';
import type { BulkAsked, BulkList, BulkRow } from '../model/bulk.ts';
import { NOTHING_BULK, orderSorted, pressSort, pressTick, pressTickAll, readBulk } from '../model/bulk.ts';
import { askBulk, bulkAssigned, changeBulk, MOVES, reopened } from '../model/bulkAct.ts';
import { LABELS } from '../model/labels.ts';
import type { WorkAnswer } from './answer.ts';
import { askedFirst, said } from './answer.ts';

/** What the teacher asked of the list, as plain words: '' for nothing. */
export interface BulkWanted {
  readonly module: string;
  readonly term: string;
  readonly scoring: string;
  readonly isNoDue: boolean;
  readonly isDrafts: boolean;
  readonly isClosed: boolean;
  readonly sort: string;
  readonly isDown: boolean;
  readonly ticked: readonly AssessmentId[];
  readonly last: AssessmentId | null;
}

interface BulkOffer {
  readonly id: string;
  readonly name: string;
}

export interface BulkLine {
  readonly id: AssessmentId;
  readonly key: string;
  readonly title: string;
  readonly isDraft: boolean;
  readonly isTicked: boolean;
  readonly module: string;
  readonly category: string;
  /** Its dot. '' for none. */
  readonly colour: string;
  readonly assigned: string;
  readonly due: string;
  readonly seen: string;
  readonly early: string;
  /** '' for a reading benchmark, which has none. */
  readonly factor: string;
  readonly share: string;
  readonly scoring: string;
  readonly sends: string;
  /** "Until Feb 7". '' where it means nothing. */
  readonly late: string;
  readonly lateSpoken: string;
  readonly lateChoices: readonly BulkOffer[];
  readonly isClosed: boolean;
}

interface BulkColumn {
  readonly id: string;
  readonly name: string;
  /** Under its name. */
  readonly note: string;
  /** It sorts, and which way it runs: "up", "down" or "none". '' for one that doesn't. */
  readonly sorts: string;
}

export interface BulkTable {
  readonly columns: readonly BulkColumn[];
  readonly rows: readonly BulkLine[];
  /** "8 of 21" */
  readonly count: string;
  /** In place of the rows. '' when there are some. */
  readonly none: string;
  readonly canClear: boolean;
  /** The list's own filters. Each is empty when the class has none to choose between. */
  readonly modules: readonly BulkOffer[];
  readonly terms: readonly BulkOffer[];
  readonly scorings: readonly BulkOffer[];
  readonly hasDrafts: boolean;
  readonly hasClosed: boolean;
  /** What a row's own lists offer. */
  readonly rowModules: readonly BulkOffer[];
  readonly rowCategories: readonly BulkOffer[];
  readonly sends: readonly BulkOffer[];
  readonly isAllTicked: boolean;
  /** "3 Selected". '' with none, and then there is no bar. */
  readonly selected: string;
  readonly mayAssign: boolean;
  /** What the bar sets on the ticked rows. */
  readonly factors: readonly BulkOffer[];
  readonly moves: readonly BulkOffer[];
  readonly lateChoices: readonly BulkOffer[];
  /** The earliest an Until day can be for the ticked rows. */
  readonly lateFirst: string;
  /** "Sorted by Due Date. The class’s order is unchanged." */
  readonly sorted: string;
  /** "Reopen These 3, Marked Late" */
  readonly reopen: string;
}

const SENDS: readonly BulkOffer[] = [
  { id: 'nothing', name: 'Nothing' },
  { id: 'photos', name: 'Photos' },
  { id: 'photos_files', name: 'Photos and Files' },
];
const FACTORS: readonly BulkOffer[] = [0.5, 1, 1.5, 2, 3].map(each => ({ id: String(each), name: `× ${each}` }));
const LATE: readonly BulkOffer[] = [
  { id: 'keep', name: 'Yes, Marked Late' },
  { id: 'term', name: 'Until End of Term' },
  { id: 'until', name: 'Until a Day…' },
  { id: 'stop', name: 'No' },
];
const SORTS = {
  title: LABELS.title,
  module: LABELS.module,
  category: LABELS.category,
  assigned: LABELS.dateAssigned,
  due: LABELS.dueDate,
  factor: LABELS.factor,
} as const;
const SORT_IDS = ['title', 'module', 'category', 'assigned', 'due', 'factor'] as const;
const ALL: BulkOffer = { id: '', name: LABELS.all };

const plain = ({ id, name }: BulkOffer): BulkOffer => ({ id, name });

function askedOf(classId: ClassId, wanted: BulkWanted): BulkAsked {
  const { module, term, scoring, sort, ...same } = wanted;
  const own = readModules(classId).find(({ id }) => id === module)?.id;
  return {
    ...same,
    module: own ?? (module === 'none' ? 'none' : ''),
    term: readTerms(classId).find(({ number }) => String(number) === term)?.number ?? null,
    scoring: (['rubric', 'competencies', 'points', 'complete', 'dibels'] as const).find(id => id === scoring) ?? '',
    sort: SORT_IDS.find(id => id === sort) ?? null,
  };
}

const wantedOf = ({ module, term, scoring, sort, ...same }: BulkAsked): BulkWanted => ({
  ...same,
  module,
  term: term === null ? '' : String(term),
  scoring,
  sort: sort ?? '',
});

function lineOf(row: BulkRow, { categories, modules, ticked }: BulkList): BulkLine {
  const { late, share, categoryId, moduleId } = row;
  const category = categories.find(({ id }) => id === categoryId);
  return {
    id: row.id,
    key: row.key,
    title: row.title,
    isDraft: row.isDraft,
    isTicked: ticked.includes(row.id),
    module: modules.find(({ id }) => id === moduleId)?.id ?? '',
    category: category?.id ?? '',
    colour: category?.pill.words ?? '',
    assigned: row.assigned,
    due: row.due,
    seen: row.seen,
    early: row.isEarly ? LABELS.early : '',
    factor: row.scoring === 'dibels' ? '' : String(share.factor),
    share: share.words,
    scoring: row.scoringWords,
    sends: row.sends,
    late: late?.late ? late.words : '',
    lateSpoken: late?.late ? `Late work: ${late.fullWords}` : '',
    lateChoices: late?.late ? late.choices.map(plain) : [],
    isClosed: late?.isClosed ?? false,
  };
}

function columnsOf({ modules, categories, takesWork, studentsHavePage }: BulkList, bulk: BulkAsked): BulkColumn[] {
  const sortable = (id: (typeof SORT_IDS)[number], note = ''): BulkColumn => {
    const way = bulk.isDown ? 'down' : 'up';
    return { id, name: SORTS[id], note, sorts: bulk.sort === id ? way : 'none' };
  };
  const still = (id: string, name: string): BulkColumn => ({ id, name, note: '', sorts: '' });
  const hasZero = categories.some(({ weight }) => !weight);
  return [
    sortable('title'),
    ...(modules.length ? [sortable('module')] : []),
    ...(categories.length ? [sortable('category', hasZero ? LABELS.zeroNote : '')] : []),
    sortable('assigned', studentsHavePage ? LABELS.seenNote : ''),
    sortable('due'),
    sortable('factor'),
    still('scoring', LABELS.scoring),
    ...(takesWork ? [still('sends', LABELS.studentsSend), still('late', LABELS.lateWork)] : []),
  ];
}

/** Over the ticked rows. */
function barOf({ rows, ticked, tickedDrafts }: BulkList) {
  const applies = rows.filter(({ id, late }) => ticked.includes(id) && late?.late);
  const isTerm = applies.some(({ late }) => late?.choices.some(({ id }) => id === 'term'));
  const dues = applies.map(({ due }) => due).sort();
  return {
    selected: ticked.length ? `${ticked.length} Selected` : '',
    mayAssign: tickedDrafts.length > 0,
    lateChoices: applies.length ? LATE.filter(({ id }) => id !== 'term' || isTerm) : [],
    // No row's last day falls before its own due date.
    lateFirst: dues.at(-1) ?? '',
  };
}

const closedOf = ({ rows }: BulkList): readonly AssessmentId[] =>
  rows.filter(({ late }) => late?.isClosed).map(({ id }) => id);

function reopenWords(count: number): string {
  if (!count) return '';
  return count === 1 ? 'Reopen It, Marked Late' : `Reopen These ${count}, Marked Late`;
}

export function readBulkTable(classId: ClassId, asked: WorkAsked, wanted: BulkWanted): BulkTable {
  const bulk = askedOf(classId, wanted);
  const list = readBulk(classId, asked, bulk);
  const { rows, total, modules, categories, terms } = list;
  const none = { id: '', name: LABELS.noModule };
  return {
    columns: columnsOf(list, bulk),
    rows: rows.map(row => lineOf(row, list)),
    count: `${rows.length} of ${total}`,
    none: rows.length ? '' : total ? LABELS.noRows : LABELS.noWork,
    canClear: !rows.length && total > 0,
    modules: modules.length ? [ALL, { id: 'none', name: LABELS.noModule }, ...modules.map(plain)] : [],
    terms: terms.length ? [ALL, ...terms.map(({ number, name }) => ({ id: String(number), name }))] : [],
    scorings: [ALL, ...list.scorings.map(plain)],
    hasDrafts: list.hasDrafts,
    hasClosed: list.hasClosed,
    rowModules: modules.length ? [none, ...modules.map(plain)] : [],
    rowCategories: categories.map(plain),
    sends: list.takesWork ? SENDS : [],
    isAllTicked: list.isAllTicked,
    ...barOf(list),
    factors: FACTORS,
    moves: MOVES.map(({ days, name }) => ({ id: String(days), name })),
    sorted: bulk.sort ? `Sorted by ${SORTS[bulk.sort]}. The class’s order is unchanged.` : '',
    reopen: bulk.isClosed ? reopenWords(closedOf(list).length) : '',
  };
}

const FIELDS = ['title', 'module', 'category', 'assigned', 'factor', 'sends', 'due', 'move', 'late', 'until'] as const;
/** A box of a row, or what the bar sets (model/bulkAct.ts, `BulkField`). */
export type BulkBox = (typeof FIELDS)[number];

export const firstBulk = (): BulkWanted => wantedOf(NOTHING_BULK);

export function bulkSorted(classId: ClassId, wanted: BulkWanted, column: string): BulkWanted {
  const sort = SORT_IDS.find(id => id === column);
  return sort ? wantedOf(pressSort(askedOf(classId, wanted), sort)) : wanted;
}

/** A row's box, with Shift every row from the last one ticked. The heading's box when `id` is null. */
export function bulkTicked(
  classId: ClassId,
  asked: WorkAsked,
  wanted: BulkWanted,
  id: AssessmentId | null,
  isOn: boolean,
  isRun: boolean,
): BulkWanted {
  const bulk = askedOf(classId, wanted);
  const { rows } = readBulk(classId, asked, bulk);
  return wantedOf(id ? pressTick(bulk, rows, id, isOn, isRun) : pressTickAll(bulk, rows, isOn));
}

export const bulkOrderKept = (classId: ClassId, wanted: BulkWanted): void =>
  saveWorkOrder(classId, orderSorted(classId, askedOf(classId, wanted)));

/** What a row's Factor box was left with. '' when it is no Factor, or the one it had. */
export function bulkFactorTyped(text: string, was: string): string {
  const factor = factorTyped(text);
  return factor === null || String(factor) === was ? '' : String(factor);
}

export const bulkFactorStepped = (was: string, by: -1 | 1): string => String(factorStepped(Number(was), by));

/** One box of a row, or with a null `id` all the ticked rows that are shown. */
export function bulkChanged(
  classId: ClassId,
  asked: WorkAsked,
  wanted: BulkWanted,
  id: AssessmentId | null,
  field: BulkBox,
  value: string,
  isSure: boolean,
): WorkAnswer {
  const { ticked, rows } = readBulk(classId, asked, askedOf(classId, wanted));
  const title = rows.find(row => row.id === id)?.title ?? '';
  const change = { ids: id ? [id] : ticked, field, value, isMany: id === null, title };
  if (!change.ids.length) return said(null);
  const question = askBulk(classId, change);
  return askedFirst(question, isSure, () => said(changeBulk(classId, change, question !== null)));
}

/** Assign, on the ticked Drafts, and Reopen, on the closed ones. */
export function bulkPressed(classId: ClassId, asked: WorkAsked, wanted: BulkWanted, isAssign: boolean): WorkAnswer {
  const list = readBulk(classId, asked, askedOf(classId, wanted));
  return said(isAssign ? bulkAssigned(classId, list.tickedDrafts) : reopened(classId, closedOf(list)));
}

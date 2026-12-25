// Add From Another Class: which of its work can be brought here, what is ticked, and adding the copies. No score is
// ever copied. The rules are today's (teacher/add-from-class.ts); that a copy brings its handouts and links is Colin's
// (docs/decisions/2026-12-23-how-the-other-pages-work.md, Assignments 1).
import { storedPiece } from '../../../data-api/assessmentFields.ts';
import { readCategories } from '../../../data-api/assessments.ts';
import type { Assignment } from '../../../data-api/classAssignments.ts';
import { readAssignments, shortDay } from '../../../data-api/classAssignments.ts';
import type { CopyPlan, QuizCopied } from '../../../data-api/classCopies.ts';
import { addCopy, linkCopies, planCopy, takesWork } from '../../../data-api/classCopies.ts';
import { keptAsked } from '../../../data-api/changes.ts';
import { readClass } from '../../../data-api/classes.ts';
import { readToday } from '../../../data-api/classObservations.ts';
import { readModules } from '../../../data-api/competencies.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { keepLastFrom, readCopiesThere } from '../../../data-api/otherClasses.ts';
import { scoringWords } from './bulk.ts';
import { LABELS } from './labels.ts';

export interface BringRow {
  readonly id: AssessmentId;
  readonly title: string;
  readonly categoryId: string;
  readonly category: string;
  readonly moduleId: string;
  readonly scoring: string;
  /** YYYY-MM-DD. '' for none. */
  readonly assigned: string;
  /** "Oct 10". */
  readonly day: string;
  readonly isDraft: boolean;
  /** here: this class has its copy. refused: this class can't take it. */
  readonly stands: 'ok' | 'here' | 'refused';
  /** This class has other work of the same name. */
  readonly isSameTitle: boolean;
}

export interface BringAsked {
  readonly from: ClassId;
  readonly search: string;
  /** '' for all, 'none' for those with none. */
  readonly category: string;
  readonly module: string;
  /** Kept through a search, hidden or not. */
  readonly ticked: readonly AssessmentId[];
  /** The last one ticked, which Shift runs from. */
  readonly last: AssessmentId | null;
  /** How many Select All left out. */
  readonly leftOut: number;
}

/** Another class, or the first, starts with nothing ticked. */
export const askedOf = (from: ClassId): BringAsked => ({
  from,
  search: '',
  category: '',
  module: '',
  ticked: [],
  last: null,
  leftOut: 0,
});

interface BringChoice {
  readonly id: string;
  readonly name: string;
}

export interface BringIn {
  readonly rows: readonly BringRow[];
  /** The class has no work at all. */
  readonly isEmpty: boolean;
  /** None when there is nothing to choose between. */
  readonly categories: readonly BringChoice[];
  readonly modules: readonly BringChoice[];
  /** Null when nothing shown can be ticked. */
  readonly all: 'all' | 'some' | 'none' | null;
  /** "3 selected (1 not shown)." */
  readonly status: string;
  readonly drafts: number;
}

const plain = (words: string): string => words.toLowerCase().replaceAll(/\s+/g, ' ').trim();

function rowsOf(classId: ClassId, from: ClassId): readonly BringRow[] {
  const copies = readCopiesThere(from);
  const titles = new Set(readAssignments(classId).map(({ title }) => plain(title)));
  const categories = readCategories(from);
  const isRefused = (work: Assignment): boolean => {
    const piece = storedPiece(from, work.id);
    return piece !== null && !takesWork(classId, piece);
  };
  return readAssignments(from)
    .map(work => {
      const category = categories.find(({ id }) => id === work.categoryId);
      const isHere = (copies[work.id] ?? []).some(copy => copy.classId === classId);
      return {
        id: work.id,
        title: work.title || 'Untitled',
        categoryId: category?.id ?? '',
        category: category?.name ?? '',
        moduleId: work.moduleId ?? '',
        scoring: scoringWords(work),
        assigned: work.assigned,
        day: work.assigned && shortDay(work.assigned, readToday(classId)),
        isDraft: work.isDraft,
        stands: isHere ? ('here' as const) : isRefused(work) ? ('refused' as const) : ('ok' as const),
        isSameTitle: !isHere && work.title !== '' && titles.has(plain(work.title)),
      };
    })
    .sort((one, other) => other.assigned.localeCompare(one.assigned) || one.title.localeCompare(other.title));
}

/** What the rows use, by name, then none of them where some have none. */
function choicesOf(
  names: readonly BringChoice[],
  used: readonly string[],
  all: string,
  none: string,
): readonly BringChoice[] {
  const found = names
    .filter(({ id }) => used.includes(id))
    .map(({ id, name }) => ({ id, name }))
    .sort((one, other) => one.name.localeCompare(other.name));
  const choices = used.includes('') ? [...found, { id: 'none', name: none }] : found;
  return choices.length < 2 ? [] : [{ id: '', name: all }, ...choices];
}

const canTick = ({ stands }: BringRow): boolean => stands === 'ok';
/** Select All leaves out what is likely here already. */
const inAll = (row: BringRow): boolean => canTick(row) && !row.isSameTitle;

function shownOf(rows: readonly BringRow[], { search, category, module }: BringAsked, modules: readonly BringChoice[]) {
  const words = plain(search);
  const isAt = (chosen: string, id: string) => !chosen || (chosen === 'none' ? !id : id === chosen);
  return rows.filter(row => {
    if (!isAt(category, row.categoryId) || !isAt(module, row.moduleId)) return false;
    const name = modules.find(({ id }) => id === row.moduleId)?.name ?? '';
    return plain(`${row.title} ${row.category} ${name} ${row.scoring}`).includes(words);
  });
}

const counted = (count: number): string => `${count} ${count === 1 ? 'assessment' : 'assessments'}`;

function selectedWords({ ticked, leftOut }: BringAsked, shown: readonly BringRow[], drafts: number): string {
  const hidden = ticked.filter(id => !shown.some(row => row.id === id)).length;
  return [
    `${ticked.length} selected${hidden ? ` (${hidden} not shown)` : ''}.`,
    leftOut ? `Select All left out ${leftOut} with a title this class already has.` : '',
    drafts === 1 ? 'A Draft stays a Draft until you assign it here.' : '',
    drafts > 1 ? 'Drafts stay Drafts until you assign them here.' : '',
  ]
    .filter(Boolean)
    .join(' ');
}

function listWords(rows: readonly BringRow[], shown: number): string {
  if (!rows.length) return '';
  const here = rows.filter(({ stands }) => stands === 'here').length;
  const count = shown === rows.length ? counted(rows.length) : `${shown} of ${rows.length} shown`;
  if (here === rows.length) return `${count}. All of them are already here.`;
  return here ? `${count}, ${here} already here.` : `${count}.`;
}

/** The other class has loaded. */
export const readBringIn = keptAsked((classId: ClassId, asked: BringAsked): BringIn => {
  const { from, ticked } = asked;
  const all = rowsOf(classId, from);
  const modules = readModules(from);
  const rows = shownOf(all, asked, modules);
  const drafts = all.filter(({ id, isDraft }) => isDraft && ticked.includes(id)).length;
  const [open, on] = [rows.filter(inAll), rows.filter(({ id }) => ticked.includes(id))];
  const isAll = open.length > 0 && open.every(({ id }) => ticked.includes(id));
  return {
    rows,
    isEmpty: !all.length,
    categories: choicesOf(
      readCategories(from),
      all.map(({ categoryId }) => categoryId),
      LABELS.allCategories,
      LABELS.noCategory,
    ),
    modules: choicesOf(
      modules,
      all.map(({ moduleId }) => moduleId),
      LABELS.allModules,
      LABELS.noModule,
    ),
    all: isAll ? 'all' : on.length ? 'some' : open.length ? 'none' : null,
    status: ticked.length ? selectedWords(asked, rows, drafts) : listWords(all, rows.length),
    drafts,
  };
});

/** With Shift, every row from the last one ticked takes the same. */
export function tickBrought(
  asked: BringAsked,
  rows: readonly BringRow[],
  id: AssessmentId,
  isOn: boolean,
  isRun: boolean,
): BringAsked {
  const placeOf = (each: AssessmentId | null) => rows.findIndex(row => row.id === each);
  const [here, from] = [placeOf(id), placeOf(asked.last)];
  const run = isRun && from >= 0 ? rows.slice(Math.min(here, from), Math.max(here, from) + 1) : [];
  const ids = [id, ...run.filter(canTick).map(row => row.id)];
  const others = asked.ticked.filter(each => !ids.includes(each));
  return { ...asked, last: id, leftOut: 0, ticked: isOn ? [...others, ...new Set(ids)] : others };
}

export function tickAllBrought(asked: BringAsked, rows: readonly BringRow[], isOn: boolean): BringAsked {
  const shown = rows.map(({ id }) => id);
  const others = asked.ticked.filter(id => !shown.includes(id));
  if (!isOn) return { ...asked, ticked: others, leftOut: 0 };
  const left = rows.filter(row => canTick(row) && row.isSameTitle && !asked.ticked.includes(row.id));
  const kept = asked.ticked.filter(id => shown.includes(id));
  return {
    ...asked,
    ticked: [...new Set([...others, ...kept, ...rows.filter(inAll).map(({ id }) => id)])],
    leftOut: left.length,
  };
}

/** The plans once a category is picked in each. Null for Don’t Add. */
export type CheckPlans = (plans: readonly CopyPlan[]) => Promise<readonly CopyPlan[] | null>;

/** Adds a copy of each, in the list's order, linked to its first, and says what was added. '' when the teacher backed out.
    `hear` is told what became of their quizzes, once each has been tried: handouts can be slow to come across. */
export async function bringIn(
  classId: ClassId,
  asked: BringAsked,
  check: CheckPlans,
  hear: (quizzes: readonly QuizCopied[]) => void = () => {},
): Promise<string> {
  const { from } = asked;
  keepLastFrom(classId, from);
  const pieces = rowsOf(classId, from)
    .filter(row => canTick(row) && asked.ticked.includes(row.id))
    .flatMap(({ id, title }) => {
      const piece = storedPiece(from, id);
      return piece ? [{ id, title, piece }] : [];
    });
  const plans = pieces.map(({ id, title, piece }) => {
    const { assigned = '', due = '' } = readAssignments(from).find(work => work.id === id) ?? {};
    return { ...planCopy(from, piece, { classId, assigned, due }), heading: title };
  });
  const checked = await check(plans);
  if (!checked?.length) return '';
  const quizzes = checked.map((plan, at) => {
    const linked = pieces[at] && linkCopies(from, pieces[at].id);
    // Its quiz, handouts and links follow. A handout that doesn't come across shows on the sync dot.
    return linked ? addCopy(from, linked, plan, Promise.resolve()).catch(() => null) : Promise.resolve(null);
  });
  Promise.all(quizzes)
    .then(hear, () => undefined)
    .catch(() => undefined);
  return `Added ${counted(checked.length)} from ${readClass(from)?.name ?? ''}.`;
}

// What the iPhone's Grade list is narrowed to, in All and Recent: its choices, kept on the phone for each class.
import { readCategories } from '../../../data-api/assessments.ts';
import type { Term } from '../../../data-api/classes.ts';
import { readTerms } from '../../../data-api/classes.ts';
import type { Assignment } from '../../../data-api/classAssignments.ts';
import { readToday } from '../../../data-api/classObservations.ts';
import { readModules } from '../../../data-api/competencies.ts';
import { keepClassChoice, readClassChoice } from '../../../data-api/dashboardChoices.ts';
import type { ClassId } from '../../../data-api/ids.ts';

type FilterPartId = 'status' | 'date' | 'category' | 'module';

interface PhoneFilterChoice {
  readonly part: FilterPartId;
  readonly id: string;
  readonly name: string;
  readonly isOn: boolean;
}

interface PhoneFilterPart {
  readonly name: string;
  readonly choices: readonly PhoneFilterChoice[];
}

/** What is ticked in each part. Status and Date take one at a time. */
export type PhoneFilter = Readonly<Record<FilterPartId, readonly string[]>>;

const PARTS = ['status', 'date', 'category', 'module'] as const;
const ONE_ONLY: readonly FilterPartId[] = ['status', 'date'];
/** Work in no category, or in no module. */
const NONE = 'none';
const DAY = 86_400_000;

const termId = ({ number }: Term): string => `term:${number}`;

/** As it was left, less what the class no longer has. Kept as "status|date|category,category|module". */
export function readPhoneFilter(classId: ClassId): PhoneFilter {
  const kept = readClassChoice('grade-filter', classId).split('|');
  const offered = partsOf(classId);
  const ticked = (part: FilterPartId): readonly string[] => {
    const ids = (kept[PARTS.indexOf(part)] ?? '').split(',').filter(Boolean);
    return ids.filter(id => offered[part].some(choice => choice.id === id));
  };
  return { status: ticked('status'), date: ticked('date'), category: ticked('category'), module: ticked('module') };
}

export const keepPhoneFilter = (classId: ClassId, filter: PhoneFilter): void =>
  keepClassChoice('grade-filter', classId, PARTS.map(part => filter[part].join(',')).join('|'));

export const filtersOn = (filter: PhoneFilter): number => PARTS.filter(part => filter[part].length).length;

type Offered = Readonly<Record<FilterPartId, readonly { readonly id: string; readonly name: string }[]>>;

function partsOf(classId: ClassId): Offered {
  const orNone = (all: readonly { readonly id: string; readonly name: string }[], none: string) =>
    all.length ? [...all.map(({ id, name }) => ({ id, name })), { id: NONE, name: none }] : [];
  return {
    status: [
      { id: 'ungraded', name: 'Needs Grading' },
      { id: 'graded', name: 'All Graded' },
    ],
    date: [
      { id: 'week', name: 'This Week' },
      { id: 'month', name: 'Last 30 Days' },
      ...readTerms(classId).map(term => ({ id: termId(term), name: term.name })),
    ],
    category: orNone(readCategories(classId), 'No Category'),
    module: orNone(readModules(classId), 'No Module'),
  };
}

const NAMES: Readonly<Record<FilterPartId, string>> = {
  status: 'Status',
  date: 'Date',
  category: 'Category',
  module: 'Module',
};

export function readFilterParts(classId: ClassId): readonly PhoneFilterPart[] {
  const [offered, filter] = [partsOf(classId), readPhoneFilter(classId)];
  return PARTS.filter(part => offered[part].length).map(part => ({
    name: NAMES[part],
    choices: offered[part].map(({ id, name }) => ({ part, id, name, isOn: filter[part].includes(id) })),
  }));
}

/** A choice tapped: taken, or let go of when it was taken. */
export function filterPicked(classId: ClassId, part: FilterPartId, id: string): readonly PhoneFilterPart[] {
  const filter = readPhoneFilter(classId);
  const others = filter[part].filter(each => each !== id);
  const isOff = others.length === filter[part].length;
  const ticked = isOff ? [...(ONE_ONLY.includes(part) ? [] : others), id] : others;
  keepPhoneFilter(classId, { ...filter, [part]: ticked });
  return readFilterParts(classId);
}

export function filterCleared(classId: ClassId): readonly PhoneFilterPart[] {
  keepClassChoice('grade-filter', classId, '');
  return readFilterParts(classId);
}

const daysBefore = (today: string, days: number): string =>
  new Date(Date.parse(`${today}T12:00:00Z`) - days * DAY).toISOString().slice(0, 10);

/** Work with no day is in no range and in no term. */
export function isInDays(classId: ClassId, range: string, assigned: string): boolean {
  if (!assigned) return false;
  const term = readTerms(classId).find(each => termId(each) === range);
  if (term) return assigned >= term.starts && assigned <= term.ends;
  return assigned >= daysBefore(readToday(classId), range === 'week' ? 7 : 30);
}

/** `isGraded` is asked only where Status is on. */
export function passesFilter(
  classId: ClassId,
  filter: PhoneFilter,
  work: Assignment,
  isGraded: (work: Assignment) => boolean,
): boolean {
  const [status, range] = [filter.status[0], filter.date[0]];
  const isIn = (ticked: readonly string[], id: string | null): boolean => !ticked.length || ticked.includes(id ?? NONE);
  return (
    isIn(filter.category, work.categoryId) &&
    isIn(filter.module, work.moduleId) &&
    (!range || isInDays(classId, range, work.assigned)) &&
    (!status || (status === 'graded') === isGraded(work))
  );
}

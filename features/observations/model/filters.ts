// Which of a class's notes the page shows: its search, Show and its filters, and the chip each filter has. The rules are
// today's (teacher/page-observations.ts, `applyFilters`; teacher/obs-toolbar.ts, `_chipList`).
import type { ClassObservation } from '../../../data-api/classObservations.ts';
import type { Term } from '../../../data-api/classes.ts';
import type { StudentId, TagId } from '../../../data-api/ids.ts';
import type { ObservationContext, ObservationType } from '../../../data-api/observations.ts';
import { toTag } from '../../../data-api/observations.ts';
import type { Student } from '../../../data-api/students.ts';
import { contextName, typeName } from './kinds.ts';

export type DateChoice = 'week' | 'term' | 'custom';

export interface NoteFilters {
  /** As typed. A space at either end does not count. */
  readonly search: string;
  /** Show: only the Concerns with no Resolved follow-up. */
  readonly openConcerns: boolean;
  readonly students: readonly StudentId[];
  readonly tags: readonly TagId[];
  readonly types: readonly ObservationType[];
  readonly contexts: readonly ObservationContext[];
  readonly date: DateChoice | null;
  /** Custom Dates: "2026-11-02", or '' for no end on that side. */
  readonly from: string;
  readonly to: string;
}

export const NO_FILTERS: NoteFilters = {
  search: '',
  openConcerns: false,
  students: [],
  tags: [],
  types: [],
  contexts: [],
  date: null,
  from: '',
  to: '',
};

/** What turns Filter blue: any but the search and Open Concerns. */
export const hasFilters = ({ students, tags, types, contexts, date }: NoteFilters): boolean =>
  students.length + tags.length + types.length + contexts.length > 0 || date !== null;

/** Clear Filters keeps the search and Open Concerns. */
export const cleared = (filters: NoteFilters): NoteFilters => ({
  ...NO_FILTERS,
  search: filters.search,
  openConcerns: filters.openConcerns,
});

/** `items` with `item` put in, or taken out if it was there. */
export const toggled = <T>(items: readonly T[], item: T): readonly T[] =>
  items.includes(item) ? items.filter(other => other !== item) : [...items, item];

/** A choice in one of the panel's lists, or a press on a card's tag or type: on, or off if it was on. */
export const tagTicked = (filters: NoteFilters, id: TagId): NoteFilters => ({
  ...filters,
  tags: toggled(filters.tags, id),
});
export const typeTicked = (filters: NoteFilters, type: ObservationType): NoteFilters => ({
  ...filters,
  types: toggled(filters.types, type),
});
export const contextTicked = (filters: NoteFilters, context: ObservationContext): NoteFilters => ({
  ...filters,
  contexts: toggled(filters.contexts, context),
});

/** A click on a name picks that student alone. With Shift it adds them, or takes them off. */
export const picked = (students: readonly StudentId[], id: StudentId, isAdding: boolean): readonly StudentId[] =>
  isAdding ? toggled(students, id) : [id];

/** One date at a time. The one that is on, chosen again, lets go; only Custom Dates keeps a range. */
export function withDate(filters: NoteFilters, choice: DateChoice): NoteFilters {
  const date = filters.date === choice ? null : choice;
  return date === 'custom' ? { ...filters, date } : { ...filters, date, from: '', to: '' };
}

/** A day typed into From or To. Either may stay empty. */
export function withRange(filters: NoteFilters, side: RangeSide, day: string): NoteFilters {
  const next = { ...filters, [side]: day };
  return { ...next, date: next.from || next.to ? 'custom' : next.date };
}

/** "Whole class" as a label: "Whole Class". An "and" between words stays small. */
export const titled = (text: string): string =>
  text.replace(/\S+/g, (word, at: number) =>
    at && word === 'and' ? word : word.charAt(0).toUpperCase() + word.slice(1),
  );

const noonOf = (day: string): Date => new Date(`${day}T12:00:00Z`);

/** The day so many days after `day`, or before it: "2026-10-16". */
export const dayFrom = (day: string, days: number): string =>
  new Date(noonOf(day).getTime() + days * 86_400_000).toISOString().slice(0, 10);

interface Range {
  readonly from: string;
  readonly to: string;
}

/** The reporting term today falls in, or else the latest that has started. */
function termRange(terms: readonly Term[], today: string): Range | null {
  const started = terms.filter(({ starts }) => starts && starts <= today);
  const inside = started.filter(({ ends }) => !ends || ends >= today);
  const [term] = [...(inside.length ? inside : started)].sort((a, b) => b.starts.localeCompare(a.starts));
  return term ? { from: term.starts, to: term.ends || today } : null;
}

/** The days a date choice lets through. Null for all of them: no choice, or This Term before any term has started.
 * `today` is the class's, read as the page draws: This Week must not outlast the week. */
export function dateRange({ date, from, to }: NoteFilters, terms: readonly Term[], today: string): Range | null {
  // Monday of this week, to today.
  if (date === 'week') return { from: dayFrom(today, -((noonOf(today).getUTCDay() + 6) % 7)), to: today };
  if (date === 'term') return termRange(terms, today);
  return date === 'custom' ? { from, to } : null;
}

export interface Sought {
  readonly terms: readonly Term[];
  /** "2026-10-16", where the class is. */
  readonly today: string;
  /** What a search looks in, a field to a line. A private note's words are not in it until they are shown. */
  readonly seekOf: (note: ClassObservation) => string;
  /** One that Open Concerns still lets through, though it has just been resolved. */
  readonly isStaying?: (note: ClassObservation) => boolean;
}

/** One kind of filter lets a note through when it has any of the choices ticked, or when none is. */
const passes = <T>(ticked: readonly T[], has: readonly (T | null)[]): boolean =>
  !ticked.length || ticked.some(choice => has.includes(choice));

/** The notes every filter lets through, in the order given. */
export function passing(
  notes: readonly ClassObservation[],
  filters: NoteFilters,
  { terms, today, seekOf, isStaying }: Sought,
): readonly ClassObservation[] {
  const range = dateRange(filters, terms, today);
  const sought = filters.search.trim().toLowerCase();
  return notes.filter(
    note =>
      passes(filters.students, [note.studentId]) &&
      passes(
        filters.tags,
        note.tags.map(({ id }) => id),
      ) &&
      passes(filters.types, [note.type]) &&
      passes(filters.contexts, [note.context]) &&
      (!range || ((!range.from || note.day >= range.from) && (!range.to || note.day <= range.to))) &&
      (!filters.openConcerns || note.isOpenConcern || isStaying?.(note) === true) &&
      (!sought || seekOf(note).toLowerCase().includes(sought)),
  );
}

/** The first or the last of Custom Dates' two boxes. */
type RangeSide = 'from' | 'to';

export const DATES = [
  { id: 'week', name: 'This Week' },
  { id: 'term', name: 'This Term' },
  { id: 'custom', name: 'Custom Dates' },
] as const satisfies readonly { readonly id: DateChoice; readonly name: string }[];

const shortDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', month: 'short', day: 'numeric' });
const short = (day: string): string => shortDay.format(noonOf(day));

/** "Nov 2 – Nov 9", "From Nov 2", "Until Nov 9", or the choice's own name. */
function dateWords({ date, from, to }: NoteFilters): string {
  if (date === 'custom' && from && to) return `${short(from)} – ${short(to)}`;
  if (date === 'custom' && (from || to)) return from ? `From ${short(from)}` : `Until ${short(to)}`;
  return DATES.find(({ id }) => id === date)?.name ?? '';
}

export type ChipKey = 'students' | 'tags' | 'types' | 'contexts' | 'date';

export interface NoteChip {
  readonly key: ChipKey;
  readonly text: string;
}

/** The filters once a chip's × is pressed. They are the ones on now, so two pressed quickly both go. */
export const withoutChip = (filters: NoteFilters, key: ChipKey): NoteFilters =>
  key === 'date' ? { ...filters, date: null, from: '', to: '' } : { ...filters, [key]: [] };

/** One chip for each kind that is on, in the panel's order: the one choice by name, or how many. */
export function chips(filters: NoteFilters, students: readonly Student[]): readonly NoteChip[] {
  const { tags, types, contexts } = filters;
  const [student, tag, type, context] = [filters.students[0], tags[0], types[0], contexts[0]];
  const count = (many: readonly unknown[], one: string | undefined, kind: string): string =>
    many.length > 1 ? `${many.length} ${kind}s` : (one ?? `1 ${kind}`);
  const all: readonly (NoteChip | null | undefined)[] = [
    student && {
      key: 'students' as const,
      text: count(filters.students, students.find(({ id }) => id === student)?.name, 'student'),
    },
    tag && { key: 'tags', text: count(tags, toTag(tag).name, 'tag') },
    type && { key: 'types', text: count(types, typeName(type), 'type') },
    context && {
      key: 'contexts',
      text: count(contexts, titled(contextName(context)), 'context'),
    },
    filters.date && { key: 'date', text: dateWords(filters) },
  ];
  return all.filter(chip => !!chip);
}

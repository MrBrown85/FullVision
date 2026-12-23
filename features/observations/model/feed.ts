// The page of everything noticed in a class: its newest notes by day, and what each card may say.
import type { ClassObservation } from '../../../data-api/classObservations.ts';
import { coverOf, isPrivate } from '../../../data-api/classObservations.ts';
import type { ClassState, Term } from '../../../data-api/classes.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { MapSection, ObservationType, Tag } from '../../../data-api/observations.ts';
import type { Student } from '../../../data-api/students.ts';
import { contextName } from './kinds.ts';

/** How many show at first, and how many more each time. */
export const STEP = 50;

/** The class as it is now. */
export interface Noticed {
  readonly state: ClassState;
  /** `readMayHaveOlder` */
  readonly mayHaveOlder: boolean;
  /** The newest first. */
  readonly notes: readonly ClassObservation[];
  readonly students: readonly Student[];
  readonly terms: readonly Term[];
  readonly map: readonly MapSection[];
  /** "2026-10-16" */
  readonly today: string;
}

/** What the teacher has asked to see. */
export interface Asked {
  readonly limit: number;
  /** The cards whose private words are showing, by key. */
  readonly uncovered: ReadonlySet<string>;
}

export interface Card {
  readonly key: string;
  readonly name: string;
  /** "with Sofia Bianchi": the others it was written for. */
  readonly others: string;
  readonly time: string;
  readonly type: ObservationType | null;
  /** Why it never leaves the teacher. '' when it can. */
  readonly privacy: '' | 'Private' | 'From a reflection. Not used in reports.';
  /** Its words must wait for Show. `text` is '' then, so no screen can say them. */
  readonly isCovered: boolean;
  readonly text: string;
  readonly context: string;
  readonly work: string;
  readonly competency: string;
  readonly tags: readonly Tag[];
  /** "Quoted in Report 1" */
  readonly quoted: string;
}

export interface Day {
  readonly day: string;
  readonly name: string;
  /** Of all its notes, shown or not yet. */
  readonly count: string;
  readonly cards: readonly Card[];
}

interface Empty {
  readonly title: string;
  readonly hint: string;
  readonly canTryAgain: boolean;
}

export interface Feed {
  readonly days: readonly Day[];
  /** "Showing the newest 50 of 212.", or "of at least 500." '' when they all show. */
  readonly more: string;
  /** In place of the notes. Null when there are some, and while they are on their way. */
  readonly empty: Empty | null;
}

const FAILED: Empty = {
  title: 'Observations Didn’t Load',
  hint: 'Check your internet connection, then try again. Nothing you saved is lost.',
  canTryAgain: true,
};
const NONE: Empty = {
  title: 'No Observations Yet',
  hint: 'Select a student and capture what you notice.',
  canTryAgain: false,
};
/** Today's own words, which stand at the foot of its every page (teacher/styles.css, fv-checking-slow). */
const CHECKING: Empty = { title: 'Checking for updates…', hint: '', canTryAgain: false };
const EMPTY = { failed: FAILED, offline: FAILED, here: NONE, unchecked: CHECKING, coming: null };

const noonOf = (day: string): Date => new Date(`${day}T12:00:00Z`);
const longDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', weekday: 'long', month: 'short', day: 'numeric' });

/** "Today", "Yesterday", or "Friday, Oct 16". */
export function dayName(day: string, today: string): string {
  if (day === today) return 'Today';
  const next = new Date(noonOf(day).getTime() + 86_400_000).toISOString().slice(0, 10);
  return next === today ? 'Yesterday' : longDay.format(noonOf(day));
}

/** "with A, B and C", or "with A, B and 2 others". */
export function othersWords(names: readonly string[]): string {
  const shown = names.length > 3 ? [...names.slice(0, 2), `${names.length - 2} others`] : names;
  if (!shown.length) return '';
  return `with ${shown.length > 1 ? `${shown.slice(0, -1).join(', ')} and ` : ''}${shown.at(-1)}`;
}

/** "Quoted in Reports 1 and 2", or "Quoted" in a class with no terms. */
export function quotedWords(reports: readonly number[] | null, hasTerms: boolean): string {
  if (!reports) return '';
  if (!hasTerms || !reports.length) return 'Quoted';
  if (reports.length === 1) return `Quoted in Report ${reports[0]}`;
  return `Quoted in Reports ${reports.slice(0, -1).join(', ')} and ${reports.at(-1)}`;
}

function privacyOf(note: ClassObservation): Card['privacy'] {
  if (note.isFromReflection) return 'From a reflection. Not used in reports.';
  return isPrivate(note) ? 'Private' : '';
}

/** `Map.groupBy`, which the lint can't read yet: its typed rules go by tsconfig.json (es2023). */
function groupedBy<T>(all: readonly T[], keyOf: (each: T) => string): ReadonlyMap<string, readonly T[]> {
  const groups = new Map<string, T[]>();
  for (const each of all) {
    const group = groups.get(keyOf(each));
    if (group) group.push(each);
    else groups.set(keyOf(each), [each]);
  }
  return groups;
}

/** One note written for several students is the same words in the same minute. */
const writingOf = ({ text, written }: ClassObservation): string => `${text.trim()}|${written.slice(0, 16)}`;

/** What a card says of its note, given the class. */
function cardMaker({ notes, students, terms, map }: Noticed, { uncovered }: Asked) {
  const names = new Map<StudentId, string>(students.map(({ id, name }) => [id, name]));
  const lines = new Map(map.flatMap(section => section.lines.map(({ id, name }) => [id, name])));
  const together = groupedBy(notes, writingOf);
  return (note: ClassObservation): Card => {
    const { studentId, time, type, context, work, mapLineId, tags, quotedIn } = note;
    const others = new Set(together.get(writingOf(note))?.map(each => each.studentId));
    others.delete(studentId);
    return {
      name: names.get(studentId) ?? '',
      others: othersWords([...others].map(each => names.get(each) ?? '')),
      time,
      type,
      privacy: privacyOf(note),
      ...coverOf(note, uncovered),
      context: context ? contextName(context) : '',
      work: work === '' ? 'Assessment' : (work ?? ''),
      competency: mapLineId ? (lines.get(mapLineId) ?? 'Competency') : '',
      tags,
      quoted: quotedWords(quotedIn, terms.length > 0),
    };
  };
}

function moreWords(shown: number, all: number, mayHaveOlder: boolean): string {
  return all > shown ? `Showing the newest ${shown} of ${mayHaveOlder ? 'at least ' : ''}${all}.` : '';
}

export function feedOf(noticed: Noticed, asked: Asked): Feed {
  // A withdrawn student's notes are kept, and not shown.
  const inClass = new Set(noticed.students.map(({ id }) => id));
  const notes = noticed.notes.filter(({ studentId }) => inClass.has(studentId));
  const toCard = cardMaker({ ...noticed, notes }, asked);
  const counts = groupedBy(notes, ({ day }) => day);
  const shown = groupedBy(notes.slice(0, asked.limit), ({ day }) => day);
  return {
    days: [...shown].map(([day, some]) => {
      const count = counts.get(day)?.length ?? 0;
      return {
        day,
        name: dayName(day, noticed.today),
        count: `${count} ${count === 1 ? 'observation' : 'observations'}`,
        cards: some.map(toCard),
      };
    }),
    more: moreWords(asked.limit, notes.length, noticed.mayHaveOlder),
    empty: notes.length ? null : EMPTY[noticed.state],
  };
}

// The page of everything noticed in a class: its newest notes by day, and what each card may say.
import type { ClassObservation } from '../../../data-api/classObservations.ts';
import { coverOf, isPrivate } from '../../../data-api/classObservations.ts';
import type { ClassState, Term } from '../../../data-api/classes.ts';
import type { ObservationId, StudentId } from '../../../data-api/ids.ts';
import type { MapSection, ObservationType, Tag } from '../../../data-api/observations.ts';
import type { Student } from '../../../data-api/students.ts';
import { CHECK_INTERNET } from '../../../data-api/notRead.ts';
import type { NoteFilters } from './filters.ts';
import { dayFrom, NO_FILTERS, passing } from './filters.ts';
import type { FollowUpsShown } from './followUps.ts';
import { followUpsShown } from './followUps.ts';
import { contextName, typeName } from './kinds.ts';
import { LABELS } from './labels.ts';

/** How many show at first, and how many more each time. */
export const STEP = 50;

/** The class as it is now. */
export interface Noticed {
  readonly state: ClassState;
  /** `readMayHaveOlder` */
  readonly mayHaveOlder: boolean;
  /** `readOlderComing` */
  readonly isOlderComing: boolean;
  /** The newest first. */
  readonly notes: readonly ClassObservation[];
  readonly students: readonly Student[];
  readonly terms: readonly Term[];
  readonly map: readonly MapSection[];
  /** "2026-10-16" */
  readonly today: string;
}

/** What the teacher has asked to see. */
export interface FeedAsked {
  /** How many notes show. */
  readonly limit: number;
  /** The cards whose private words are showing, by key. */
  readonly uncovered: readonly string[];
  readonly filters: NoteFilters;
  /** The cards resolved while Open Concerns is on. They stay until the feed is next filtered. */
  readonly staying: readonly string[];
}

/** What the page asks as it opens, and once Show More is pressed. */
export const openFeed = (): FeedAsked => ({ limit: STEP, uncovered: [], filters: NO_FILTERS, staying: [] });
export const showMore = (asked: FeedAsked): FeedAsked => ({ ...asked, limit: asked.limit + STEP });

export interface NoteCard {
  readonly key: string;
  readonly id: ObservationId;
  readonly studentId: StudentId;
  readonly name: string;
  /** "with Sofia Bianchi": the others it was written for. */
  readonly others: string;
  readonly time: string;
  readonly type: ObservationType | null;
  /** "Concern", or '' with none. */
  readonly typeName: string;
  /** A Concern with no Resolved follow-up. */
  readonly isOpenConcern: boolean;
  /** Why it never leaves the teacher. '' when it can. */
  readonly privacy: string;
  /** Its words must wait for Show. `text` is '' then, so no screen can say them. */
  readonly isCovered: boolean;
  readonly text: string;
  readonly context: string;
  readonly work: string;
  readonly competency: string;
  readonly tags: readonly Tag[];
  readonly followUps: FollowUpsShown;
  /** "Quoted in Report 1" */
  readonly quoted: string;
}

interface NoteDay {
  readonly day: string;
  readonly name: string;
  /** Of all its notes, shown or not yet. */
  readonly count: string;
  readonly cards: readonly NoteCard[];
}

interface EmptyFeed {
  readonly title: string;
  readonly hint: string;
  readonly canTryAgain: boolean;
}

export interface Feed {
  readonly days: readonly NoteDay[];
  /** "Showing the newest 50 of 212.", or "of at least 500.", of those the filters let through. '' when they all show. */
  readonly more: string;
  /** In place of the notes. Null when there are some, and while the class is on its way. */
  readonly empty: EmptyFeed | null;
  /** The open concerns in the whole class, whatever the filters. One written for several students is one. */
  readonly concerns: number;
}

const FAILED: EmptyFeed = {
  title: 'Observations Didn’t Load',
  hint: CHECK_INTERNET,
  canTryAgain: true,
};
const NONE: EmptyFeed = {
  title: 'No Observations Yet',
  hint: 'Select a student and capture what you notice.',
  canTryAgain: false,
};
const NO_MATCH: EmptyFeed = {
  title: 'No Matching Observations',
  hint: 'Try adjusting your search or filters.',
  canTryAgain: false,
};
const CHECKING: EmptyFeed = { title: LABELS.checking, hint: '', canTryAgain: false };

/** What to say with nothing to show. That there is none, or none that matches, takes a class whose every note is in.
 * Offline, the copy on this device is all there is, and the offline bar says so. */
function emptyOf({ state, mayHaveOlder, isOlderComing }: Noticed, hasSome: boolean): EmptyFeed | null {
  if (state === 'coming') return null;
  if (state === 'unchecked') return CHECKING;
  if (state === 'here' && isOlderComing) return CHECKING;
  if (state === 'failed' || (state === 'here' && mayHaveOlder)) return FAILED;
  return hasSome ? NO_MATCH : NONE;
}

const longDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', weekday: 'long', month: 'short', day: 'numeric' });

/** "Today", "Yesterday", or "Friday, Oct 16". */
export function dayName(day: string, today: string): string {
  if (day === today) return 'Today';
  return dayFrom(day, 1) === today ? 'Yesterday' : longDay.format(new Date(`${day}T12:00:00Z`));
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

function privacyOf(note: ClassObservation): NoteCard['privacy'] {
  if (note.isFromReflection) return LABELS.fromReflection;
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
export function cardMaker(
  { notes, students, terms, map, today }: Pick<Noticed, 'notes' | 'students' | 'terms' | 'map' | 'today'>,
  uncovered: readonly string[],
) {
  const names = new Map<StudentId, string>(students.map(({ id, name }) => [id, name]));
  const lines = new Map(map.flatMap(section => section.lines.map(({ id, name }) => [id, name])));
  const together = groupedBy(notes, writingOf);
  const showing = new Set(uncovered);
  return (note: ClassObservation): NoteCard => {
    const { studentId, time, type, context, work, mapLineId, tags, quotedIn } = note;
    const others = new Set(together.get(writingOf(note))?.map(each => each.studentId));
    others.delete(studentId);
    const cover = coverOf(note, showing);
    return {
      id: note.id,
      studentId,
      name: names.get(studentId) ?? '',
      // In the class's order: each copy is stamped as it is saved, so the notes' own order is chance.
      others: othersWords([...names].flatMap(([id, name]) => (others.has(id) ? [name] : []))),
      time,
      type,
      typeName: type ? typeName(type) : '',
      isOpenConcern: note.isOpenConcern,
      privacy: privacyOf(note),
      ...cover,
      context: context ? contextName(context) : '',
      work: work === '' ? 'Assessment' : (work ?? ''),
      competency: mapLineId ? (lines.get(mapLineId) ?? 'Competency') : '',
      tags,
      followUps: followUpsShown(note, cover.isCovered, today),
      quoted: quotedWords(quotedIn, terms.length > 0),
    };
  };
}

function moreWords(shown: number, all: number, mayHaveOlder: boolean): string {
  return all > shown ? `Showing the newest ${shown} of ${mayHaveOlder ? 'at least ' : ''}${all}.` : '';
}

/** What a search looks in: the note, the name, the tags, the context and the linked work's title, a field to a line.
 * The words are the card's own, so a private note's are searched only while they show. */
function seekOf({ text, name, tags, context }: NoteCard, { work }: ClassObservation): string {
  return [text, name, ...tags.map(tag => tag.name), context, work ?? ''].join('\n');
}

export function feedOf(noticed: Noticed, asked: FeedAsked): Feed {
  // A withdrawn student's notes are kept, and not shown.
  const inClass = new Set(noticed.students.map(({ id }) => id));
  const all = noticed.notes.filter(({ studentId }) => inClass.has(studentId));
  const toCard = cardMaker({ ...noticed, notes: all }, asked.uncovered);
  const staying = new Set(asked.staying);
  const notes = passing(all, asked.filters, {
    ...noticed,
    seekOf: note => seekOf(toCard(note), note),
    isStaying: note => staying.has(coverOf(note, staying).key),
  });
  const counts = groupedBy(notes, ({ day }) => day);
  const shown = groupedBy(notes.slice(0, asked.limit), ({ day }) => day);
  return {
    days: [...shown].map(([day, some]) => {
      const count = counts.get(day)?.length ?? 0;
      return {
        day,
        name: dayName(day, noticed.today),
        count: `${count} ${count === 1 ? 'Observation' : 'Observations'}`,
        cards: some.map(toCard),
      };
    }),
    more: moreWords(asked.limit, notes.length, noticed.mayHaveOlder),
    empty: notes.length ? null : emptyOf(noticed, all.length > 0),
    concerns: new Set(all.filter(note => note.isOpenConcern).map(({ id }) => id)).size,
  };
}

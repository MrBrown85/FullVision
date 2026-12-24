// The Observations tab: what the teacher has noticed about one student, by month, and what narrows it. A private note's
// words wait for Show, so until then nothing here says them or finds them.
import { kept } from '../../../data-api/changes.ts';
import type { ClassObservation } from '../../../data-api/classObservations.ts';
import {
  coverOf,
  readClassObservations,
  readMayHaveOlder,
  readOlderComing,
  readToday,
} from '../../../data-api/classObservations.ts';
import type { ClassId, ObservationId, StudentId } from '../../../data-api/ids.ts';
import type { ObservationContext } from '../../../data-api/observations.ts';
import { readMap } from '../../../data-api/observations.ts';
import { LABELS } from './labels.ts';
import type { Timeline } from './timeline.ts';
import { timelineOf } from './timeline.ts';
import { monthName, monthOf, NOTE_TYPES, typeName } from './words.ts';

/** All, or an `ObservationType`. */
export type NoteFilter = 'all' | 'strength' | 'growth' | 'concern' | 'note';

export interface NoteAsks {
  readonly type: NoteFilter;
  /** A line of the learning map, '' for all. */
  readonly line: string;
  readonly search: string;
}
export const ALL_NOTES: NoteAsks = { type: 'all', line: '', search: '' };

export interface SeenLine {
  readonly id: string;
  readonly name: string;
  readonly count: number;
}

export interface NoteTypeCount {
  readonly id: NoteFilter;
  readonly name: string;
  readonly count: number;
}

interface NoteMonth {
  readonly name: string;
  readonly notes: readonly ClassObservation[];
}

export interface NotesTab {
  readonly timeline: Timeline | null;
  /** Each competency, with how many of the notes are on it. */
  readonly seen: readonly SeenLine[];
  /** "3 competencies have no observation yet. Watch for them next class." */
  readonly unseen: string;
  readonly types: readonly NoteTypeCount[];
  /** The newest first. */
  readonly months: readonly NoteMonth[];
  /** In place of the notes. '' when there are some, or while they may only not have come. */
  readonly empty: string;
  /** A filter, not the search, hides them all: offer Show All Notes. */
  readonly canShowAll: boolean;
}

const CONTEXT_NAMES: Readonly<Record<ObservationContext, string>> = {
  'whole-class': 'Whole class',
  'small-group': 'Small group',
  independent: 'Independent',
  presentation: 'Presentation',
  discussion: 'Discussion',
};

/** Whether what was typed is in its words, tags, type, setting, assessment or competency. */
function finds(typed: string, lines: ReadonlyMap<string, string>, uncovered: ReadonlySet<string>) {
  const sought = typed.trim().toLowerCase();
  return (note: ClassObservation): boolean => {
    if (!sought) return true;
    const { tags, type, context, work, mapLineId } = note;
    const said = [
      coverOf(note, uncovered).text,
      ...tags.map(({ name }) => name),
      typeName(type),
      context ? CONTEXT_NAMES[context] : '',
      work ?? '',
      mapLineId ? (lines.get(mapLineId) ?? '') : '',
    ];
    return said.some(words => words.toLowerCase().includes(sought));
  };
}

function monthsOf(notes: readonly ClassObservation[], today: string): NotesTab['months'] {
  const months = [...new Set(notes.map(({ day }) => day.slice(0, 7)))];
  return months.map(month => ({
    name: (month.slice(0, 4) === today.slice(0, 4) ? monthName : monthOf)(`${month}-01`),
    notes: notes.filter(({ day }) => day.startsWith(month)),
  }));
}

function unseenWords(seen: NotesTab['seen']): string {
  const none = seen.filter(({ count }) => !count).length;
  if (!none) return '';
  return none === 1
    ? '1 competency has no observation yet. Watch for it next class.'
    : `${none} competencies have no observation yet. Watch for them next class.`;
}

function emptyOf(hasAny: boolean, search: string, isWhole: boolean): string {
  if (!hasAny) return isWhole ? LABELS.noObservations : '';
  return search.trim() ? `Nothing here matches “${search.trim()}”.` : LABELS.noNotesMatch;
}

/** `whole`: '' unless the class is known to be whole. `uncovered`: the private notes showing, by key. */
export const readNotesTab = kept(
  (
    classId: ClassId,
    studentId: StudentId,
    type: NoteFilter,
    line: string,
    search: string,
    whole: 'whole' | '',
    ...uncovered: string[]
  ): NotesTab => {
    const today = readToday(classId);
    const shown = new Set(uncovered);
    const lines = new Map<string, string>(
      readMap(classId).flatMap(section => section.lines.map(({ id, name }) => [id, name])),
    );
    const all = readClassObservations(classId).filter(note => note.studentId === studentId);
    const found = all.filter(finds(search, lines, shown));
    const onLine = found.filter(({ mapLineId }) => !line || mapLineId === line);
    const notes = onLine.filter(note => type === 'all' || note.type === type);
    const seen = [...lines].map(([id, name]) => ({
      id,
      name,
      count: found.filter(({ mapLineId }) => mapLineId === id).length,
    }));
    const isAll = Boolean(whole) && !readMayHaveOlder(classId) && !readOlderComing(classId);
    return {
      timeline: timelineOf(all, today, shown),
      seen,
      unseen: isAll ? unseenWords(seen) : '',
      types: [
        { id: 'all', name: LABELS.all, count: onLine.length },
        ...NOTE_TYPES.map(({ id, name }) => ({ id, name, count: onLine.filter(note => note.type === id).length })),
      ],
      months: monthsOf(notes, today),
      empty: notes.length ? '' : emptyOf(all.length > 0, search, isAll),
      canShowAll: !notes.length && all.length > 0 && !search.trim(),
    };
  },
);

/** What must change so a note shows: each filter that hides it comes off. */
export function showing(classId: ClassId, id: ObservationId, asks: NoteAsks, tab: NotesTab): NoteAsks {
  if (tab.months.some(({ notes }) => notes.some(note => note.id === id))) return asks;
  const note = readClassObservations(classId).find(each => each.id === id);
  return {
    type: note && note.type === asks.type ? asks.type : 'all',
    line: note && note.mapLineId === asks.line ? asks.line : '',
    search: '',
  };
}

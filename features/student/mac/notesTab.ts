// The Observations tab for the Mac: which notes show and where each stands. A note's words come with its card, from the
// Observations page's own rules, so none of a private one crosses here.
import { coverOf } from '../../../data-api/classObservations.ts';
import type { ClassId, ObservationId, StudentId } from '../../../data-api/ids.ts';
import { observationIdNow } from '../../../data-api/ids.ts';
import type { NoteAsks, NoteTypeCount, SeenLine } from '../model/notes.ts';
import { readNotesTab, showing } from '../model/notes.ts';
import type { Timeline } from '../model/timeline.ts';
import { shortDay } from '../model/words.ts';

interface NotePlace {
  readonly id: ObservationId;
  /** Its card's (`coverOf`). */
  readonly key: string;
  /** "Oct 16". */
  readonly day: string;
}

interface MonthOfNotes {
  readonly name: string;
  readonly notes: readonly NotePlace[];
}

interface NotesShown {
  readonly timeline: Timeline | null;
  readonly seen: readonly SeenLine[];
  readonly unseen: string;
  readonly types: readonly NoteTypeCount[];
  readonly months: readonly MonthOfNotes[];
  readonly empty: string;
  readonly canShowAll: boolean;
}

const tabOf = (
  classId: ClassId,
  studentId: StudentId,
  asks: NoteAsks,
  isWhole: boolean,
  uncovered: readonly string[],
) => readNotesTab(classId, studentId, asks.type, asks.line, asks.search, isWhole ? 'whole' : '', ...uncovered);

/** `uncovered`: the private notes showing, by key. */
export function readNotesShown(
  classId: ClassId,
  studentId: StudentId,
  asks: NoteAsks,
  isWhole: boolean,
  uncovered: readonly string[],
): NotesShown {
  const { timeline, seen, unseen, types, months, empty, canShowAll } = tabOf(
    classId,
    studentId,
    asks,
    isWhole,
    uncovered,
  );
  const placeOf = (note: Parameters<typeof coverOf>[0] & { readonly day: string }): NotePlace => ({
    id: note.id,
    key: coverOf(note, new Set()).key,
    day: shortDay(note.day),
  });
  return {
    timeline,
    seen,
    unseen,
    types,
    months: months.map(({ name, notes }) => ({ name, notes: notes.map(placeOf) })),
    empty,
    canShowAll,
  };
}

/** What must change so a note shows: each filter that hides it comes off. */
export function asksToShow(
  classId: ClassId,
  studentId: StudentId,
  id: ObservationId,
  asks: NoteAsks,
  uncovered: readonly string[],
): NoteAsks {
  return showing(classId, observationIdNow(id), asks, tabOf(classId, studentId, asks, true, uncovered));
}

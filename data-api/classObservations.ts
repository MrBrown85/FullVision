// Everything noticed in a class, for the page that lists it. Adding to it is in observations.ts.
import { kept } from './changes.ts';
import { fieldsOf, listOf, numberOf, oneOf, textOf } from './check.ts';
import type { ClassId, ObservationId, RowId, StudentId } from './ids.ts';
import { toObservationId, toRowId, toStudentId } from './ids.ts';
import {
  _classStateText,
  courseLoadFailed,
  COURSES,
  courseToday,
  getAllQuickObs,
  getTermRatings,
  isPrivateObservation,
  isReflectionObservation,
  REFLECTION_OBS_CONTEXT,
} from './layer.ts';
import type { ObservationContext, ObservationType, Tag } from './observations.ts';
import { CONTEXTS, toTag, TYPES } from './observations.ts';
import { isLocked } from './open.ts';

/** A note about one student. One written for several is a note for each. */
export interface ClassObservation {
  readonly id: ObservationId;
  readonly studentId: StudentId;
  readonly text: string;
  readonly type: ObservationType | null;
  /** Saved from what the student wrote in a reflection. It stays between them and the teacher, whatever its type. */
  readonly isFromReflection: boolean;
  readonly context: ObservationContext | null;
  readonly tags: readonly Tag[];
  /** The title of the work it is about. Null when it is about none. */
  readonly work: string | null;
  /** The line of the learning map it is about. */
  readonly mapLineId: RowId | null;
  /** When it was written, to the millisecond. */
  readonly written: string;
  /** The day and the time it was written, by the class's own clock: "2026-10-16" and "9:05 p.m." */
  readonly day: string;
  readonly time: string;
  /** The reports whose comment quotes it. Null for none. */
  readonly quotedIn: readonly number[] | null;
}

/** Never printed or sent home, and never on screen until the teacher asks: they may be sharing it. */
export const isPrivate = ({ type, isFromReflection }: Pick<ClassObservation, 'type' | 'isFromReflection'>): boolean =>
  isPrivateObservation({ sentiment: type, context: isFromReflection ? REFLECTION_OBS_CONTEXT : null });

/** One student's copy of a note. A note for several has one id. */
export const noteKey = (note: { readonly id: ObservationId; readonly studentId: StudentId }): string =>
  `${note.studentId}|${note.id}`;

function clockOf(classId: ClassId) {
  const timeZone = textOf(fieldsOf(fieldsOf(COURSES)[classId])['timezone']) || 'America/Vancouver';
  return {
    day: new Intl.DateTimeFormat('sv-SE', { timeZone }), // which writes a day as 2026-10-16
    time: new Intl.DateTimeFormat('en-CA', { timeZone, hour: 'numeric', minute: '2-digit' }),
  };
}

/** The reports that quote each note, by the student and the note. */
function quotesIn(classId: ClassId): ReadonlyMap<string, readonly number[]> {
  const quotes = new Map<string, readonly number[]>();
  for (const [studentId, terms] of Object.entries(fieldsOf(getTermRatings(classId))))
    for (const [term, rating] of Object.entries(fieldsOf(terms)))
      for (const id of listOf(fieldsOf(rating)['mentionObs'])) {
        const key = `${studentId}|${textOf(id)}`;
        const number = numberOf(/\d+$/.exec(term)?.[0]);
        const all = new Set([...(quotes.get(key) ?? []), ...(number === null ? [] : [number])]);
        quotes.set(
          key,
          [...all].sort((a, b) => a - b),
        );
      }
  return quotes;
}

/** The newest first. */
export const readClassObservations = kept((classId: ClassId): readonly ClassObservation[] => {
  const clock = clockOf(classId);
  const quotes = quotesIn(classId);
  return listOf(getAllQuickObs(classId)).map(row => {
    const note = fieldsOf(row);
    const { id, studentId, competencyId, assignmentContext } = note;
    const written = textOf(note['created']);
    const at = new Date(written);
    return {
      id: toObservationId(id),
      studentId: toStudentId(studentId),
      text: textOf(note['text']),
      type: oneOf(note['sentiment'], TYPES),
      isFromReflection: isReflectionObservation({ context: textOf(note['context']) }),
      context: oneOf(note['context'], CONTEXTS),
      tags: listOf(note['dims']).map(textOf).filter(Boolean).map(toTag),
      work: assignmentContext ? textOf(fieldsOf(assignmentContext)['assessmentTitle']) : null,
      mapLineId: competencyId ? toRowId(competencyId) : null,
      written,
      day: clock.day.format(at),
      time: clock.time.format(at),
      quotedIn: quotes.get(`${textOf(studentId)}|${textOf(id)}`) ?? null,
    };
  });
});

/** Today, where the class is: "2026-10-16". */
export const readToday = (classId: ClassId): string => courseToday(classId);

/** here: all that is known of. coming: a class is opening. failed: they could not be loaded. */
export type NotesState = 'here' | 'coming' | 'failed';

/** Whether the class's notes are here. Until they are, having none says nothing. `trySavingAgain` asks for them again. */
export function readObservationsState(classId: ClassId): NotesState {
  if (_classStateText(classId) || courseLoadFailed(classId)) return 'failed';
  return isLocked() ? 'coming' : 'here';
}

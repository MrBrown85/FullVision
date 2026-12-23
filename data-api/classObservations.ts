// Everything noticed in a class, for the page that lists it. Adding to it is in observations.ts.
import { readAssessment } from './assessments.ts';
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, numberOf, oneOf, textOf } from './check.ts';
import type { ClassId, ObservationId, RowId, StudentId } from './ids.ts';
import { toAssessmentId, toObservationId, toRowId, toStudentId } from './ids.ts';
import './layer.ts';
import { _classStateText } from '../shared/class-state.ts';
import { isPrivateObservation, isReflectionObservation, REFLECTION_OBS_CONTEXT } from '../shared/constants.ts';
import { courseLoadFailed } from '../shared/data-class-loading.ts';
import { _olderObservationsLoading, getAllQuickObs } from '../shared/data-observations.ts';
import { getTermRatings } from '../shared/data-term-ratings.ts';
import { COURSES, courseToday } from '../shared/data.ts';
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
const noteKey = (note: { readonly id: ObservationId; readonly studentId: StudentId }): string =>
  `${note.studentId}|${note.id}`;

/** What a screen may be given of a note: no words while a private one waits for Show, so no screen can say them.
 * `uncovered`: the ones showing, by key. */
export function coverOf(
  note: Pick<ClassObservation, 'id' | 'studentId' | 'text' | 'type' | 'isFromReflection'>,
  uncovered: ReadonlySet<string>,
) {
  const key = noteKey(note);
  const isCovered = isPrivate(note) && !uncovered.has(key);
  return { key, isCovered, text: isCovered ? '' : note.text };
}

function clockOf(classId: ClassId) {
  try {
    return clockIn(textOf(fieldsOf(fieldsOf(COURSES)[classId])['timezone']) || 'America/Vancouver');
  } catch {
    return clockIn('UTC'); // a zone this browser doesn't know: today is UTC's then too (courseDayOf)
  }
}

function clockIn(timeZone: string) {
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

/** When it was written. One with no time takes the day it was given, at noon, and shows no time. Null with neither. */
function whenOf(note: ReturnType<typeof fieldsOf>, clock: ReturnType<typeof clockIn>) {
  const written = textOf(note['created']);
  const at = new Date(written);
  if (!Number.isNaN(at.getTime())) return { written, day: clock.day.format(at), time: clock.time.format(at) };
  const day = textOf(note['date']);
  const noon = `${day}T12:00:00.000Z`;
  return Number.isNaN(Date.parse(noon)) ? null : { written: noon, day, time: '' };
}

/** The title saved with the note, or else the work's own. */
function workOf(classId: ClassId, about: unknown): string | null {
  if (!about) return null;
  const { assessmentTitle, assessmentId } = fieldsOf(about);
  if (assessmentTitle || !assessmentId) return textOf(assessmentTitle);
  return readAssessment(classId, toAssessmentId(assessmentId))?.title ?? '';
}

/** The newest first. */
export const readClassObservations = kept((classId: ClassId): readonly ClassObservation[] => {
  const clock = clockOf(classId);
  const quotes = quotesIn(classId);
  const notes = listOf(getAllQuickObs(classId)).flatMap((row): ClassObservation | readonly ClassObservation[] => {
    const note = fieldsOf(row);
    const { id, studentId, competencyId } = note;
    const when = whenOf(note, clock);
    if (!when) return [];
    return {
      id: toObservationId(id),
      studentId: toStudentId(studentId),
      text: textOf(note['text']),
      type: oneOf(note['sentiment'], TYPES),
      isFromReflection: isReflectionObservation({ context: textOf(note['context']) }),
      context: oneOf(note['context'], CONTEXTS),
      tags: listOf(note['dims']).map(textOf).filter(Boolean).map(toTag),
      work: workOf(classId, note['assignmentContext']),
      mapLineId: competencyId ? toRowId(competencyId) : null,
      ...when,
      quotedIn: quotes.get(`${textOf(studentId)}|${textOf(id)}`) ?? null,
    };
  });
  return notes.sort((a, b) => Number(a.written < b.written) - Number(a.written > b.written));
});

/** What a class opens with, the newest. The rest follow. */
const FIRST_LOAD = 500;
const awaited = new WeakSet<Promise<void>>();

/** Whether there may be older ones than these: they are on their way, or there are just as many as a class opens with,
 * as when the rest never came (nothing records that). */
export function readMayHaveOlder(classId: ClassId): boolean {
  const coming = _olderObservationsLoading[classId];
  if (coming && !awaited.has(coming)) {
    awaited.add(coming);
    coming.then(noteChoice, noteChoice); // nothing else says when they are in
  }
  return !!coming || new Set(readClassObservations(classId).map(({ id }) => id)).size === FIRST_LOAD;
}

/** Today, where the class is: "2026-10-16". */
export const readToday = (classId: ClassId): string => courseToday(classId);

/** here: all that is known of. coming: a class is opening. failed: they could not be loaded. */
export type NotesState = 'here' | 'coming' | 'failed';

/** Whether the class's notes are here. Until they are, having none says nothing. `trySavingAgain` asks for them again. */
export function readObservationsState(classId: ClassId): NotesState {
  if (_classStateText(classId) || courseLoadFailed(classId)) return 'failed';
  return isLocked() ? 'coming' : 'here';
}

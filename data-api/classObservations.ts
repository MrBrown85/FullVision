// Everything noticed in a class, for the page that lists it. Adding to it is in observations.ts.
import { readAssessment } from './assessments.ts';
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, numberOf, oneOf, textOf } from './check.ts';
import type { ClassId, ObservationId, RowId, StudentId } from './ids.ts';
import { toAssessmentId, toObservationId, toRowId, toStudentId } from './ids.ts';
import './layer.ts';
import { isPrivateObservation, isReflectionObservation, REFLECTION_OBS_CONTEXT } from '../shared/constants.ts';
import { getAllQuickObs, isOpenConcern } from '../shared/data-observations.ts';
import { getTermRatings } from '../shared/data-term-ratings.ts';
import { _localDayOf } from '../shared/data-utilities.ts';
import { COURSES, courseToday } from '../shared/data.ts';
import { _loadOlderObservations, _olderObservationsLoading, olderOwedFrom } from '../shared/older-observations.ts';
import type { ObservationContext, ObservationType, Tag } from './observations.ts';
import { CONTEXTS, toTag, TYPES } from './observations.ts';

/** A note about one student. One written for several is a note for each. */
export interface ClassObservation {
  readonly id: ObservationId;
  readonly studentId: StudentId;
  readonly text: string;
  readonly type: ObservationType | null;
  /** A Concern with no Resolved follow-up. */
  readonly isOpenConcern: boolean;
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
  /** The day it was observed, "2026-10-16": the day it was written by the class's own clock, unless the teacher gave it
   * another. */
  readonly day: string;
  /** The time it was written, by the class's own clock: "9:05 p.m." */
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

/** The day it was observed, and when it was written. A note given another day than the one it was written on (written
 * up on Friday about Tuesday) keeps the day it was given, as today's page files it. Any other takes the class's day at
 * that moment, since the data layer dates a note by this device's day. One with no time takes the day it was given, at
 * noon, and shows no time. Null with neither. */
function whenOf(note: ReturnType<typeof fieldsOf>, clock: ReturnType<typeof clockIn>) {
  const written = textOf(note['created']);
  const given = textOf(note['date']);
  const at = new Date(written);
  const noon = `${given}T12:00:00.000Z`;
  const isGiven = !Number.isNaN(Date.parse(noon));
  if (Number.isNaN(at.getTime())) return isGiven ? { written: noon, day: given, time: '' } : null;
  const isObservedEarlier = isGiven && given !== _localDayOf(written);
  return { written, day: isObservedEarlier ? given : clock.day.format(at), time: clock.time.format(at) };
}

/** The title saved with the note, or else the work's own. */
function workOf(classId: ClassId, about: unknown): string | null {
  if (!about) return null;
  const { assessmentTitle, assessmentId } = fieldsOf(about);
  if (assessmentTitle || !assessmentId) return textOf(assessmentTitle);
  return readAssessment(classId, toAssessmentId(assessmentId))?.title ?? '';
}

/** The newest day first, and in a day the last written first. */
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
      isOpenConcern: isOpenConcern(note),
      isFromReflection: isReflectionObservation({ context: textOf(note['context']) }),
      context: oneOf(note['context'], CONTEXTS),
      tags: listOf(note['dims']).map(textOf).filter(Boolean).map(toTag),
      work: workOf(classId, note['assignmentContext']),
      mapLineId: competencyId ? toRowId(competencyId) : null,
      ...when,
      quotedIn: quotes.get(`${textOf(studentId)}|${textOf(id)}`) ?? null,
    };
  });
  const later = (a: string, b: string): number => Number(a < b) - Number(a > b);
  return notes.sort((a, b) => later(a.day, b.day) || later(a.written, b.written));
});

const awaited = new WeakSet<Promise<void>>();

/** Whether older ones than these are on their way. */
export function readOlderComing(classId: ClassId): boolean {
  const coming = _olderObservationsLoading[classId];
  if (coming && !awaited.has(coming)) {
    awaited.add(coming);
    coming.then(noteChoice, noteChoice); // nothing else says when they are in
  }
  return !!coming;
}

/** Whether there may be older ones than these: they are on their way, or they never came. */
export const readMayHaveOlder = (classId: ClassId): boolean =>
  readOlderComing(classId) || olderOwedFrom(classId) !== null;

/** Asks for the older ones, if any may be owed. A page that lists them asks once each time it opens, when its class is
 * `here`, and again on Try Again. Reading never asks. */
export function askForOlder(classId: ClassId): void {
  const from = olderOwedFrom(classId);
  if (from === null) return;
  _loadOlderObservations(classId, from);
  noteChoice(); // nothing else says that they are on their way
}

/** Today, where the class is: "2026-10-16". */
export const readToday = (classId: ClassId): string => courseToday(classId);

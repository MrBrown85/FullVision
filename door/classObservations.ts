// Everything noticed in a class, for the page that lists it. It comes whole, with the class.
import { oneOf } from '../data-api/check.ts';
import { kept } from './changes.ts';
import type { ClassClock } from './classClock.ts';
import { clockOf } from './classClock.ts';
import type { FollowUp } from './followUps.ts';
import { followUpsIn } from './followUps.ts';
import type { AssessmentId, ClassId, ObservationId, RowId, StudentId } from './ids.ts';
import { toRowId } from './ids.ts';
import type { ObservationContext, ObservationType, Tag } from './observations.ts';
import { CONTEXTS, toTag } from './observations.ts';
import { layer } from './parts.ts';

export { coverOf, isPrivate } from '../data-api/observationKinds.ts';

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
  /** The oldest first. */
  readonly followUps: readonly FollowUp[];
  /** The reports whose comment quotes it. Null for none. */
  readonly quotedIn: readonly number[] | null;
}

type Noted = ReturnType<ReturnType<typeof layer>['observations']['list']>[number];

/** The reports that quote each note. */
function quotesIn(classId: ClassId): ReadonlyMap<ObservationId, readonly number[]> {
  const quotes = new Map<ObservationId, readonly number[]>();
  for (const { quotes: ids, report } of layer().things.list(classId, 'report'))
    for (const id of ids)
      quotes.set(
        id,
        [...(quotes.get(id) ?? []), report].sort((one, other) => one - other),
      );
  return quotes;
}

/** One not sent yet was written just now. The teacher may have given it another day than the one it was written on. */
function whenOf({ written: at, day }: Noted, clock: ClassClock) {
  const written = at ?? new Date().toISOString();
  const moment = new Date(written);
  return { written, day: day ?? clock.day.format(moment), time: clock.time(moment) };
}

/** The title of the work it is about, deleted since or not. */
function titleOf(classId: ClassId, id: AssessmentId): string {
  const { things, work } = layer();
  return (work.read(classId, id) ?? things.deleted(classId, 'assessment').find(each => each.id === id))?.title ?? '';
}

/** The newest day first, and in a day the last written first. */
export const readClassObservations = kept((classId: ClassId): readonly ClassObservation[] => {
  const clock = clockOf(classId);
  const quotes = quotesIn(classId);
  const inClass = new Set(
    layer()
      .students.list(classId)
      .map(({ id }) => id),
  );
  return layer()
    .observations.list(classId)
    .flatMap(note => {
      const { id, student, words, type, context, tags, work, competency, followUps } = note;
      if (!student || !inClass.has(student)) return [];
      return {
        id,
        studentId: student,
        text: words,
        type,
        isOpenConcern: type === 'concern' && !followUps.some(({ kind }) => kind === 'resolved'),
        isFromReflection: context === 'reflection',
        context: oneOf(context, CONTEXTS),
        tags: tags.map(toTag),
        work: work && titleOf(classId, work),
        mapLineId: competency && toRowId(competency),
        ...whenOf(note, clock),
        followUps: followUpsIn(classId, note),
        quotedIn: quotes.get(id) ?? null,
      };
    });
});

export const readOlderComing = (_classId: ClassId): boolean => false;

export const readMayHaveOlder = (_classId: ClassId): boolean => false;

export const askForOlder = (_classId: ClassId): void => undefined;

/** Today, where the class is: "2026-10-16". Never kept: it changes with no change to the class. */
export const readToday = (classId: ClassId): string => layer().today(classId);

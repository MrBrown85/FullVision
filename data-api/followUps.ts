// What the teacher did about an observation, or what happened next: dated entries under it. For the teacher alone: never
// in a report, a comment or a student's page.
import { may } from './access.ts';
import { fieldsOf, listOf, oneOf, textOf } from './check.ts';
import type { ClassId, FollowUpId, ObservationId } from './ids.ts';
import { observationIdNow, toFollowUpId } from './ids.ts';
import './layer.ts';
import {
  addObservationFollowUp,
  deleteObservationFollowUp,
  updateObservationFollowUp,
} from '../shared/data-observations.ts';

const FOLLOW_UP_KINDS = ['called_home', 'spoke_with_student', 'still_happening', 'resolved'] as const;
/** What happened. Resolved closes a Concern. */
export type FollowUpKind = (typeof FOLLOW_UP_KINDS)[number];

export interface FollowUpWords {
  readonly kind: FollowUpKind | null;
  readonly text: string;
}

export interface FollowUp extends FollowUpWords {
  readonly id: FollowUpId;
  /** "2026-11-15" */
  readonly day: string;
}

/** Those on a note as the data layer keeps it. */
export const followUpsOf = (note: ReturnType<typeof fieldsOf>): readonly FollowUp[] =>
  listOf(note['followUps'])
    .map(fieldsOf)
    .map(row => ({
      id: toFollowUpId(row['id']),
      kind: oneOf(row['kind'], FOLLOW_UP_KINDS),
      text: textOf(row['text']),
      day: textOf(row['date']) || textOf(row['created']).slice(0, 10),
    }));

/** Adds one, or changes the one named. False when it says nothing, or its observation is gone. A note written for several
 * students and kept as one has it on every copy. */
export function saveFollowUp(
  classId: ClassId,
  observationId: ObservationId,
  id: FollowUpId | null,
  words: FollowUpWords,
): boolean {
  const { kind, text } = words;
  if (!may(classId, 'edit')) return false;
  const on = observationIdNow(observationId);
  return id
    ? updateObservationFollowUp(classId, on, id, kind, text)
    : addObservationFollowUp(classId, on, kind, text) !== null;
}

/** For good: there is no Undo. */
export const deleteFollowUp = (classId: ClassId, observationId: ObservationId, id: FollowUpId): boolean =>
  may(classId, 'edit') && deleteObservationFollowUp(classId, observationIdNow(observationId), id);

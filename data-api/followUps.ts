// What the teacher did about an observation, or what happened next: dated entries under it. For the teacher alone.
import { may } from './access.ts';
import { dayOfMoment } from './classClock.ts';
import type { ClassId, FollowUpId, ObservationId } from './ids.ts';
import { layer } from './parts.ts';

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

type Noted = ReturnType<ReturnType<typeof layer>['observations']['list']>[number];

/** One not sent yet was written today. */
export const followUpsIn = (classId: ClassId, { followUps }: Pick<Noted, 'followUps'>): readonly FollowUp[] =>
  followUps.map(({ id, kind, words, written }) => ({
    id,
    kind,
    text: words,
    day: written ? dayOfMoment(classId, written) : layer().today(classId),
  }));

/** Adds one, or changes the one named. False when it says nothing, or its observation is gone. */
export function saveFollowUp(
  classId: ClassId,
  observationId: ObservationId,
  id: FollowUpId | null,
  words: FollowUpWords,
): boolean {
  const { kind, text } = words;
  const { observations, things } = layer();
  if (!may(classId, 'edit') || !things.read(classId, 'observation', observationId)) return false;
  const done = { kind, words: text.trim() };
  const change = id
    ? observations.setFollowUp(classId, id, done)
    : observations.addFollowUp(classId, observationId, done);
  return change !== null;
}

/** For good: there is no Undo. */
export function deleteFollowUp(classId: ClassId, _observationId: ObservationId, id: FollowUpId): boolean {
  if (!may(classId, 'edit')) return false;
  layer().observations.removeFollowUp(classId, id);
  return true;
}

// What the teacher did about an observation, or what happened next: dated entries under it. For the teacher alone.
import type { FollowUp, FollowUpWords } from '../data-api/followUps.ts';
import { may } from './access.ts';
import { dayOfMoment } from './classClock.ts';
import type { ClassId, FollowUpId, ObservationId } from './ids.ts';
import { layer } from './parts.ts';

export type * from '../data-api/followUps.ts';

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
  { kind, text }: FollowUpWords,
): boolean {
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

// Groups students have made for themselves, which wait for the teacher's OK.
import { may } from './access.ts';
import { kept } from './changes.ts';
import { hasQuiz } from './grading.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { ownWork } from './ownWork.ts';
import { layer } from './parts.ts';
import { sendNow } from './sending.ts';

export interface GroupAsking {
  /** Its own id, which only its answer uses. */
  readonly team: string;
  readonly studentIds: readonly StudentId[];
  /** The moment it asked. An answer names it: a group that has changed since asks again. */
  readonly askedAt: string;
  /** What it has added so far. */
  readonly photos: number;
  readonly hasWriting: boolean;
  readonly parts: number;
}

/** changed: someone joined or left since it was read, so it asks again. */
export type GroupAnswered = 'saved' | 'changed' | 'failed';

export const asking = (classId: ClassId) =>
  layer()
    .teams.list(classId)
    .filter(({ state, work }) => state === 'asking' && !hasQuiz(classId, work)); // a quiz is done alone

/** By assessment, how many are asking. One nobody asks about isn't in it. */
export const readGroupsAsking = kept((classId: ClassId): Readonly<Record<string, number>> => {
  const counts: Record<string, number> = {};
  for (const { work } of asking(classId)) counts[work] = (counts[work] ?? 0) + 1;
  return counts;
});

/** Asks the server who is asking. Never fails: with no answer they stay as they were. */
export const lookForAsking = async (classId: ClassId): Promise<void> => sendNow(classId).catch(() => undefined);

/** Those asking on one piece of work, the first to ask first. */
export async function findGroupsAsking(classId: ClassId, id: AssessmentId): Promise<readonly GroupAsking[]> {
  await lookForAsking(classId);
  return asking(classId)
    .filter(({ work }) => work === id)
    .map(({ id: team, members, askedAt }) => {
      const added = members.map(student => ownWork(classId, id, student));
      return {
        team,
        studentIds: members,
        askedAt,
        photos: added.reduce((sum, { photos }) => sum + photos, 0),
        hasWriting: added.some(({ hasWriting }) => hasWriting),
        parts: added.reduce((sum, { parts }) => sum + parts, 0),
      };
    });
}

/** OK keeps the group on the work. No takes it off, and each student keeps what they added. 'changed': someone joined or
    left since it was read, so it asks again. */
export async function answerGroup(
  classId: ClassId,
  id: AssessmentId,
  { team, askedAt }: Pick<GroupAsking, 'team' | 'askedAt'>,
  answer: 'ok' | 'no',
): Promise<GroupAnswered> {
  if (!may(classId, 'edit')) return Promise.resolve('failed');
  const now = asking(classId).find(each => each.work === id && each.id === team);
  if (now?.askedAt !== askedAt) return Promise.resolve('changed');
  return Promise.resolve(layer().teams.answer(classId, now.id, answer) ? 'saved' : 'changed');
}

/** Every one asking on the work, each as it was last read. */
export async function okEveryGroup(classId: ClassId, id: AssessmentId): Promise<GroupAnswered> {
  if (!may(classId, 'edit')) return Promise.resolve('failed');
  for (const { id: team, work } of asking(classId)) if (work === id) layer().teams.answer(classId, team, 'ok');
  return Promise.resolve('saved');
}

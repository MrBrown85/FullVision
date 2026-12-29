// Groups students have made for themselves, which wait for the teacher's OK.
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import { hasQuiz } from './grading.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toAssessmentId, toStudentId } from './ids.ts';
import './layer.ts';
import { getAssessments } from '../shared/data-assessments.ts';
import { answerTeam, countAsking, okEveryTeam, readTeamsAsking, refreshAsking } from '../shared/data-teams.ts';
// The halves it answers through, for Demo Mode and signed in, each made with it already there.
import '../shared/team-groups.ts';
import '../shared/data-teams-demo.ts';
import '../shared/data-teams-live.ts';

/** By assessment, how many are asking. One nobody asks about isn't in it, nor is a quiz, which is done alone. */
export const readGroupsAsking = kept((classId: ClassId): Readonly<Record<string, number>> =>
  Object.fromEntries(
    listOf(getAssessments(classId))
      .map(row => toAssessmentId(fieldsOf(row)['id']))
      .map(id => [id, hasQuiz(classId, id) ? 0 : countAsking(classId, id)] as const)
      .filter(([, count]) => count > 0),
  ),
);

/** Asks the server who is asking. Never fails: a count that didn't come stays as it was. */
export async function lookForAsking(classId: ClassId): Promise<void> {
  await refreshAsking(classId).catch(() => null);
  noteChoice();
}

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

function askingOf(row: unknown): GroupAsking {
  const { id, members, askedAt, added } = fieldsOf(row);
  const { photos, writing, parts } = fieldsOf(added);
  return {
    team: textOf(id),
    studentIds: listOf(members).map(member => toStudentId(fieldsOf(member)['id'])),
    askedAt: textOf(askedAt),
    photos: numberOf(photos) ?? 0,
    hasWriting: Boolean(writing),
    parts: numberOf(parts) ?? 0,
  };
}

/** Those asking on one piece of work, the first to ask first, read from the server again. None when it can't be read. */
export async function findGroupsAsking(classId: ClassId, id: AssessmentId): Promise<readonly GroupAsking[]> {
  const pieces = listOf(await readTeamsAsking(classId).catch(() => null)).map(fieldsOf);
  noteChoice();
  return listOf(pieces.find(({ assessmentId }) => assessmentId === id)?.['groups']).map(askingOf);
}

/** changed: someone joined or left since it was read, so it asks again. */
export type GroupAnswered = 'saved' | 'changed' | 'failed';

/** OK keeps the group on the work. No takes it off, and each student keeps what they added. */
export async function answerGroup(
  classId: ClassId,
  id: AssessmentId,
  { team, askedAt }: Pick<GroupAsking, 'team' | 'askedAt'>,
  answer: 'ok' | 'no',
): Promise<GroupAnswered> {
  if (!may(classId, 'edit')) return 'failed';
  try {
    await answerTeam(classId, id, team, answer, askedAt);
    return 'saved';
  } catch (refusal) {
    return fieldsOf(refusal)['code'] === 'changed' ? 'changed' : 'failed';
  } finally {
    noteChoice();
  }
}

/** Every one asking on the work, each as it was last read. */
export async function okEveryGroup(classId: ClassId, id: AssessmentId): Promise<GroupAnswered> {
  if (!may(classId, 'edit')) return 'failed';
  const saved = await okEveryTeam(classId, id).then(
    () => true,
    () => false,
  );
  noteChoice();
  return saved ? 'saved' : 'failed';
}

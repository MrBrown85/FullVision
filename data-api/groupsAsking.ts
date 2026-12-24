// Groups students have made for themselves, which wait for the teacher's OK.
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { ClassId } from './ids.ts';
import './layer.ts';
import { getAssessments } from '../shared/data-assessments.ts';
import { countAsking, refreshAsking } from '../shared/data-teams.ts';
// The halves it answers through, for Demo Mode and signed in, each made with it already there.
import '../shared/team-groups.ts';
import '../shared/data-teams-demo.ts';
import '../shared/data-teams-live.ts';

/** By assessment, how many are asking. One nobody asks about isn't in it. */
export const readGroupsAsking = kept((classId: ClassId): Readonly<Record<string, number>> =>
  Object.fromEntries(
    listOf(getAssessments(classId))
      .map(row => textOf(fieldsOf(row)['id']))
      .map(id => [id, countAsking(classId, id)] as const)
      .filter(([, count]) => count > 0),
  ),
);

/** Asks the server who is asking. Never fails: a count that didn't come stays as it was. */
export async function lookForAsking(classId: ClassId): Promise<void> {
  await refreshAsking(classId).catch(() => null);
  noteChoice();
}

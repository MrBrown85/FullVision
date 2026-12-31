// The pairs or groups on a piece of work, changed after it is made. A student whose grading has started stays with their
// group (layer/teams.ts).
import { planned } from '../layer/teams.ts';
import { may } from './access.ts';
import { readGivenTo } from './blocks.ts';
import { kept } from './changes.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { ownWork } from './ownWork.ts';
import { layer } from './parts.ts';

/** What one student has put on the work. */
export interface OwnWork {
  readonly isGraded: boolean;
  readonly photos: number;
  readonly hasWriting: boolean;
  /** Recorded. */
  readonly parts: number;
}

export type TeamWay = 'individual' | 'pair' | 'group';

export type Teams = readonly (readonly StudentId[])[];

export interface TeamWork {
  readonly title: string;
  readonly way: TeamWay;
  readonly teams: Teams;
  /** The students the work was given to. */
  readonly studentIds: readonly StudentId[];
  readonly own: Readonly<Record<StudentId, OwnWork>>;
  /** The groups students made themselves that still stand. */
  readonly made: readonly { readonly team: string; readonly studentIds: readonly StudentId[] }[];
}

/** Null when the work is gone, or is a Draft. */
export const readTeamWork = kept((classId: ClassId, id: AssessmentId): TeamWork | null => {
  const { teams, work } = layer();
  const piece = work.read(classId, id);
  if (!piece || piece.isDraft) return null;
  const studentIds = readGivenTo(classId, id);
  const groups = teams
    .on(classId, id)
    .map(({ members }) => members.filter(each => studentIds.includes(each)))
    .filter(({ length }) => length > 0);
  const made = teams.list(classId).filter(each => each.work === id && each.members.length > 1);
  const isAlone = piece.way === 'alone' && !made.length;
  return {
    title: piece.title,
    // A group students made is one of the piece's groups like any other.
    way: isAlone ? 'individual' : piece.way === 'pair' && !made.length ? 'pair' : 'group',
    teams: isAlone ? [] : groups,
    studentIds,
    own: Object.fromEntries(studentIds.map(each => [each, ownWork(classId, id, each)])),
    made: made.map(({ id: team, members }) => ({ team, studentIds: members })),
  };
});

/** The students of each new group who had each started on their own: a save joins their work, in this order. */
export function readJoined({ teams, own }: TeamWork, asked: Teams): Teams {
  const hasStarted = (id: StudentId): boolean => {
    const did = own[id];
    return did !== undefined && (did.photos > 0 || did.hasWriting || did.parts > 0);
  };
  const { groups } = planned(teams, asked, id => own[id]?.isGraded ?? false);
  const wasIn = (id: StudentId) => teams.find(team => team.includes(id));
  return groups
    .map(group => group.filter(hasStarted))
    .filter(([first, ...rest]) => first && rest.some(id => !wasIn(id) || wasIn(id) !== wasIn(first)));
}

/** A group of one is no group. False when it couldn't be saved. */
export async function saveTeams(classId: ClassId, id: AssessmentId, teams: Teams): Promise<boolean> {
  const isSaved =
    may(classId, 'edit') &&
    layer().teams.regroup(
      classId,
      id,
      teams.filter(({ length }) => length > 1),
    );
  return Promise.resolve(Boolean(isSaved));
}

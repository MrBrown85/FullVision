// The pairs or groups on a piece of work, changed after it is made. A student whose grading has started stays with their
// group: the data layer holds them there too (shared/team-groups.ts).
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import { RecordingData } from '../shared/data-recordings.ts';
import { getStudentSubmission, studentWorkGradingStarted } from '../shared/data-student-work.ts';
import { changeTeams, joinedTeams, teamsMade } from '../shared/data-teams.ts';
import { readGivenTo } from './blocks.ts';
import './groupsAsking.ts';
import { pieceOf } from './piece.ts';
import './recordings.ts';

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

const idsOf = (list: unknown): readonly StudentId[] => listOf(list).map(toStudentId);

function ownWork(classId: ClassId, id: AssessmentId, studentId: StudentId): OwnWork {
  const sent = fieldsOf(getStudentSubmission(classId, studentId, id));
  const isOwn = sent['enrollment_id'] === studentId; // a group's shows for each of its members
  const parts = listOf(fieldsOf(RecordingData.of(classId, id, studentId))['parts']).map(fieldsOf);
  return {
    isGraded: Boolean(studentWorkGradingStarted(classId, studentId, id)),
    photos: isOwn ? listOf(sent['files']).length : 0,
    hasWriting: isOwn && Boolean(sent['writing']),
    parts: parts.filter(({ by }) => by === studentId).length,
  };
}

/** Null when the work is gone, or is a Draft. */
export const readTeamWork = kept((classId: ClassId, id: AssessmentId): TeamWork | null => {
  const made = listOf(teamsMade(classId, id)).map(fieldsOf); // Demo Mode puts them on the work as they are first read
  const piece = pieceOf(classId, id);
  if (!piece) return null;
  const { collaboration } = piece;
  const way = collaboration === 'pair' || collaboration === 'group' ? collaboration : 'individual';
  const studentIds = readGivenTo(classId, id);
  const lists = way === 'individual' ? [] : listOf(piece[way === 'pair' ? 'pairs' : 'groups']);
  return {
    title: textOf(piece['title']),
    way,
    teams: lists.map(list => idsOf(list).filter(each => studentIds.includes(each))).filter(team => team.length > 0),
    studentIds,
    own: Object.fromEntries(studentIds.map(each => [each, ownWork(classId, id, each)])),
    made: made.map(team => ({ team: textOf(team['id']), studentIds: idsOf(team['members']) })),
  };
});

const asLists = (teams: Teams): string[][] => teams.map(team => [...team]);

/** The students of each new group who had each started on their own: a save joins their work, in this order. */
export function readJoined({ teams, own }: TeamWork, asked: Teams): Teams {
  const started = (id: string): boolean => {
    const did = own[toStudentId(id)];
    return did !== undefined && (did.photos > 0 || did.hasWriting || did.parts > 0);
  };
  const isGraded = (id: string) => own[toStudentId(id)]?.isGraded ?? false;
  return joinedTeams(asLists(teams), asLists(asked), isGraded, started).map(idsOf);
}

/** A group of one is no group. False when it couldn't be saved. */
export async function saveTeams(classId: ClassId, id: AssessmentId, teams: Teams): Promise<boolean> {
  if (!may(classId, 'edit')) return false;
  const saved = await changeTeams(classId, id, asLists(teams.filter(({ length }) => length > 1))).then(
    () => true,
    () => false,
  );
  noteChoice();
  return saved;
}

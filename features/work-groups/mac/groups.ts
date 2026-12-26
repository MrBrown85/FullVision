// Groups Asking and Change Groups for the Mac. The groups being changed stay in the app's engine until they are saved.
import { readTeamWork, saveTeams } from '../../../data-api/changeGroups.ts';
import type { TeamWay, TeamWork } from '../../../data-api/changeGroups.ts';
import { readAssignments } from '../../../data-api/classAssignments.ts';
import { readClass } from '../../../data-api/classes.ts';
import type { GroupAnswered, GroupAsking } from '../../../data-api/groupsAsking.ts';
import { answerGroup, findGroupsAsking, okEveryGroup } from '../../../data-api/groupsAsking.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import { readStudents } from '../../../data-api/students.ts';
import { askingTitle, membersOf, noteOf, okAllName } from '../model/asking.ts';
import type { Draft, MoveTo, TeamNote } from '../model/change.ts';
import { columnsOf, draftOf, inWay, movedTo, movesFrom, notesOf, withNewGroup } from '../model/change.ts';

/** "Light Refraction Lab · Science 8" */
function workLine(classId: ClassId, assessmentId: AssessmentId): string {
  const title = readAssignments(classId).find(({ id }) => id === assessmentId)?.title;
  return [title, readClass(classId)?.name].filter(Boolean).join(' · ');
}

interface AskingGroup {
  readonly group: GroupAsking;
  readonly members: readonly Student[];
  readonly note: string;
}

export interface AskingShown {
  readonly title: string;
  readonly about: string;
  readonly groups: readonly AskingGroup[];
  /** "OK All 3" */
  readonly okAll: string;
}

/** Those still asking. */
export async function findAsking(classId: ClassId, assessmentId: AssessmentId): Promise<AskingShown> {
  const found = await findGroupsAsking(classId, assessmentId);
  const students = readStudents(classId, 'lastName');
  return {
    title: askingTitle(found.length),
    about: workLine(classId, assessmentId),
    groups: found.map(group => ({ group, members: membersOf(group, students), note: noteOf(group) })),
    okAll: okAllName(found.length),
  };
}

const ANSWERS = ['ok', 'no'] as const;
export type GroupAnswer = (typeof ANSWERS)[number];

/** `changed`: it isn't as it was when it was read, and nothing was saved. */
export const groupAnswered = async (
  classId: ClassId,
  assessmentId: AssessmentId,
  group: GroupAsking,
  answer: GroupAnswer,
): Promise<GroupAnswered> => answerGroup(classId, assessmentId, group, answer);

export const everyGroupOked = async (classId: ClassId, assessmentId: AssessmentId): Promise<GroupAnswered> =>
  okEveryGroup(classId, assessmentId);

interface TeamMove {
  /** A group's place, "new" or "none". */
  readonly to: string;
  readonly name: string;
}

interface TeamMember {
  readonly id: StudentId;
  readonly name: string;
  readonly sent: string;
  /** Graded: they stay where they are. */
  readonly isHeld: boolean;
}

interface TeamColumn {
  readonly at: string;
  readonly name: string;
  readonly members: readonly TeamMember[];
  readonly isTheirs: boolean;
  readonly isAsked: boolean;
  readonly moves: readonly TeamMove[];
}

export interface TeamsNow {
  readonly about: string;
  readonly way: TeamWay;
  readonly notes: readonly TeamNote[];
  readonly columns: readonly TeamColumn[];
}

interface Changing {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  readonly asked: string | null;
  readonly work: TeamWork;
  readonly students: readonly Student[];
  readonly draft: Draft;
}

let changing: Changing | null = null;

function shown({ classId, assessmentId, asked, work, students, draft }: Changing): TeamsNow {
  const columns = columnsOf(work, draft, students, asked);
  return {
    about: workLine(classId, assessmentId),
    way: draft.way,
    notes: notesOf(work, draft, students),
    columns: columns.map(column => ({
      ...column,
      at: String(column.at),
      moves: movesFrom(columns, column.at).map(({ name, to }) => ({ name, to: String(to) })),
    })),
  };
}

/** `asked`: the group students made that the teacher came to change. Null for work with no groups to change. */
export function changeOpened(classId: ClassId, assessmentId: AssessmentId, asked: string | null): TeamsNow | null {
  const work = readTeamWork(classId, assessmentId);
  const students = readStudents(classId, 'lastName');
  changing = work && { classId, assessmentId, asked, work, students, draft: draftOf(work) };
  return changing && shown(changing);
}

function drafted(next: (now: Changing) => Draft): TeamsNow | null {
  if (changing) changing = { ...changing, draft: next(changing) };
  return changing && shown(changing);
}

export const teamWaySet = (way: TeamWay): TeamsNow | null => drafted(({ work, draft }) => inWay(work, draft, way));
export const teamAdded = (): TeamsNow | null => drafted(({ draft }) => withNewGroup(draft));

export const teamMoved = (id: StudentId, to: string): TeamsNow | null =>
  drafted(({ draft }) => {
    const place: MoveTo = to === 'new' || to === 'none' ? to : Number(to);
    return movedTo(draft, id, place);
  });

/** Whether they were saved. */
export const teamsSaved = async (): Promise<boolean> =>
  changing !== null && (await saveTeams(changing.classId, changing.assessmentId, changing.draft.teams));

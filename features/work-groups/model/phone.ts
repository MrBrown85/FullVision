// Groups Asking and Change Group on the iPhone: the same groups as the computer's, each named by who is in it, and one
// student moved at a time, which saves.
import type { TeamWork } from '../../../data-api/changeGroups.ts';
import { readTeamWork, saveTeams } from '../../../data-api/changeGroups.ts';
import type { GroupAnswered, GroupAsking } from '../../../data-api/groupsAsking.ts';
import { answerGroup, findGroupsAsking, okEveryGroup } from '../../../data-api/groupsAsking.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import { readStudents } from '../../../data-api/students.ts';
import { membersOf, noteOf } from './asking.ts';
import type { MoveTo } from './change.ts';
import { draftOf, movedTo } from './change.ts';
import { LABELS, listed, nameOr } from './labels.ts';

interface PhoneAsking {
  readonly group: GroupAsking;
  /** "Priya, Jordan and Liam", and past three "Tessa, Anisa, Marcus and 2 more". */
  readonly names: string;
  readonly note: string;
}

/** The first names of these students. */
const firstsOf = (students: readonly Student[]): readonly string[] =>
  students.map(({ shortName }) => nameOr(shortName));

function namesOf(students: readonly Student[]): string {
  const firsts = firstsOf(students);
  return firsts.length > 3 ? `${firsts.slice(0, 3).join(', ')} and ${firsts.length - 3} more` : listed(firsts);
}

/** `changed`: the group that wasn't as it was when the teacher answered it, so nothing was saved. */
async function asking(classId: ClassId, id: AssessmentId, changed: string): Promise<readonly PhoneAsking[]> {
  const found = await findGroupsAsking(classId, id);
  const students = readStudents(classId, 'lastName');
  return found.map(group => ({
    group,
    names: namesOf(membersOf(group, students)),
    note: group.team === changed ? LABELS.changed : noteOf(group),
  }));
}

export const findPhoneAsking = async (classId: ClassId, id: AssessmentId): Promise<readonly PhoneAsking[]> =>
  asking(classId, id, '');

/** OK or Say No to one, as the teacher saw it. Answers with those still asking. */
export async function phoneGroupAnswered(
  classId: ClassId,
  id: AssessmentId,
  group: GroupAsking,
  isOk: boolean,
): Promise<readonly PhoneAsking[]> {
  const answered: GroupAnswered = await answerGroup(classId, id, group, isOk ? 'ok' : 'no');
  return asking(classId, id, answered === 'changed' ? group.team : '');
}

export async function phoneGroupsOked(classId: ClassId, id: AssessmentId): Promise<readonly PhoneAsking[]> {
  await okEveryGroup(classId, id);
  return asking(classId, id, '');
}

interface PhonePlace {
  /** A student of the group to join, "new" or "none". A group has no name of its own to be asked for by. */
  readonly to: string;
  readonly name: string;
}

interface PhoneMover {
  readonly id: StudentId;
  readonly name: string;
  readonly firstName: string;
  /** None for a graded student, who stays with the group. */
  readonly places: readonly PhonePlace[];
}

const teamAt = ({ teams }: TeamWork, id: string): number => teams.findIndex(team => team.some(each => each === id));

/** Who is in a group students made, and where each could go. */
export function readPhoneMovers(classId: ClassId, id: AssessmentId, team: string): readonly PhoneMover[] {
  const work = readTeamWork(classId, id);
  const made = work?.made.find(each => each.team === team);
  if (!work || !made) return [];
  const students = readStudents(classId, 'lastName');
  const placesOf = (studentId: StudentId): readonly PhonePlace[] => [
    ...work.teams
      .filter(each => !each.includes(studentId))
      .map(each => ({ to: String(each[0]), name: listed(firstsOf(membersOf({ studentIds: each }, students))) })),
    { to: 'new', name: LABELS.newGroup },
    { to: 'none', name: LABELS.notInGroup },
  ];
  return membersOf(made, students).map(student => ({
    id: student.id,
    name: student.name,
    firstName: nameOr(student.shortName),
    places: work.own[student.id]?.isGraded ? [] : placesOf(student.id),
  }));
}

/** Moves one student and saves. Null, with nothing saved, when the group they were to join is gone. */
export async function phoneStudentMoved(
  classId: ClassId,
  id: AssessmentId,
  studentId: StudentId,
  to: string,
): Promise<readonly PhoneAsking[] | null> {
  const work = readTeamWork(classId, id);
  if (!work) return null;
  const place: MoveTo = to === 'new' || to === 'none' ? to : teamAt(work, to);
  if (place === -1 || !(await saveTeams(classId, id, movedTo(draftOf(work), studentId, place).teams))) return null;
  return asking(classId, id, '');
}

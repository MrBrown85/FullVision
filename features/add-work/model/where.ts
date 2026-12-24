// Whose pages go where: the students of the page's one or two classes, each with their own class's assessment.
import type { Receiver, WorkIn } from '../../../data-api/addWork.ts';
import { plainName, readReceivers, readWorkIn, readWorkInState } from '../../../data-api/addWork.ts';
import { readClass } from '../../../data-api/classes.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Cell } from '../../../data-api/marks.ts';
import type { WorkPlace } from '../../../data-api/sameAssessment.ts';
import { readStudents } from '../../../data-api/students.ts';
import { picked, pickOf } from './choices.ts';
import type { Pile, PileFile } from './pile.ts';
import { forIdOf } from './pile.ts';

export interface PageStudent extends Receiver, WorkPlace {
  /** Said beside a name when there are two classes. '' with one. */
  readonly className: string;
}

/** A name offered says its class when there are two. */
export const withClass = ({ name, className }: Pick<PageStudent, 'name' | 'className'>): string =>
  className ? `${name} · ${className}` : name;

/** A first name, or the whole one when two students share it. */
export function callOf(students: readonly PageStudent[], studentId: StudentId): string {
  const student = students.find(each => each.studentId === studentId);
  if (!student) return '';
  const isShared = students.filter(each => plainName(each.shortName) === plainName(student.shortName)).length > 1;
  return isShared ? student.name : student.shortName;
}

/** The page's own class first, each by last name. */
export function studentsOn(places: readonly WorkPlace[]): readonly PageStudent[] {
  return places.flatMap(place => {
    const className = places.length > 1 ? (readClass(place.classId)?.name ?? '') : '';
    return (readReceivers(place.classId, place.assessmentId) ?? []).map(each => ({ ...each, ...place, className }));
  });
}

/** How many are left out because they are graded with a group. */
export const inGroups = (places: readonly WorkPlace[]): number =>
  places.flatMap(({ classId, assessmentId }) => {
    const taken = new Set((readReceivers(classId, assessmentId) ?? []).map(({ studentId }) => studentId));
    return readStudents(classId, 'lastName').filter(({ id }) => !taken.has(id));
  }).length;

/** The student and assessment a placed file goes to: the one it is For, or their class's own. */
const cellOf = ({ classId, assessmentId, studentId }: PageStudent, file: PileFile): Cell => ({
  classId,
  studentId,
  assessmentId: forIdOf(file) ?? assessmentId,
});

/** What is in there. */
export const workFor = ({ classId, studentId, assessmentId }: Cell): WorkIn | null =>
  readWorkIn(classId, studentId, assessmentId);

/** Whether a student of the class is one the assessment takes work from. */
export const isTakenBy = (place: WorkPlace, studentId: StudentId): boolean =>
  Boolean(readReceivers(place.classId, place.assessmentId)?.some(each => each.studentId === studentId));

/** Notes, for each student with files, the work that was in as the first was placed. Work that changes after that is a
 * surprise, and the teacher chooses again. */
export function noticed(places: readonly WorkPlace[], pile: Pile): Pile {
  const byId = new Map(studentsOn(places).map(student => [student.studentId, student]));
  let now: Pile = {
    ...pile,
    picks: pile.picks.filter(({ studentId, forId }) =>
      pile.files.some(file => file.studentId === studentId && forIdOf(file) === forId),
    ),
  };
  for (const file of pile.files) {
    const student = file.studentId && byId.get(file.studentId);
    if (!student || pickOf(now, student.studentId, forIdOf(file))) continue;
    const spot = { studentId: student.studentId, forId: forIdOf(file) };
    now = picked(now, spot, workFor(cellOf(student, file)), 'usual');
    if (readWorkInState(student.classId) === 'here') continue;
    // Not known yet: what is found to be in is no surprise.
    now = { ...now, picks: now.picks.map(pick => (pick.seen === null ? { ...pick, seen: '' } : pick)) };
  }
  return now;
}

// A class's students as every screen lists them, and the flag beside a name.
import type { Student, StudentOrder } from '../data-api/students.ts';
import { colourOf, toDesignations } from '../data-api/students.ts';
import type { Fields } from '../layer/fields.ts';
import type { Grades } from '../layer/grades/grades.ts';
import { overallValue } from '../layer/grades/overall.ts';
import { markKey } from '../layer/change.ts';
import { isMissing } from '../layer/limits.ts';
import { displayName, displayNameFirst, initials } from '../shared/data-utilities.ts';
import { may } from './access.ts';
import { kept } from './changes.ts';
import { classGrades } from './classGrades.ts';
import type { ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';

export { colourOf, toDesignations };
export type { Designation, Student, StudentOrder } from '../data-api/students.ts';

type Row = ReturnType<ReturnType<typeof layer>['students']['list']>[number];

function toStudent({
  id,
  firstName,
  lastName,
  preferred,
  pronouns,
  schoolNumber,
  isFlagged,
  designations,
}: Row): Student {
  const names = { firstName, lastName, preferred };
  return {
    id,
    name: displayName(names),
    shortName: displayNameFirst(names),
    firstName,
    lastName,
    pronouns,
    number: schoolNumber,
    flagged: isFlagged,
    initials: initials(names),
    colour: colourOf(id),
    designations: toDesignations(designations),
  };
}

type Name = Pick<Fields<'person'>, 'firstName' | 'lastName'>;
const byLast = (one: Name, other: Name): number =>
  one.lastName.localeCompare(other.lastName) || one.firstName.localeCompare(other.firstName);
const byFirst = (one: Name, other: Name): number =>
  one.firstName.localeCompare(other.firstName) || one.lastName.localeCompare(other.lastName);

function missingOf(classId: ClassId, student: StudentId): number {
  const { changes, work } = layer();
  return work.list(classId).filter(({ id }) => isMissing(changes.read(classId, markKey({ student, work: id })))).length;
}

/** What a list goes by, the least first. */
function placeIn(classId: ClassId, order: StudentOrder, grades: Grades | null): (student: Student) => number {
  switch (order) {
    case 'proficiency':
      return ({ id }) => -(grades?.overall(id) ?? 0);
    case 'missing':
      return ({ id }) => -missingOf(classId, id);
    case 'gradeLow': // no grade yet goes last
      return ({ id }) => (grades && overallValue(grades, id)) || Infinity;
    case 'flagged':
      return ({ flagged }) => (flagged ? 0 : 1);
    case 'firstName':
    case 'lastName':
      return () => 0;
  }
}

/** The class's students as the layer keeps them, by name. */
export const rowsByName = (classId: ClassId, order: 'firstName' | 'lastName') =>
  [...layer().students.list(classId)].sort(order === 'firstName' ? byFirst : byLast);

/** Those on one place keep the order they are given in. */
function sorted(students: readonly Student[], placeOf: (student: Student) => number): readonly Student[] {
  const placed = students.map(student => ({ student, at: placeOf(student) }));
  return placed.sort((one, other) => (one.at === other.at ? 0 : one.at - other.at)).map(({ student }) => student);
}

/** Students who tie keep last-name order. `grades`: those an order by grade goes by. `readStudents` is the one to ask for. */
export function studentsInOrder(
  classId: ClassId,
  order: StudentOrder,
  grades = classGrades(classId),
): readonly Student[] {
  const all = rowsByName(classId, order === 'firstName' ? 'firstName' : 'lastName').map(toStudent);
  return sorted(all, placeIn(classId, order, grades));
}

export const readStudents = kept((classId: ClassId, order: StudentOrder): readonly Student[] =>
  studentsInOrder(classId, order),
);

/** The class in the order they were added, or by this with those who tie in that order, as the phone app lists them. */
export const readStudentsAsAdded = kept(
  (classId: ClassId, order: 'added' | 'proficiency' | 'missing'): readonly Student[] => {
    const added = layer().students.list(classId).map(toStudent);
    return order === 'added' ? added : sorted(added, placeIn(classId, order, classGrades(classId)));
  },
);

/** The whole class, by last name. Not for a screen. */
export const everyone = (classId: ClassId) => readStudents(classId, 'lastName').map(({ id }) => ({ id }));

/** Flags a student in the class list, or takes the flag off. */
export function setFlagged(classId: ClassId, studentId: StudentId, flagged: boolean): void {
  const student = readStudents(classId, 'lastName').find(({ id }) => id === studentId);
  if (!may(classId, 'edit') || !student || student.flagged === flagged) return;
  layer().students.set(classId, studentId, { isFlagged: flagged });
}

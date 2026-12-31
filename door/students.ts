// A class's students as every screen lists them, and the flag beside a name.
import { byLastName } from '../data-api/nameOrder.ts';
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
import { fieldsOf, listOf, numberOf, textOf } from '../data-api/check.ts';
import { _AVATAR_COLORS, designationInfo } from '../shared/constants.ts';

/** A Ministry designation or a support flag. */
export interface Designation {
  readonly code: string;
  readonly name: string;
  /** "G — Autism Spectrum Disorder · IEP", for a tooltip. */
  readonly words: string;
  readonly isLowIncidence: boolean;
  readonly needsIep: boolean;
  readonly isModified: boolean;
}

export interface Student {
  readonly id: StudentId;
  /** "Teddy Okafor": the preferred name, then the last name. */
  readonly name: string;
  readonly shortName: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly pronouns: string;
  /** Their school's number for them, '' when not set. */
  readonly number: string;
  readonly flagged: boolean;
  /** The letters and the colour of their picture: the same two on every screen. */
  readonly initials: string;
  readonly colour: string;
  readonly designations: readonly Designation[];
}

export type StudentOrder = 'lastName' | 'firstName' | 'proficiency' | 'gradeLow' | 'missing' | 'flagged';

/** A student keeps one colour, and so does a class, worked out from the id. */
function colourOf(id: StudentId | ClassId): string {
  let sum = 0;
  for (let i = 0; i < id.length; i += 1) sum = ((sum << 5) - sum + id.charCodeAt(i)) | 0;
  return _AVATAR_COLORS[Math.abs(sum) % _AVATAR_COLORS.length] ?? '';
}

/** Those of `codes` there are. */
function toDesignations(codes: unknown): readonly Designation[] {
  return listOf(codes).flatMap(value => {
    const code = textOf(value);
    const { level, iep, modified, ...info } = fieldsOf(designationInfo(code));
    const name = textOf(info['name']);
    const marks = { needsIep: Boolean(iep), isModified: Boolean(modified) };
    const words = [`${code} — ${name}`, iep && 'IEP', modified && 'Modified'].filter(Boolean).join(' · ');
    return name ? [{ code, name, words, isLowIncidence: (numberOf(level) ?? 0) > 0, ...marks }] : [];
  });
}

export { colourOf, toDesignations };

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
  [...layer().students.list(classId)].sort(order === 'firstName' ? byFirst : byLastName);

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

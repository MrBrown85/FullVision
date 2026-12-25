// Class Settings' Students tab: each student as the table shows them, and what is typed there. Every save goes out as
// the whole class list (saveStudents), which sends only what changed.
import { may } from './access.ts';
import { kept, rowKeyOf } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { ClassId, StudentId } from './ids.ts';
import { studentIdNow, toStudentId } from './ids.ts';
import './layer.ts';
import { BC_DESIGNATIONS, PRONOUNS_OPTIONS, SUPPORT_FLAGS } from '../shared/constants.ts';
import { getStudents, saveStudents } from '../shared/data-roster.ts';
import { sortStudents } from '../shared/data-shape-upgrades.ts';
import { fullName } from '../shared/data-utilities.ts';
import type { Designation } from './students.ts';
import { toDesignations } from './students.ts';

const ELL = 'ELL';

/** What is typed about a student, and where the data layer keeps each. */
const TYPED = {
  lastName: 'lastName',
  firstName: 'firstName',
  preferred: 'preferred',
  pronouns: 'pronouns',
  number: 'studentNumber',
  born: 'dateOfBirth',
} as const;
export type StudentDetail = 'lastName' | 'firstName' | 'preferred' | 'pronouns' | 'number' | 'born';
export type StudentSort = 'lastName' | 'firstName';
/** 'not saved': the student is not in the class, or its list can't be read whole. */
export type StudentRefusal = 'not allowed' | 'blank first name' | 'not saved';

export interface StudentRow {
  readonly id: StudentId;
  /** The row's own name, which stays when the server names a new student (rowKeyOf). */
  readonly key: string;
  /** "Rowan Fairweather": the first name, then the last. */
  readonly fullName: string;
  readonly lastName: string;
  readonly firstName: string;
  readonly preferred: string;
  readonly pronouns: string;
  readonly number: string;
  /** The day they were born, as 2012-03-04. '' when not set. */
  readonly born: string;
  /** The Ministry's, in the order they were given. */
  readonly designations: readonly Designation[];
  readonly ell: boolean;
}

/** The Ministry's. */
export const readDesignations = kept((): readonly Designation[] => toDesignations(Object.keys(BC_DESIGNATIONS)));
/** The listed ones. Any other words can be typed. */
export const readPronouns = (): readonly string[] => PRONOUNS_OPTIONS;

function toRow(row: unknown): StudentRow {
  const student = fieldsOf(row);
  const id = toStudentId(student['id']);
  const codes = listOf(student['designations']);
  const [lastName, firstName] = [textOf(student['lastName']), textOf(student['firstName'])];
  return {
    id,
    key: rowKeyOf(id),
    fullName: fullName({ firstName, lastName }),
    lastName,
    firstName,
    preferred: textOf(student['preferred']),
    pronouns: textOf(student['pronouns']),
    number: textOf(student['studentNumber']),
    born: textOf(student['dateOfBirth']),
    designations: toDesignations(codes.filter(code => code !== ELL)),
    ell: codes.includes(ELL),
  };
}

/** The class's students in the table's order. Withdrawn students are not among them. */
export const readStudentRows = kept((classId: ClassId, order: StudentSort): readonly StudentRow[] =>
  listOf(sortStudents(listOf(getStudents(classId)).filter(isKept), order)).map(toRow),
);

/** A student as the data layer keeps them: an id, and whatever else it holds of them. */
type Kept = Readonly<Record<string, unknown>> & { readonly id: string };
const isKept = (row: unknown): row is Kept => typeof fieldsOf(row)['id'] === 'string';

/** Saves the class list with one student changed. `to` answers why not, or null when there is nothing to save. */
function change(
  classId: ClassId,
  studentId: StudentId,
  to: (student: Kept) => Kept | StudentRefusal | null,
): StudentRefusal | null {
  if (!may(classId, 'manage')) return 'not allowed';
  const all = listOf(getStudents(classId));
  const students = all.filter(isKept);
  const was = students.find(({ id }) => id === studentIdNow(studentId));
  // A student left out of the list that is saved is withdrawn.
  if (!was || students.length < all.length) return 'not saved';
  const now = to(was);
  if (now === null || typeof now === 'string') return now;
  // The outbox sends it, and the sync dot says if it can't.
  saveStudents(
    classId,
    students.map(student => (student === was ? now : student)),
  )?.catch(() => {});
  return null;
}

/** Null when it is saved, trimmed, or was the same already. Everything but the first name can be emptied. */
export function saveStudentDetail(
  classId: ClassId,
  studentId: StudentId,
  detail: StudentDetail,
  typed: string,
): StudentRefusal | null {
  const [text, key] = [typed.trim(), TYPED[detail]];
  return change(classId, studentId, was => {
    if (text === textOf(was[key])) return null;
    if (detail === 'firstName' && !text) return 'blank first name';
    const now = { ...was, [key]: text };
    if (detail !== 'firstName' && detail !== 'lastName') return now;
    return { ...now, sortName: `${textOf(now['lastName'])} ${textOf(now['firstName'])}`.trim() };
  });
}

/** All of a student's details at once, as Edit Student has them. `codes`: their designations and language supports. */
export interface StudentDetails extends Readonly<Record<StudentDetail, string>> {
  readonly codes: readonly string[];
}

/** A support flag or a designation there is to give, with what it means. */
export interface GivenCode {
  readonly code: string;
  readonly name: string;
  readonly about: string;
}

const codesIn = (all: Readonly<Record<string, unknown>>): readonly GivenCode[] =>
  Object.entries(all).map(([code, value]) => {
    const { name, desc } = fieldsOf(value);
    return { code, name: textOf(name), about: textOf(desc) };
  });

/** The language supports, and the Ministry's designations. */
export const readCodes = kept(() => ({
  supports: codesIn(SUPPORT_FLAGS),
  designations: codesIn(BC_DESIGNATIONS),
}));

/** Null when the student isn't in the class. */
export const readStudentDetails = kept((classId: ClassId, studentId: StudentId): StudentDetails | null => {
  const row = listOf(getStudents(classId))
    .map(fieldsOf)
    .find(({ id }) => id === studentId);
  if (!row) return null;
  const typed = (detail: StudentDetail) => textOf(row[TYPED[detail]]);
  return {
    lastName: typed('lastName'),
    firstName: typed('firstName'),
    preferred: typed('preferred'),
    pronouns: typed('pronouns'),
    number: typed('number'),
    born: typed('born'),
    codes: listOf(row['designations']).map(textOf),
  };
});

/** What was typed, over what is there now: a detail left as it was `from` the start is not written over a newer one. */
function typedOver(typed: StudentDetails, from: StudentDetails, now: StudentDetails): StudentDetails {
  const newest = (detail: StudentDetail) => (typed[detail] === from[detail] ? now : typed)[detail];
  return {
    lastName: newest('lastName'),
    firstName: newest('firstName'),
    preferred: newest('preferred'),
    pronouns: newest('pronouns'),
    number: newest('number'),
    born: newest('born'),
    codes: typed.codes.join() === from.codes.join() ? now.codes : typed.codes,
  };
}

/** Null when they are saved. `from`: what the box started with, so only what was changed in it is saved. */
export function saveStudentDetails(
  classId: ClassId,
  studentId: StudentId,
  typed: StudentDetails,
  from?: StudentDetails,
): StudentRefusal | null {
  const now = from && readStudentDetails(classId, studentIdNow(studentId));
  const { codes, ...details } = from && now ? typedOver(typed, from, now) : typed;
  return change(classId, studentId, ({ designation: _old, ...was }) => {
    const [firstName, lastName] = [details.firstName.trim(), details.lastName.trim()];
    if (!firstName) return 'blank first name';
    return {
      ...was,
      firstName,
      lastName,
      preferred: details.preferred.trim(),
      pronouns: details.pronouns.trim(),
      studentNumber: details.number.trim(),
      dateOfBirth: details.born.trim(),
      designations: [...codes],
      sortName: `${lastName} ${firstName}`.trim(),
    };
  });
}

/** Gives a student a designation or a language support, or takes it away. One they have is not given twice. */
export function setDesignation(
  classId: ClassId,
  studentId: StudentId,
  code: string,
  has: boolean,
): StudentRefusal | null {
  return change(classId, studentId, ({ designation: old, ...was }) => {
    const others = listOf(was['designations']).filter(each => each !== code);
    const now = { ...was, designations: has ? [...others, code] : others };
    // As today: the tick for ELL leaves the old single designation where it is, and the chips drop it.
    return code === ELL && old !== undefined ? { ...now, designation: old } : now;
  });
}

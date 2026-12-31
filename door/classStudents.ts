// Class Settings' Students tab: each student as the table shows them, and what is typed there.
import type { Fields } from '../layer/fields.ts';
import { isSame } from '../layer/change.ts';
import { fullName } from '../shared/data-utilities.ts';
import { may } from './access.ts';
import { kept } from './changes.ts';
import type { ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import type { Designation } from './students.ts';
import { rowsByName, toDesignations } from './students.ts';
import { fieldsOf, textOf } from '../data-api/check.ts';
import { BC_DESIGNATIONS, PRONOUNS_OPTIONS, SUPPORT_FLAGS } from '../shared/constants.ts';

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

const ELL = 'ELL';

type Row = ReturnType<typeof rowsByName>[number];

type Kept = Partial<Fields<'person'> & Pick<Fields<'student'>, 'designations'>>;

/** What is typed about a student, and where the layer keeps each. */
const TYPED = {
  lastName: 'lastName',
  firstName: 'firstName',
  preferred: 'preferred',
  pronouns: 'pronouns',
  number: 'schoolNumber',
  born: 'born',
} as const satisfies Record<StudentDetail, keyof Row>;

const keptAs = (detail: StudentDetail, text: string): Kept => ({
  [TYPED[detail]]: detail === 'born' ? text.trim() || null : text.trim(),
});

const toRow = (row: Row): StudentRow => ({
  id: row.id,
  key: row.id,
  fullName: fullName(row),
  lastName: row.lastName,
  firstName: row.firstName,
  preferred: row.preferred,
  pronouns: row.pronouns,
  number: row.schoolNumber,
  born: row.born ?? '',
  designations: toDesignations(row.designations.filter(code => code !== ELL)),
  ell: row.designations.includes(ELL),
});

/** The class's students in the table's order. Withdrawn students are not among them. */
export const readStudentRows = kept((classId: ClassId, order: StudentSort): readonly StudentRow[] =>
  rowsByName(classId, order).map(toRow),
);

const rowOf = (classId: ClassId, id: StudentId): Row | undefined =>
  rowsByName(classId, 'lastName').find(each => each.id === id);

/** Saves what differs of these. */
function change(classId: ClassId, id: StudentId, to: (row: Row) => Kept): StudentRefusal | null {
  if (!may(classId, 'manage')) return 'not allowed';
  const row = rowOf(classId, id);
  if (!row) return 'not saved';
  const its: Readonly<Record<string, unknown>> = { ...row };
  const puts: Kept = Object.fromEntries(
    Object.entries(to(row)).filter(([field, put]) => JSON.stringify(its[field]) !== JSON.stringify(put)),
  );
  if (!Object.keys(puts).length) return null;
  return layer().students.set(classId, id, puts) ? null : 'blank first name';
}

/** Null when it is saved, trimmed, or was the same already. Everything but the first name can be emptied. */
export const saveStudentDetail = (
  classId: ClassId,
  studentId: StudentId,
  detail: StudentDetail,
  typed: string,
): StudentRefusal | null => change(classId, studentId, () => keptAs(detail, typed));

/** Null when the student isn't in the class. */
export const readStudentDetails = kept((classId: ClassId, studentId: StudentId): StudentDetails | null => {
  const row = rowOf(classId, studentId);
  if (!row) return null;
  return {
    lastName: row.lastName,
    firstName: row.firstName,
    preferred: row.preferred,
    pronouns: row.pronouns,
    number: row.schoolNumber,
    born: row.born ?? '',
    codes: row.designations,
  };
});

const DETAILS = ['lastName', 'firstName', 'preferred', 'pronouns', 'number', 'born'] as const;

/** Null when they are saved. `from`: what the box started with. A detail left as it was then is not written over a newer
    one. */
export const saveStudentDetails = (
  classId: ClassId,
  studentId: StudentId,
  typed: StudentDetails,
  from?: StudentDetails,
): StudentRefusal | null =>
  change(classId, studentId, () =>
    DETAILS.filter(detail => typed[detail] !== from?.[detail]).reduce<Kept>(
      (puts, detail) => ({ ...puts, ...keptAs(detail, typed[detail]) }),
      isSame(typed.codes, from?.codes) ? {} : { designations: [...typed.codes] },
    ),
  );

/** Gives a student a designation or a language support, or takes it away. One they have is not given twice. */
export const setDesignation = (
  classId: ClassId,
  studentId: StudentId,
  code: string,
  has: boolean,
): StudentRefusal | null =>
  change(classId, studentId, ({ designations }) => {
    const others = designations.filter(each => each !== code);
    return { designations: has ? [...others, code] : others };
  });

// A class's students as every screen lists them, and the flag beside a name.
import { may } from './access.ts';
import { kept } from './changes.ts';
import { fieldsOf, handBack, listOf, numberOf, textOf } from './check.ts';
import type { ClassId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import { _AVATAR_COLORS, designationInfo } from '../shared/constants.ts';
import { getStudents } from '../shared/data-roster.ts';
import { sortStudents } from '../shared/data-shape-upgrades.ts';
import { getFlags, toggleFlag } from '../shared/data-student-records.ts';
import { displayName, displayNameFirst, initials } from '../shared/data-utilities.ts';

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
export function colourOf(id: StudentId | ClassId): string {
  let sum = 0;
  for (let i = 0; i < id.length; i += 1) sum = ((sum << 5) - sum + id.charCodeAt(i)) | 0;
  return _AVATAR_COLORS[Math.abs(sum) % _AVATAR_COLORS.length] ?? '';
}

/** Those of `codes` there are. */
export function toDesignations(codes: unknown): readonly Designation[] {
  return listOf(codes).flatMap(value => {
    const code = textOf(value);
    const { level, iep, modified, ...info } = fieldsOf(designationInfo(code));
    const name = textOf(info['name']);
    const marks = { needsIep: Boolean(iep), isModified: Boolean(modified) };
    const words = [`${code} — ${name}`, iep && 'IEP', modified && 'Modified'].filter(Boolean).join(' · ');
    return name ? [{ code, name, words, isLowIncidence: (numberOf(level) ?? 0) > 0, ...marks }] : [];
  });
}

function toStudent(row: unknown, flags: Readonly<Record<string, unknown>>): Student {
  const student = fieldsOf(row);
  const firstName = textOf(student['firstName']);
  const lastName = textOf(student['lastName']);
  const names = { firstName, lastName, preferred: textOf(student['preferred']) };
  const id = toStudentId(student['id']);
  return {
    id,
    name: textOf(displayName(names)),
    shortName: textOf(displayNameFirst(names)),
    firstName,
    lastName,
    pronouns: textOf(student['pronouns']),
    number: textOf(student['studentNumber']),
    flagged: Boolean(flags[id]),
    initials: textOf(initials(names)),
    colour: colourOf(id),
    designations: toDesignations(student['designations']),
  };
}

/** Students who tie keep last-name order. By grade, it goes by the grades in use: `readStudents` is the one to ask for. */
export function studentsInOrder(classId: ClassId, order: StudentOrder): readonly Student[] {
  const flags = fieldsOf(getFlags(classId));
  const byLast = sortStudents(handBack([...listOf(getStudents(classId))]), 'lastName', classId);
  const rows = order === 'lastName' ? byLast : sortStudents(byLast, order, classId);
  return listOf(rows).map(row => toStudent(row, flags));
}

export const readStudents = kept((classId: ClassId, order: StudentOrder): readonly Student[] =>
  studentsInOrder(classId, order),
);

/** The class in the order they were added, or by this with those who tie in that order, as the phone app lists them. */
export const readStudentsAsAdded = kept(
  (classId: ClassId, order: 'added' | 'proficiency' | 'missing'): readonly Student[] => {
    const [flags, added] = [fieldsOf(getFlags(classId)), listOf(getStudents(classId))];
    const rows = order === 'added' ? added : sortStudents(handBack([...added]), order, classId);
    return listOf(rows).map(row => toStudent(row, flags));
  },
);

/** The whole class, by last name, for the reads that hand it back to calc.ts. Not for a screen. */
export const everyone = (classId: ClassId) => readStudents(classId, 'lastName').map(({ id }) => ({ id }));

/** Flags a student in the class list, or takes the flag off. */
export function setFlagged(classId: ClassId, studentId: StudentId, flagged: boolean): void {
  const student = readStudents(classId, 'lastName').find(({ id }) => id === studentId);
  if (!may(classId, 'edit') || !student || student.flagged === flagged) return;
  // The outbox sends it, and the sync dot says if it can't.
  toggleFlag(classId, studentId).catch(() => {});
}

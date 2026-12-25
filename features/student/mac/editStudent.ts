// Edit Student in one answer: what is on file, and what there is to choose from.
import type { GivenCode, StudentRefusal } from '../../../data-api/classStudents.ts';
import { readCodes, readPronouns, readStudentDetails, saveStudentDetails } from '../../../data-api/classStudents.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';

export interface DetailsTyped {
  readonly firstName: string;
  readonly lastName: string;
  readonly preferred: string;
  readonly pronouns: string;
  readonly number: string;
  /** "2012-03-04", '' when not set. */
  readonly born: string;
  readonly codes: readonly string[];
}

interface EditStudent {
  readonly details: DetailsTyped;
  /** Pronouns typed in the roster that aren't in the list stay a choice. */
  readonly pronouns: readonly string[];
  readonly supports: readonly GivenCode[];
  readonly designations: readonly GivenCode[];
}

/** Null when the student isn't in the class. */
export function readEditStudent(classId: ClassId, studentId: StudentId): EditStudent | null {
  const details = readStudentDetails(classId, studentId);
  if (!details) return null;
  const pronouns = [...new Set([...readPronouns(), details.pronouns])].filter(Boolean);
  return { details, pronouns, ...readCodes() };
}

/** Null when they are saved. `from`: what the box started with, so only what was changed in it is. */
export const detailsSaved = (
  classId: ClassId,
  studentId: StudentId,
  typed: DetailsTyped,
  from: DetailsTyped,
): StudentRefusal | null => saveStudentDetails(classId, studentId, typed, from);

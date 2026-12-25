// Choosing the student by hand: who fits the letters typed, and what Return does.
import { plainName } from '../../../data-api/addWork.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import { namedWords } from './match.ts';

/** A student to choose. */
export interface StudentChoice {
  /** Stays when the server names a new student. */
  readonly key: string;
  readonly studentId: StudentId;
  readonly name: string;
  /** Said after the name when there are two classes. '' with one. */
  readonly className: string;
}

/** Any part of the name that starts with the letters fits. Nothing typed fits everyone. */
export function studentsFor(students: readonly StudentChoice[], typed: string): readonly StudentChoice[] {
  const letters = plainName(typed).trim();
  return students.filter(({ name }) => {
    const plain = plainName(name);
    return plain.startsWith(letters) || plain.split(/\s+/).some(part => part.startsWith(letters));
  });
}

/** What Return does. */
export interface ReturnPress {
  /** Only when one student fits, never the first of several. */
  readonly studentId: StudentId | null;
  /** Why nobody was chosen. */
  readonly said: string;
}

export function returnPressed(students: readonly StudentChoice[], typed: string): ReturnPress {
  const fit = typed.trim() ? studentsFor(students, typed) : [];
  const [first] = fit;
  if (!first) return { studentId: null, said: '' };
  if (fit.length === 1) return { studentId: first.studentId, said: '' };
  const isOneName = fit.every(({ name }) => plainName(name) === plainName(first.name));
  const why = isOneName ? namedWords(fit.length, first.name) : 'More than one student could fit.';
  return { studentId: null, said: `${why} Choose one.` };
}

// The Students tab's words and rules: its boxes, who Find a Student shows, the note beside it, and where a row stays.
import type { StudentDetail, StudentRow } from '../../../data-api/classStudents.ts';
import type { StudentId } from '../../../data-api/ids.ts';

/** A row's boxes, in order. `says` is what a screen reader hears before the student's name. */
export const BOXES: readonly { readonly id: StudentDetail; readonly head: string; readonly says: string }[] = [
  { id: 'lastName', head: 'Last Name', says: 'Last name' },
  { id: 'firstName', head: 'First Name', says: 'First name' },
  { id: 'preferred', head: 'Preferred', says: 'Preferred name' },
  { id: 'pronouns', head: 'Pronouns', says: 'Pronouns' },
  { id: 'number', head: 'Student Number', says: 'Student number' },
  { id: 'born', head: 'Date of Birth', says: 'Date of birth' },
];

/** "First name, Rowan Fairweather" */
export const says = (what: string, of: StudentRow): string => `${what}, ${of.fullName}`;

/** The students whose first, last or preferred name has what was typed in it. */
export function found(rows: readonly StudentRow[], typed: string): readonly StudentRow[] {
  const words = typed.trim().toLowerCase();
  return rows.filter(row => `${row.firstName} ${row.lastName} ${row.preferred}`.toLowerCase().includes(words));
}

/** "3 with designations · 2 ELL", leaving out a count of none. */
export function studentsNote(rows: readonly StudentRow[]): string {
  const designated = rows.filter(row => row.designations.length).length;
  const ell = rows.filter(row => row.ell).length;
  return [designated && `${designated} with designations`, ell && `${ell} ELL`].filter(Boolean).join(' · ');
}

/** The rows in the places they had, so a student whose name is being changed stays under the cursor. Null when someone
    joined or left: the table is put in order again then, as it is when a sort button is pressed. */
export function inPlace(places: readonly StudentId[], rows: readonly StudentRow[]): readonly StudentRow[] | null {
  const placed = places.flatMap(id => rows.find(row => row.id === id) ?? []);
  return places.length === rows.length && placed.length === rows.length ? placed : null;
}

/** "Added Rowan Fairweather. Type the next student, or press Escape to close." */
export const addedNote = (typed: Pick<StudentRow, 'firstName' | 'lastName' | 'preferred'>): string =>
  `Added ${`${typed.preferred.trim() || typed.firstName.trim()} ${typed.lastName.trim()}`.trim()}. Type the next student, or press Escape to close.`;

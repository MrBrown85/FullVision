// The one check for a student's name in words that will be offered for someone else, or kept for every class.
import { blankName } from '../../../data-api/keptComments.ts';
import type { Student } from '../../../data-api/students.ts';

/** In small letters, an accent typed on its own joined to its letter, and one kind of apostrophe. */
const plain = (words: string): string => words.normalize('NFC').toLowerCase().replaceAll('’', "'");

/** Whether the words name anyone in the class, by a whole first, preferred or last name. */
export function namesSomeone(words: string, students: readonly Student[]): boolean {
  const said = plain(words);
  return students
    .flatMap(({ firstName, shortName, lastName }) => [firstName, shortName, lastName].map(plain))
    .some(name => said.includes(name) && blankName(said, name) !== said);
}

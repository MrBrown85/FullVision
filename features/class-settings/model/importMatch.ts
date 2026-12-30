// Import Roster: who each row of a class list is. By student number first, among the class and those withdrawn from it.
// Then by name, unless the two have different numbers: only the teacher knows whether that is one student or two.
import type { StudentRow } from '../../../data-api/classStudents.ts';
import type { Withdrawn } from '../../../data-api/enrolment.ts';
import type { ListedStudent } from './listStudents.ts';

/** What the teacher said of a row, by its number in the spreadsheet. */
export type Answers = ReadonlyMap<number, 'same' | 'new'>;

/** The student a row may be: in the class, or withdrawn from it. */
export interface Known {
  readonly key: string;
  readonly name: string;
  readonly number: string;
  /** The only name a list may have given for them: '' when they have a first name of their own. */
  readonly only: string;
  readonly row: StudentRow | null;
  readonly withdrawn: Withdrawn | null;
}

export interface MatchedRow {
  readonly student: ListedStudent;
  readonly known: Known;
}
/** The same name with a different number. Until it is answered, nothing is done with the row. */
export interface AskedRow extends MatchedRow {
  readonly answer: 'same' | 'new' | null;
}

const plain = (text: string): string => text.trim().toLowerCase();
/** One with only a last name goes by what they are called too, as they are saved. */
export const nameSaid = ({
  firstName,
  lastName,
  preferred,
}: Pick<ListedStudent, 'firstName' | 'lastName' | 'preferred'>): string =>
  `${firstName || preferred} ${lastName}`.trim();

/** One a list gave only a last name was saved by it, or with what they are called as their first name. */
const onlyName = ({ firstName, lastName, preferred }: StudentRow): string =>
  !lastName ? firstName : firstName === preferred ? lastName : '';

const knownIn = (roster: readonly StudentRow[], withdrawn: readonly Withdrawn[]): readonly Known[] => [
  ...roster.map(row => ({
    key: row.key,
    name: nameSaid(row),
    only: onlyName(row),
    number: row.number,
    row,
    withdrawn: null,
  })),
  ...withdrawn.map(each => ({ ...each, key: `withdrawn-${each.id}`, only: '', row: null, withdrawn: each })),
];

export function matchRows(
  students: readonly ListedStudent[],
  roster: readonly StudentRow[],
  withdrawn: readonly Withdrawn[],
  answers: Answers,
) {
  const all = knownIn(roster, withdrawn);
  const matched = new Map<Known, ListedStudent>();
  const asked: AskedRow[] = [];
  const fresh: ListedStudent[] = [];
  const byNumber = (student: ListedStudent) =>
    student.number ? all.find(({ number }) => plain(number) === plain(student.number)) : undefined;
  for (const student of students) {
    const known = byNumber(student);
    if (known && !matched.has(known)) matched.set(known, student);
  }
  const isFree = (each: Known): boolean => !matched.has(each) && !asked.some(row => row.known === each);
  const settle = (student: ListedStudent, known: Known): void => {
    if (!student.number || !known.number) return void matched.set(known, student);
    const answer = answers.get(student.line) ?? null;
    asked.push({ student, known, answer });
    if (answer === 'same') matched.set(known, student);
    if (answer === 'new') fresh.push(student);
  };
  const unknown: ListedStudent[] = [];
  for (const student of students) {
    if (byNumber(student)) continue;
    const named = all.filter(({ name }) => plain(name) === plain(nameSaid(student)));
    const known = named.find(isFree);
    if (known) settle(student, known);
    // A second row for a student already found says nothing new, unless its number says it is someone else.
    else if (!named.length || student.number) unknown.push(student);
  }
  // With only a last name, what they are called may have come or gone since. Classmates known by a whole name are found first.
  for (const student of unknown) {
    const isOnly = ({ only }: Known): boolean => only !== '' && plain(only) === plain(student.lastName);
    const [known, another] = student.firstName ? [] : all.filter(each => isFree(each) && isOnly(each));
    // Many are called by their first name, so one last name can be two students, and a guess would put one's details on
    // the other. Two different numbers ask. Otherwise only one with no other name is surely the same.
    const isSure = known && plain(known.name) === plain(known.only);
    if (known && !another && (isSure || (student.number && known.number))) settle(student, known);
    else fresh.push(student);
  }
  const inOrder = students.filter(student => fresh.includes(student));
  return { matched: [...matched].map(([known, student]): MatchedRow => ({ known, student })), asked, fresh: inOrder };
}

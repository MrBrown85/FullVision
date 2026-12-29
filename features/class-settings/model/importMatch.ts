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

const knownIn = (roster: readonly StudentRow[], withdrawn: readonly Withdrawn[]): readonly Known[] => [
  ...roster.map(row => ({ key: row.key, name: nameSaid(row), number: row.number, row, withdrawn: null })),
  ...withdrawn.map(each => ({ ...each, key: `withdrawn-${each.id}`, row: null, withdrawn: each })),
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
  for (const student of students) {
    if (byNumber(student)) continue;
    const named = all.filter(({ name }) => plain(name) === plain(nameSaid(student)));
    const known = named.find(each => !matched.has(each) && !asked.some(row => row.known === each));
    if (!known) {
      // A second row for a student already found says nothing new, unless its number says it is someone else.
      if (!named.length || student.number) fresh.push(student);
    } else if (!student.number || !known.number) matched.set(known, student);
    else {
      const answer = answers.get(student.line) ?? null;
      asked.push({ student, known, answer });
      if (answer === 'same') matched.set(known, student);
      if (answer === 'new') fresh.push(student);
    }
  }
  return { matched: [...matched].map(([known, student]): MatchedRow => ({ known, student })), asked, fresh };
}

// Import Roster: whether a new name in the file is really that student's. A number typed wrong, in the class or in the file,
// finds the wrong student, whose grades would then stand under somebody else's name, on their report and their page. A
// name that may be somebody else's waits for the teacher to tick it.
import type { StudentRow } from '../../../data-api/classStudents.ts';
import type { MatchedRow } from './importMatch.ts';
import { nameSaid } from './importMatch.ts';
import type { ListedStudent } from './listStudents.ts';

type Named = Pick<ListedStudent, 'firstName' | 'lastName' | 'preferred'>;
interface Renamed {
  readonly row: StudentRow;
  readonly student: ListedStudent;
}

const plain = (text: string): string => text.trim().toLowerCase();
export const isSameName = (one: Named, other: Named): boolean => plain(nameSaid(one)) === plain(nameSaid(other));

/** "Sam" and "Samantha". */
const isLonger = (one: string, other: string): boolean => one.startsWith(other) || other.startsWith(one);

/** What two names have in common, as it starts or ends a whole name, and whether the rest is a longer or shorter form. Null
    for nothing. */
function sharedBy(was: Named, now: Named) {
  const [first, last] = [plain(was.firstName), plain(was.lastName)];
  const [newFirst, newLast] = [plain(now.firstName), plain(now.lastName)];
  // A list may have given only their last name, which was saved as their first.
  if (!last) return first === newLast ? { has: (name: string) => name.endsWith(` ${newLast}`), isAlike: true } : null;
  if (last === newLast) return { has: (name: string) => name.endsWith(` ${last}`), isAlike: isLonger(first, newFirst) };
  if (first === newFirst)
    return { has: (name: string) => name.startsWith(`${first} `), isAlike: isLonger(last, newLast) };
  return null;
}
/** The same name, or a longer or shorter form of it. */
export const isAlike = (one: Named, other: Named): boolean =>
  isSameName(one, other) || sharedBy(one, other)?.isAlike === true;
const isThemselves = ({ known: { row, withdrawn }, student }: MatchedRow): boolean =>
  withdrawn !== null || (row !== null && isAlike(row, student));

/** The class, whom it had, and the rows of the file, each by whom it was found to be. */
interface Everyone {
  readonly roster: readonly StudentRow[];
  readonly withdrawn: readonly { readonly name: string }[];
  readonly students: readonly ListedStudent[];
  readonly matched: readonly MatchedRow[];
  /** Rows with a number an earlier one has: the same student again. */
  readonly repeats: readonly { readonly line: number; readonly with: ListedStudent | null }[];
}

/** Says of a rename whether the name may be somebody else's. */
export function doubtOf({ roster, withdrawn, students, matched, repeats }: Everyone) {
  const settled = matched.filter(isThemselves);
  return ({ row, student }: Renamed): boolean => {
    const again = repeats.filter(each => each.with?.line === student.line).map(({ line }) => line);
    const classmates = roster.filter(each => each !== row);
    const rows = students.filter(each => each !== student && !again.includes(each.line));
    const names = (list: readonly Named[]) => list.map(each => plain(nameSaid(each)));
    const gone = withdrawn.map(({ name }) => plain(name));
    // Somebody has the new name.
    if ([...names([...classmates, ...rows]), ...gone].includes(plain(nameSaid(student)))) return true;
    // The file has their own name on another row, which isn't that of a classmate with the same one.
    const isTheirs = (each: ListedStudent) =>
      isSameName(each, row) && !isSameName(each, student) && !settled.some(match => match.student === each);
    if (students.some(isTheirs)) return true;
    const shared = sharedBy(row, student);
    if (!shared) return true;
    if (shared.isAlike) return false;
    // "Bill Lee" is now "Thomas Lee": a legal name, or that of another Lee, who isn't found by their own name.
    const others = [
      ...names(classmates.filter(each => !settled.some(({ known }) => known.row === each))),
      ...names(rows.filter(each => !settled.some(match => match.student === each))),
      ...withdrawn
        .filter(each => !settled.some(({ known }) => known.withdrawn === each))
        .map(({ name }) => plain(name)),
    ];
    return others.some(shared.has);
  };
}

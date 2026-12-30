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

const wordsIn = (name: string): readonly string[] =>
  plain(name)
    .split(/[\s-]+/)
    .filter(Boolean);

/** One last name, or one that has gained or lost a part: "Fern" and "Fern-Ray", "Van Dyk" and "VanDyk". */
function isSameLast(one: string, other: string): boolean {
  const [words, others] = [wordsIn(one), wordsIn(other)];
  if (!words.length || !others.length) return !words.length && !others.length;
  const [fewer, more] = words.length < others.length ? [words, others] : [others, words];
  return words.join('') === others.join('') || fewer.every(word => more.includes(word));
}

/** Whether any word of the second's last name is in the first's, as "Kaur" is for "Kaur Gill" and "Kaur Sidhu". That is
    enough to doubt a rename, and too little to trust one. A part of a last name may stand with the first name. */
function hasLastWordOf({ firstName, lastName }: Named, other: Named): boolean {
  const words = [...wordsIn(firstName).slice(1), ...wordsIn(lastName)];
  return wordsIn(other.lastName).some(word => words.includes(word));
}

/** What one goes by first: with no first name of their own, what they are called. */
const firstOf = ({ firstName, preferred }: Named): string => plain(firstName || preferred);

/** The part two names share, and whether the rest is a longer or shorter form. Null for nothing. */
function sharedBy(one: Named, other: Named) {
  const [first, last] = [firstOf(one), plain(one.lastName)];
  const [otherFirst, otherLast] = [firstOf(other), plain(other.lastName)];
  // A list may have given only their last name, which was saved as their first.
  if (!last) return first === otherLast ? { part: 'last', isLonger: true } : null;
  if (isSameLast(last, otherLast)) return { part: 'last', isLonger: isLonger(first, otherFirst) };
  return first === otherFirst ? { part: 'first', isLonger: isLonger(last, otherLast) } : null;
}
/** The first name on one side is what they are called on the other. */
const isCalledSo = (one: Named, other: Named): boolean =>
  isSameLast(plain(one.lastName), plain(other.lastName)) &&
  [
    [one.preferred, other.firstName],
    [other.preferred, one.firstName],
  ].some(([called, first]) => called && first && plain(called) === plain(first));

/** The same name, or a longer or shorter form of it. */
export const isAlike = (one: Named, other: Named): boolean =>
  isSameName(one, other) || isCalledSo(one, other) || sharedBy(one, other)?.isLonger === true;

/** A withdrawn student has only a whole name here: it is parted where this one's is, else before its last word. */
function partedAs(name: string, { firstName, lastName }: Named): Named {
  const [whole, first, last] = [plain(name), plain(firstName), plain(lastName)];
  if (last && whole.endsWith(` ${last}`))
    return { firstName: whole.slice(0, -last.length - 1), lastName: last, preferred: '' };
  if (first && whole.startsWith(`${first} `))
    return { firstName: first, lastName: whole.slice(first.length + 1), preferred: '' };
  const words = whole.split(/\s+/);
  return { firstName: words.slice(0, -1).join(' '), lastName: words.at(-1) ?? '', preferred: '' };
}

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
  // Those found by their own name, and their rows. Of the rest, a number alone says who they are.
  const settled = matched.filter(({ known, student }) => isAlike(known.row ?? partedAs(known.name, student), student));
  const isSettled = (each: object) =>
    settled.some(({ known, student }) => [known.row, known.withdrawn, student].some(one => one === each));
  return ({ row, student }: Renamed): boolean => {
    const again = repeats.filter(each => each.with?.line === student.line).map(({ line }) => line);
    const here = [
      ...roster.filter(each => each !== row),
      ...students.filter(each => each !== student && !again.includes(each.line)),
    ];
    const gone = withdrawn.map(each => ({ ...partedAs(each.name, student), isFound: isSettled(each) }));
    if ([...here, ...gone].some(each => isSameName(each, student))) return true;
    // The file has their own name on another row, which isn't that of a classmate with the same one.
    const isTheirs = (each: ListedStudent) => isSameName(each, row) && !isSameName(each, student) && !isSettled(each);
    if (students.some(isTheirs)) return true;
    if (isCalledSo(row, student)) return false;
    const shared = sharedBy(row, student);
    if (!shared || [...here, ...gone].some(each => isAlike(each, student))) return true;
    // "Bill Lee" is now "Thomas Lee": his legal name, or another Lee's. The others with that name say which, once each is
    // found by their own. One withdrawn, and in no row, casts no doubt on a longer form.
    const others = [
      ...here.filter(each => !isSettled(each)),
      ...(shared.isLonger ? [] : gone.filter(each => !each.isFound)),
    ];
    return others.some(
      each =>
        sharedBy(each, student)?.part === shared.part ||
        (shared.part === 'last' && [student, row].some(name => hasLastWordOf(each, name))),
    );
  };
}

// Import Roster's plan: whom a class list adds, renames, updates and leaves out, and what in it needs a look. Nothing
// here stops an import, and nothing is saved until the teacher says so.
import type { StudentRow } from '../../../data-api/classStudents.ts';
import type { RosterChange, RosterImport } from '../../../data-api/importRoster.ts';
import type { Withdrawn } from '../../../data-api/enrolment.ts';
import { IMPORT_LABELS } from './importLabels.ts';
import type { Answers, AskedRow, MatchedRow } from './importMatch.ts';
import { matchRows, nameSaid } from './importMatch.ts';
import type { ReadList } from './listColumns.ts';
import type { Fixes, LeftOut, ListedStudent } from './listStudents.ts';
import { studentsIn } from './listStudents.ts';

export const counted = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;
/** "Grade, Block and Homeroom" */
export const listed = (words: readonly string[]): string =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;

/** Ticked or not, by key: it stays when a column is read another way. */
export type Ticks = ReadonlyMap<string, boolean>;
interface Tick {
  readonly key: string;
  readonly isOn: boolean;
}
export interface Added extends Tick {
  readonly student: ListedStudent;
}
interface Matched extends Tick {
  readonly row: StudentRow;
  readonly student: ListedStudent;
}
interface DetailChange {
  readonly name: string;
  readonly from: string;
  readonly to: string;
}
interface Updated extends Matched {
  readonly details: readonly DetailChange[];
}

/** Something in a row that was left out. `with`: the student whose number it repeats. */
export interface Trouble {
  readonly line: number;
  readonly what: LeftOut['what'] | 'number';
  readonly text: string;
  readonly student: ListedStudent;
  readonly with: ListedStudent | null;
}

export interface ImportPlan {
  readonly added: readonly Added[];
  /** Rows only the teacher can say are, or aren't, a student they have. */
  readonly asked: readonly AskedRow[];
  /** In the file, and withdrawn from the class: ticked, they are re-enrolled. */
  readonly returning: readonly (Tick & { readonly student: Withdrawn })[];
  readonly renamed: readonly Matched[];
  readonly updated: readonly Updated[];
  readonly missing: readonly (Tick & { readonly row: StudentRow })[];
  /** How many need nothing. */
  readonly same: number;
  readonly troubles: readonly Trouble[];
  /** Rows with no name, and what else is in each. */
  readonly unnamed: readonly { readonly line: number; readonly cells: readonly string[] }[];
}

const plain = (text: string): string => text.trim().toLowerCase();
/** The first row with a number keeps it. A later one goes in without, until it is fixed. */
function withoutRepeats(students: readonly ListedStudent[]) {
  const holders = new Map<string, ListedStudent>();
  const repeats: Trouble[] = [];
  const kept = students.map(student => {
    const { line, number: text } = student;
    const holder = text ? holders.get(plain(text)) : undefined;
    if (text && !holder) holders.set(plain(text), student);
    if (!holder) return student;
    const now = { ...student, number: '' };
    repeats.push({ line, what: 'number', text, student: now, with: holder });
    return now;
  });
  return { kept, repeats };
}

/** A detail the file fills and the class has differently. A blank clears nothing, and pronouns suggested by Gender never
    replace those on file. */
function detailsOf(row: StudentRow, student: ListedStudent): readonly DetailChange[] {
  const pairs = [
    ['Preferred Name', row.preferred, student.preferred],
    student.isFromGender
      ? [IMPORT_LABELS.fromGender, row.pronouns, row.pronouns || student.pronouns]
      : ['Pronouns', row.pronouns, student.pronouns],
    ['Student Number', row.number, student.number],
    ['Date of Birth', row.born, student.born],
  ] as const;
  const details = pairs.filter(([, from, to]) => to && to !== from).map(([name, from, to]) => ({ name, from, to }));
  const codes = newCodes(row, student);
  return codes.length ? [...details, { name: 'Designations', from: '', to: `+ ${codes.join(', ')}` }] : details;
}
function newCodes(row: StudentRow, student: ListedStudent): readonly string[] {
  const has = new Set([...row.designations.map(({ code }) => code), ...(row.ell ? ['ELL'] : [])]);
  return student.codes.filter(code => !has.has(code));
}

interface Pair {
  readonly row: StudentRow;
  readonly student: ListedStudent;
}
const pairsOf = (roster: readonly StudentRow[], matched: readonly MatchedRow[]): readonly Pair[] =>
  roster.flatMap(row => {
    const match = matched.find(({ known }) => known.row === row);
    return match ? [{ row, student: match.student }] : [];
  });
type Named = Pick<StudentRow, 'firstName' | 'lastName' | 'preferred'>;
const isSameName = (one: Named, other: Named): boolean => plain(nameSaid(one)) === plain(nameSaid(other));
type TickOf = (key: string, isUsually: boolean) => Tick;

/** Who has another name in the file. It comes unticked where a classmate or another row has it, or where the file has their
    own name too: a number typed wrong finds the wrong student, whose grades would then stand under that name. */
function namesChanged(
  pairs: readonly Pair[],
  roster: readonly StudentRow[],
  { kept, repeats }: ReturnType<typeof withoutRepeats>,
  tick: TickOf,
) {
  const isElsewhere = ({ row, student }: Pair): boolean => {
    // A row that repeats this one's number is the same student's.
    const again = repeats.filter(repeat => repeat.with?.line === student.line).map(({ line }) => line);
    const others = [...roster.filter(each => each !== row), ...kept.filter(({ line }) => !again.includes(line))];
    return others.some(other => other !== student && isSameName(other, student));
  };
  // The file still has their own name, on a row that isn't a classmate's of the same name.
  const isStillListed = ({ row, student }: Pair): boolean =>
    kept.some(
      other =>
        other !== student &&
        isSameName(other, row) &&
        !pairs.some(each => each.student === other && isSameName(each.row, row)),
    );
  const renamed = pairs
    .filter(({ row, student }) => student.firstName !== '' && !isSameName(row, student))
    .map(pair => {
      const isDoubted = isElsewhere(pair) || isStillListed(pair);
      return { ...pair, isDoubted, ...tick(`renamed-${pair.row.key}`, !isDoubted) };
    });
  return { renamed, doubted: renamed.filter(({ isDoubted, isOn }) => isDoubted && !isOn).map(({ row }) => row) };
}

/** Whom the class has, and had. */
interface ClassNow {
  readonly roster: readonly StudentRow[];
  readonly withdrawn: readonly Withdrawn[];
}

export function planImport(
  list: ReadList,
  fixes: Fixes,
  { roster, withdrawn }: ClassNow,
  ticks: Ticks,
  answers: Answers,
): ImportPlan {
  const read = studentsIn(list, fixes);
  const { kept, repeats } = withoutRepeats(read.students);
  const tick: TickOf = (key, isUsually) => ({ key, isOn: ticks.get(key) ?? isUsually });
  const { matched, asked, fresh } = matchRows(kept, roster, withdrawn, answers);
  const pairs = pairsOf(roster, matched);
  // Until the teacher says a doubted name is right, nothing else in its row is taken for that student's, nor is the student
  // added again from the row with their own name.
  const { renamed, doubted } = namesChanged(pairs, roster, { kept, repeats }, tick);
  const updated = pairs
    .map(pair => ({
      ...pair,
      ...tick(`updated-${pair.row.key}`, !doubted.includes(pair.row)),
      details: detailsOf(pair.row, pair.student),
    }))
    .filter(({ details }) => details.length);
  const changed = new Set([...renamed, ...updated].map(({ row }) => row.key));
  // One a row still asks about may be in the file.
  const isMissing = (row: StudentRow) =>
    ![...matched, ...asked.filter(({ answer }) => !answer)].some(({ known }) => known.row === row);
  const troubles = read.leftOut.flatMap(({ line, what, text }): readonly Trouble[] => {
    const student = kept.find(each => each.line === line);
    return student ? [{ line, what, text, student, with: null }] : [];
  });
  return {
    added: fresh.map(student => ({
      ...tick(`added-${student.line}`, !doubted.some(row => isSameName(row, student))),
      student,
    })),
    asked,
    returning: matched.flatMap(({ known }) =>
      known.withdrawn ? [{ ...tick(`returning-${known.withdrawn.id}`, false), student: known.withdrawn }] : [],
    ),
    renamed,
    updated,
    missing: roster.filter(isMissing).map(row => ({ row, ...tick(`missing-${row.key}`, false) })),
    same: pairs.filter(({ row }) => !changed.has(row.key)).length,
    troubles: [...troubles, ...repeats].sort((a, b) => a.line - b.line),
    unnamed: list.rows
      .filter(({ line }) => read.unnamed.includes(line))
      .map(({ line, cells }) => ({ line, cells: cells.filter(Boolean).slice(0, 4) })),
  };
}

/** A row with only the last name of a student in the class, listed with the new ones until it is said to be them. */
export const maybeNew = ({ asked }: ImportPlan): readonly AskedRow[] => asked.filter(({ isSameName }) => !isSameName);
/** How many are new, or may be. */
export const countNew = (plan: ImportPlan): number =>
  plan.added.length + maybeNew(plan).filter(({ answer }) => !answer).length;

export interface Counts {
  readonly added: number;
  readonly returned: number;
  readonly renamed: number;
  readonly updated: number;
  readonly withdrawn: number;
}
export function countPlan({ added, returning, renamed, updated, missing }: ImportPlan): Counts {
  const on = (list: readonly Tick[]) => list.filter(({ isOn }) => isOn).length;
  return {
    added: on(added),
    returned: on(returning),
    renamed: on(renamed),
    updated: on(updated),
    withdrawn: on(missing),
  };
}

/** What Add or Save saves: only what is ticked. */
export function wantedOf({ added, returning, renamed, updated, missing }: ImportPlan): RosterImport {
  const names = renamed
    .filter(({ isOn }) => isOn)
    .map(({ row, student: { firstName, lastName } }): RosterChange => {
      return { id: row.id, details: { firstName, lastName }, codes: [] };
    });
  const details = updated
    .filter(({ isOn }) => isOn)
    .map(({ row, student }): RosterChange => {
      const { preferred, number, born, isFromGender } = student;
      const pronouns = isFromGender && row.pronouns ? '' : student.pronouns;
      const filled = Object.entries({ preferred, pronouns, number, born }).filter(([, text]) => text);
      return { id: row.id, details: Object.fromEntries(filled), codes: newCodes(row, student) };
    });
  const both = details.map(change => {
    const name = names.find(({ id }) => id === change.id);
    return name ? { ...change, details: { ...change.details, ...name.details } } : change;
  });
  return {
    added: added.filter(({ isOn }) => isOn).map(({ student }) => ({ ...student })),
    changed: [...both, ...names.filter(({ id }) => !both.some(change => change.id === id))],
    returned: returning.filter(({ isOn }) => isOn).map(({ student }) => student.id),
    withdrawn: missing.filter(({ isOn }) => isOn).map(({ row }) => row.id),
  };
}

/** Who goes in with a birthday or a number to fill in later. */
export const blanksIn = ({ troubles, added }: ImportPlan): readonly Trouble[] =>
  troubles.filter(
    ({ what, line }) =>
      (what === 'date' || what === 'number') && added.some(({ isOn, student }) => isOn && student.line === line),
  );

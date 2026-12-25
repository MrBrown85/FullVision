// What each column of a class list holds: known by its heading, in any order, or guessed from what is in it.
import { toDesignations } from '../../../data-api/students.ts';
import type { FileRow } from './listCells.ts';
import type { DateOrder } from './listDates.ts';
import { orderOf } from './listDates.ts';

/** What is read from a column. `email` is known so it can be left out: no email address is kept. */
export type Held = (typeof HEADINGS)[number][0];

export interface Column {
  readonly heading: string;
  /** Null for a column FullVision leaves out. */
  readonly holds: Held | null;
  /** 'place' in a file with no headings, 'chosen' by the teacher. */
  readonly knownBy: 'heading' | 'guess' | 'place' | 'chosen' | null;
  /** It looks like designations. They are never taken by a guess. */
  readonly mayBeDesignations: boolean;
  readonly dates: DateOrder;
}

export interface ReadList {
  readonly columns: readonly Column[];
  readonly rows: readonly FileRow[];
  /** Its headings are MyEducation BC's. */
  readonly isMyEd: boolean;
}

const EMAILS =
  'email|student email|school email|e-mail|email address|primary email|parent email|guardian email|parent 1 email|' +
  'guardian 1 email|parent/guardian email|contact email|family email|parent email 2|guardian email 2|parent 2 email|' +
  'guardian 2 email|second parent email';
const HEADINGS = [
  ['lastName', 'last|last name|lastname|surname|legal surname|legal last name|family name'],
  ['firstName', 'first|first name|firstname|given name|legal first name|legal given name'],
  ['fullName', 'name|student name|full name|student'],
  ['preferred', 'preferred|preferred name|usual first name|usual name|nickname|goes by'],
  ['pronouns', 'pronouns|pronoun'],
  ['number', 'student number|studentnumber|student #|student no|student id|pupil #|pupil number|pupil no|local id'],
  ['born', 'dob|date of birth|birth date|birthdate|birthday'],
  ['email', EMAILS],
  ['designations', 'designation|designations|special ed|special education|special ed category'],
  ['ell', 'ell|esl|ell status|esl status|english language learner'],
  ['gender', 'gender|sex'],
] as const;
/** Often in a class list, and not kept. Known, so what is in them is never guessed at. */
const NOT_KEPT =
  'grade|grade level|gr|homeroom|hr|yog|year of graduation|block|period|class|course|section|term|school|teacher|room|status|age';
const MYED =
  'legal surname|legal first name|legal last name|legal given name|usual first name|usual surname|pupil #|pupil number|pupil no';
/** The columns of a file with no headings: with four or more, then with fewer. */
const WIDE = ['firstName', 'lastName', 'preferred', 'pronouns', 'number', 'born', 'email'] as const;
const NARROW = ['fullName', 'preferred', 'pronouns'] as const;

const isIn = (list: string, heading: string): boolean => list.split('|').includes(heading);

/** As the lists above spell it, without a note in brackets: "Date of birth (mm/dd/yyyy)" is Date of Birth. */
const plain = (heading: string): string =>
  heading
    .trim()
    .toLowerCase()
    .replace(/\s*\([^()]*\)$/, '')
    .replace(/[_.]+/g, ' ')
    .replace(/\s+/g, ' ');
/** Never kept, whatever is in it. */
export const isNeverKept = (heading: string): boolean => isIn(NOT_KEPT, plain(heading));
const heldBy = (heading: string): Held | null => HEADINGS.find(([, list]) => isIn(list, plain(heading)))?.[0] ?? null;

export function readColumns(file: readonly FileRow[]): ReadList {
  const [first, ...rest] = file;
  if (!first) return { columns: [], rows: [], isMyEd: false };
  if (!first.cells.some(heldBy) && !hasHeadings(first, rest)) return byPlace(file);
  const headings = first.cells;
  const known = headings.map(heldBy);
  const used = new Set<Held>(known.flatMap(held => held ?? []));
  if (used.has('firstName') || used.has('lastName')) used.add('fullName');
  const columns = headings.map((heading, at): Column => {
    const values = valuesIn(rest, at);
    const held = known[at] ?? null;
    if (held) return columnOf(heading, held, 'heading', values);
    if (isIn(NOT_KEPT, plain(heading))) return columnOf(heading, null, null, values);
    const guess = guessed(values, used);
    if (guess) used.add(guess);
    if (guess === 'fullName') used.add('firstName').add('lastName');
    return {
      ...columnOf(heading, guess, guess && 'guess', values),
      mayBeDesignations: !guess && areCodes(values) && !isOneInAll(values, rest.length),
    };
  });
  return { columns, rows: rest, isMyEd: headings.some(heading => isIn(MYED, plain(heading))) };
}

/** The list with one column read as the students' names, whatever it was taken for. */
export const withNames = (list: ReadList, column: number): ReadList => ({
  ...list,
  columns: list.columns.map((each, at) =>
    at === column ? columnOf(each.heading, 'fullName', 'chosen', valuesIn(list.rows, at)) : each,
  ),
});

/** A column's use changed by the teacher. What another column holds already, the two swap. */
export function readColumnAs(list: ReadList, column: number, holds: Held | null): ReadList {
  const was = list.columns[column]?.holds ?? null;
  const as = (at: number, to: Held | null) =>
    columnOf(list.columns[at]?.heading ?? '', to, to && 'chosen', valuesIn(list.rows, at));
  return {
    ...list,
    columns: list.columns.map((each, at) => {
      if (at === column) return as(at, holds);
      return holds && each.holds === holds ? as(at, was) : each;
    }),
  };
}

export const setDateOrder = (list: ReadList, column: number, dates: 'month' | 'day'): ReadList => ({
  ...list,
  columns: list.columns.map((each, at) => (at === column ? { ...each, dates } : each)),
});

/** What is in a column, blanks left out. */
export const columnValues = ({ rows }: ReadList, at: number): readonly string[] => valuesIn(rows, at);

export const hasNames = ({ columns }: ReadList): boolean =>
  columns.some(({ holds }) => holds === 'firstName' || holds === 'lastName' || holds === 'fullName');

const columnOf = (
  heading: string,
  holds: Held | null,
  knownBy: Column['knownBy'],
  values: readonly string[],
): Column => ({
  heading,
  holds,
  knownBy,
  mayBeDesignations: false,
  dates: holds === 'born' ? orderOf(values, heading) : null,
});

function byPlace(rows: readonly FileRow[]): ReadList {
  const width = Math.max(...rows.map(({ cells }) => cells.length));
  const places = (width >= 4 ? WIDE : NARROW).slice(0, width);
  return { columns: places.map((held, at) => columnOf('', held, 'place', valuesIn(rows, at))), rows, isMyEd: false };
}

/** Words FullVision doesn't know, over a column with a number or an address in it. */
const hasHeadings = ({ cells }: FileRow, rest: readonly FileRow[]): boolean =>
  cells.every(cell => !cell || (/[a-z]/i.test(cell) && !cell.includes('@'))) &&
  rest.some(row => row.cells.some((cell, at) => cells[at] && /[@\d]/.test(cell)));

const valuesIn = (rows: readonly FileRow[], at: number): readonly string[] =>
  rows.flatMap(({ cells }) => cells[at] || []);

const isEmail = (text: string): boolean => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(text);
export const codesIn = (text: string): readonly string[] =>
  text
    .toUpperCase()
    .split(/[\s,;/]+/)
    .filter(Boolean);
const areCodes = (values: readonly string[]): boolean =>
  values.length > 0 && values.every(value => codesIn(value).every(code => toDesignations([code]).length));
/** One code in every row is something else, such as a block. */
const isOneInAll = (values: readonly string[], rows: number): boolean =>
  values.length > 1 && values.length === rows && new Set(values).size === 1;

/** What every cell of a column with an unknown heading looks like, in this order. A thing another column holds is not
    guessed twice, but for an email address, which is left out wherever it is. */
function guessed(values: readonly string[], used: ReadonlySet<Held>): Held | null {
  if (!values.length) return null;
  const all = (test: (value: string) => boolean) => values.every(test);
  if (all(value => value.split(/[\s,;]+/).every(isEmail))) return 'email';
  const different = new Set(values.map(value => value.toLowerCase())).size;
  const isNumber = all(value => /^[A-Z]{0,4}-?\d{3,10}$/i.test(value)) && different >= values.length * 0.75;
  if (isNumber && !used.has('number')) return 'number';
  const isDate = (value: string) =>
    /\d{4}|\d{1,2}[/.-]\d{1,2}[/.-]\d{2}/.test(value) && /^[\w ,./-]+$/.test(value) && value.length <= 20;
  if (!used.has('born') && all(isDate)) return 'born';
  if (areCodes(values)) return null;
  if (!used.has('pronouns') && all(value => /^(she|he|they|ze|xe|any)\s*\/\s*\w+$/i.test(value))) return 'pronouns';
  const isName = all(value => /[a-z]/i.test(value) && !/[@\d]/.test(value) && value.length <= 60);
  const inTwoParts = values.filter(value => /[,\s]/.test(value)).length >= values.length * 0.8;
  return isName && inTwoParts && !used.has('fullName') ? 'fullName' : null;
}

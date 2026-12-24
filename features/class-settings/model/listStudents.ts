// The students in a class list, as its columns say. It reads: matching them to the class and saving them is not here.
import { toDesignations } from '../../../data-api/students.ts';
import type { FileRow } from './listCells.ts';
import type { Column, ReadList } from './listColumns.ts';
import { codesIn } from './listColumns.ts';
import { dateIn, isNumbers } from './listDates.ts';

export interface ListedStudent {
  readonly line: number;
  readonly firstName: string;
  readonly lastName: string;
  readonly preferred: string;
  readonly pronouns: string;
  /** The pronouns are only suggested, by a Gender column. Gender itself is not kept. */
  readonly isFromGender: boolean;
  readonly number: string;
  /** As 2012-05-15. '' when there is none, or it can't be read. */
  readonly born: string;
  /** The Ministry's codes, and ELL. */
  readonly codes: readonly string[];
}

/** A cell that was left out, by its row in the spreadsheet. A date that 'waits' could go either way. */
export interface LeftOut {
  readonly line: number;
  readonly what: 'date' | 'date that waits' | 'code';
  readonly text: string;
}

interface Students {
  readonly students: readonly ListedStudent[];
  readonly leftOut: readonly LeftOut[];
  /** Rows with no name. */
  readonly unnamed: readonly number[];
}

const PRONOUNS: Readonly<Record<string, string>> = {
  m: 'he/him',
  male: 'he/him',
  f: 'she/her',
  female: 'she/her',
  x: 'they/them',
};

/** What the teacher typed over a row, by its number in the spreadsheet. */
export type Fixes = ReadonlyMap<number, Readonly<Partial<Record<'name' | 'number' | 'born' | 'pronouns', string>>>>;
const NO_FIXES: Fixes = new Map();

export function studentsIn({ columns, rows }: ReadList, fixes: Fixes = NO_FIXES): Students {
  const read = rows.map(row => fixed(studentIn(columns, row), fixes.get(row.line)));
  const isNamed = ({ student }: (typeof read)[number]) => student.firstName || student.lastName;
  return {
    students: read.filter(isNamed).map(({ student }) => student),
    leftOut: read.flatMap(({ leftOut }) => leftOut),
    unnamed: read.filter(each => !isNamed(each)).map(({ student }) => student.line),
  };
}

/** A row with what was typed over it. A birthday that still can't be read stays in the list of what is left out. */
function fixed(row: ReturnType<typeof studentIn>, fix: ReturnType<Fixes['get']>): ReturnType<typeof studentIn> {
  if (!fix) return row;
  const { line } = row.student;
  const { name = '', number, born: typed = '', pronouns } = fix;
  const born = typed && dateIn(typed, null);
  const others = row.leftOut.filter(({ what }) => what === 'code' || !typed);
  return {
    student: {
      ...row.student,
      ...(name && splitName(name)),
      ...(number && { number }),
      ...(typed && { born: born ?? '' }),
      ...(pronouns !== undefined && { pronouns }),
    },
    leftOut: typed && !born ? [...others, { line, what: 'date', text: typed }] : others,
  };
}

function studentIn(columns: readonly Column[], { line, cells }: FileRow) {
  const words = { firstName: '', lastName: '', preferred: '', pronouns: '', number: '', gender: '' };
  let born = '';
  const codes = new Set<string>();
  const leftOut: LeftOut[] = [];
  columns.forEach(({ holds, dates }, at) => {
    const text = cells[at] ?? '';
    if (!text || !holds || holds === 'email') return;
    if (holds === 'fullName') {
      const name = splitName(text);
      words.firstName ||= name.firstName;
      words.lastName ||= name.lastName;
    } else if (holds === 'born') {
      const day = dateIn(text, dates);
      const waits = !day && dates === 'ask' && isNumbers(text);
      if (day) born = day;
      else leftOut.push({ line, what: waits ? 'date that waits' : 'date', text });
    } else if (holds === 'designations') {
      for (const code of codesIn(text)) {
        if (toDesignations([code]).length) codes.add(code);
        else leftOut.push({ line, what: 'code', text: code });
      }
    } else if (holds === 'ell') {
      if (/^(y|yes|true|1|x|ell|esl)$/i.test(text)) codes.add('ELL');
    } else words[holds] = text;
  });
  const { gender, ...said } = words;
  const suggested = said.pronouns ? '' : (PRONOUNS[gender.toLowerCase()] ?? '');
  const pronouns = said.pronouns || suggested;
  return { student: { line, ...said, pronouns, isFromGender: !!suggested, born, codes: [...codes] }, leftOut };
}

/** "Last, First" or "First Last". */
function splitName(text: string): Pick<ListedStudent, 'firstName' | 'lastName'> {
  const [last = '', ...first] = text.split(',');
  if (first.length) return { firstName: first.join(',').trim(), lastName: last.trim() };
  const [firstName = '', ...others] = text.split(/\s+/);
  return { firstName, lastName: others.join(' ') };
}

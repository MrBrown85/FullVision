// What Import Roster says of the file that was chosen. It only reads: the students are checked and added in today's
// FullVision, until that part is here.
import { isSpreadsheet, rowsIn } from './listCells.ts';
import { hasNames, readColumns, withNames } from './listColumns.ts';
import { studentsIn } from './listStudents.ts';

export interface ClassListCard {
  readonly kind: 'not read' | 'spreadsheet' | 'empty' | 'no names' | 'read';
  readonly title: string;
  /** The words around the file's name, which is strong. */
  readonly before: string;
  readonly after: string;
  readonly hint: string;
}

const NOT_READ: ClassListCard = {
  kind: 'not read',
  title: 'This File Couldn’t Be Read',
  before: '',
  after: '',
  hint: 'Choose the class list again, or another file.',
};

/** `text` is null when the file couldn't be read: it was moved, or it is a folder. `namesIn` is the column the teacher chose as the names, or null. */
export function readClassList(fileName: string, text: string | null, namesIn: number | null): ClassListCard {
  if (text === null) return NOT_READ;
  if (isSpreadsheet(fileName, text))
    return {
      kind: 'spreadsheet',
      title: 'This Is an Excel File',
      before: '',
      after: ' needs to be saved as CSV first. In Excel, choose File, then Save As, and pick CSV.',
      hint: 'Downloading from MyEd? Choose CSV, not Excel, after the printer icon.',
    };
  const read = readColumns(rowsIn(text));
  const list = namesIn === null ? read : withNames(read, namesIn);
  if (!list.rows.length)
    return {
      kind: 'empty',
      title: 'This File Is Empty',
      before: '',
      after: ' has no rows to read.',
      hint: 'Choose the class list again, or another file.',
    };
  const headings = list.columns.map(({ heading }) => heading).filter(Boolean);
  const { students, unnamed } = studentsIn(list);
  if (!students.length)
    return {
      kind: 'no names',
      title: 'No Names Found',
      before: hasNames(list)
        ? 'FullVision found no student names in '
        : 'FullVision couldn’t find a column of student names in ',
      after: `.${headings.length ? ` Its columns are ${listed(headings)}.` : ''}`,
      hint: `${headings.length ? 'If one of them holds the names, choose it. ' : ''}If this is the wrong file, choose another.`,
    };
  const isLeftOut = ({ heading, holds, mayBeDesignations }: (typeof list.columns)[number], at: number) =>
    heading && !holds && !mayBeDesignations && list.rows.some(({ cells }) => cells[at]);
  const leftOut = list.columns.filter(isLeftOut).map(({ heading }) => heading);
  return {
    kind: 'read',
    title: counted(students.length, 'Student Found', 'Students Found'),
    before: 'From ',
    after: `. Nothing is saved yet.${leftOutRows(unnamed.length)}`,
    hint: [
      leftOut.length && `Left out: ${listed(leftOut)}. FullVision doesn’t keep them.`,
      'To add the students, open today’s FullVision and choose this file again there.',
    ]
      .filter(Boolean)
      .join(' '),
  };
}

const leftOutRows = (rows: number): string => {
  if (!rows) return '';
  return rows === 1
    ? ' 1 row had no first or last name, so it was left out.'
    : ` ${rows} rows had no first or last name, so they were left out.`;
};
const counted = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
/** "Grade, Block and Homeroom" */
const listed = (words: readonly string[]): string =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;

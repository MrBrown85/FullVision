// The words around a printed sheet: its header, what the box says of it, and the name of the file it is saved as.
import type { PrintedClass } from '../../../data-api/printGrades.ts';
import type { PrintChoices } from './choices.ts';
import { datesOf, SCORES, termName } from './choices.ts';
import type { PrintColumn } from './columns.ts';
import { dayRange, longDay } from './days.ts';
import type { Sheet } from './sheet.ts';

export interface Fact {
  readonly name: string;
  readonly value: string;
}

interface About {
  readonly given: PrintedClass;
  readonly choices: PrintChoices;
  readonly columns: readonly PrintColumn[];
  /** Columns on the sheet: the blank ones, on an empty grid. */
  readonly across: number;
}

const BLANK_GRID = 'Blank Grid';

/** The dates the sheet covers, in its header and in its file's name. */
function whenOf({ given, choices, columns }: About): { readonly header: string; readonly file: string } {
  const [from, to] = datesOf(choices, given.terms);
  const isAttendance = choices.sheet === 'attendance';
  if (isAttendance || choices.term === 'custom') {
    const range = isAttendance ? dayRange(columns[0]?.day ?? '', columns.at(-1)?.day ?? '') : dayRange(from, to);
    return { header: range, file: range };
  }
  const term = given.terms.find(({ number }) => String(number) === choices.term);
  if (!term) return { header: 'All Time', file: '' };
  return { header: `${termName(term)} · Up to ${longDay(to)}`, file: termName(term) };
}

/** The header's fields. Each keeps its place, filled or not, so every class reads the same. */
export function factsOf(about: About): readonly Fact[] {
  const { given, choices, columns, across } = about;
  const isAttendance = choices.sheet === 'attendance';
  const scores = choices.sheet === 'blank' ? 'Blank' : SCORES.find(({ id }) => id === choices.scoresAs)?.name;
  return [
    { name: 'Class', value: given.className },
    { name: 'Teacher', value: given.teacher },
    { name: 'Block', value: given.block.replace(/^Block /, '') },
    { name: isAttendance ? 'Dates' : 'Term', value: whenOf(about).header },
    { name: 'Students', value: String(given.students.length) },
    isAttendance
      ? { name: 'School Days', value: String(across) }
      : { name: 'Scores', value: (columns.length ? scores : BLANK_GRID) ?? '' },
  ];
}

const counted = (count: number, one: string): string => `${count} ${one}${count === 1 ? '' : 's'}`;

/** "27 students · 51 columns". */
export function summaryOf({ given, choices, columns, across }: About): string {
  if (!given.students.length) return 'No students to print.';
  const kind = columns.length ? { blank: 'Blank Gradebook', grades: '', attendance: '' }[choices.sheet] : BLANK_GRID;
  const wide = counted(across, choices.sheet === 'attendance' ? 'school day' : 'column');
  return [counted(given.students.length, 'student'), kind, wide].filter(Boolean).join(' · ');
}

/** "Print 4 Pages", or "Print 4 Pages on Legal". */
export const printWords = ({ pages, paper }: Pick<Sheet, 'pages' | 'paper'>): string =>
  `Print${pages.length ? ` ${counted(pages.length, 'Page')}` : ''}${paper === 'legal' ? ' on Legal' : ''}`;

/** "Grades – Science 8 Block A – Term 1 Year to Date", less what a file's name can't hold. */
export function fileNameOf(about: About): string {
  const { className, block } = about.given;
  const { sheet } = about.choices;
  const isBlank = sheet === 'blank' || !about.columns.length;
  const named = className.toLowerCase().includes(block.toLowerCase()) ? className : `${className} ${block}`;
  return [isBlank ? 'Blank Gradebook' : sheet === 'attendance' ? 'Attendance' : 'Grades', named, whenOf(about).file]
    .map(part => part.replaceAll(/[\\/:*?"<>|\s]+/g, ' ').replaceAll(/^[ .]+|[ .]+$/g, ''))
    .filter(Boolean)
    .join(' – ')
    .slice(0, 150);
}

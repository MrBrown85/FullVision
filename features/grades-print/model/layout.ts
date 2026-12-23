// How a class breaks into pages. It is arithmetic in inches, never measured, so the count in the box is the count that
// prints, on any computer. Every page is filled: rows and columns stretch, then blank ones are added to write in.
import type { PrintChoices } from './choices.ts';

/** The page's own margin, all round (SheetPage.module.css sets the same). */
const MARGIN = 0.3;
/** Kept back on each side for the widths of the rules. */
const SAFETY = 0.99;

const PAPER = { letter: { width: 8.5, height: 11 }, legal: { width: 8.5, height: 14 } } as const;

export interface Paper {
  readonly width: number;
  readonly height: number;
  readonly margin: number;
}

/** The paper itself, in inches. */
export const paperOf = ({ paper }: PrintChoices): Paper => ({ ...PAPER[paper], margin: MARGIN });

const SIZE = {
  normal: {
    text: 8,
    headText: 7,
    row: [0.22, 0.3],
    column: [0.32, 0.5],
    number: 0.72,
    numberAlone: 1.05,
    name: 1.85,
    final: { proficiency: 0.5, letter: 0.66, both: 0.6 },
    titleLetters: 22,
    header: 1.16,
    band: 0.18,
    titles: 1.4,
    days: 0.85,
    key: 0.16,
  },
  compact: {
    text: 7,
    headText: 6.5,
    row: [0.18, 0.26],
    column: [0.28, 0.45],
    number: 0.66,
    numberAlone: 0.95,
    name: 1.6,
    final: { proficiency: 0.45, letter: 0.6, both: 0.55 },
    titleLetters: 21,
    header: 1.1,
    band: 0.16,
    titles: 1.26,
    days: 0.8,
    key: 0.15,
  },
} as const;

/** A row that prints a level over its percent. */
const TWO_LINES = 1.6;

/** To the thousandth of an inch: 0.1 + 0.2 must not cost a row. */
const inches = (n: number): number => Math.round(n * 1000) / 1000;

/** The paper's inside and the parts of a page that never change, in inches, and its type, in points. */
export function measure({ paper, size, students, sheet }: PrintChoices) {
  const { row, column, number, numberAlone, name, titles, days, ...rest } = SIZE[size];
  const { width, height } = PAPER[paper];
  return {
    ...rest,
    width: inches(width - 2 * MARGIN),
    height: inches(height - 2 * MARGIN),
    titles: sheet === 'attendance' ? days : titles,
    // On its own it is wider, so "Class Average" fits.
    number: students === 'name' ? 0 : students === 'number' ? numberAlone : number,
    name: students === 'number' ? 0 : name,
    row,
    column,
  };
}
export type Measures = ReturnType<typeof measure>;

/** The width a page has for columns. */
const roomAcross = ({ width, number, name }: Measures): number => inches(width * SAFETY - number - name);
/** The height a page has for students and the Class Average. */
const roomDown = ({ height, header, band, titles, key }: Measures): number =>
  inches(height * SAFETY - header - band - titles - key);

const howMany = (room: number, least: number): number => Math.floor(inches(room / least));

/** The most columns that fit across one page. */
export const columnsAcross = (sizes: Measures): number => howMany(roomAcross(sizes), sizes.column[0]);

interface Part {
  readonly start: number;
  readonly count: number;
}

/** `count` things in the fewest parts of at most `most`, as even as they go. */
function evenParts(count: number, most: number): readonly Part[] {
  if (!count) return [];
  const each = Math.ceil(count / Math.ceil(count / most));
  return Array.from({ length: Math.ceil(count / each) }, (_, i) => ({
    start: i * each,
    count: Math.min(each, count - i * each),
  }));
}

/** The columns of each page across. The last leaves room for the final grade, on a page of its own when it must be. */
export function columnParts(count: number, most: number, mostOnLast: number): readonly Part[] {
  if (count <= mostOnLast) return [{ start: 0, count }];
  if (mostOnLast < 1) return [...evenParts(count, most), { start: count, count: 0 }];
  const pages = 1 + Math.ceil((count - mostOnLast) / most);
  if (Math.ceil(count / pages) <= mostOnLast) return evenParts(count, Math.ceil(count / pages));
  const before = count - mostOnLast;
  return [...evenParts(before, most), { start: before, count: mostOnLast }];
}

/** `count` things stretched over `room`, each at most `most`, with blank ones for what is left. */
export function fill(room: number, count: number, most: number): { readonly each: number; readonly blank: number } {
  const total = Math.max(count, Math.ceil(inches(room / most)), 1);
  return { each: inches(room / total), blank: total - count };
}

export interface PagePlan {
  readonly students: Part;
  readonly columns: Part;
  /** The final grade's width, on the last page across. */
  readonly final: number;
  readonly rowHeight: number;
  readonly blankRows: number;
  readonly columnWidth: number;
  readonly blankColumns: number;
}

/** Every page: all the columns of the first students, then all the columns of the next. */
export function planPages(
  sizes: Measures,
  has: {
    readonly students: number;
    readonly columns: number;
    /** The final grade's width, 0 without it. */
    readonly final: number;
    readonly average: boolean;
    readonly twoLines: boolean;
  },
): readonly PagePlan[] {
  const [across, down] = [roomAcross(sizes), roomDown(sizes)];
  const lines = has.twoLines ? TWO_LINES : 1;
  const averageRow = has.average ? 1 : 0;
  const columns = columnParts(has.columns, columnsAcross(sizes), howMany(inches(across - has.final), sizes.column[0]));
  return evenParts(has.students, howMany(down, inches(sizes.row[0] * lines)) - averageRow).flatMap(students => {
    const rows = fill(down, students.count + averageRow, inches(sizes.row[1] * lines));
    return columns.map((part, i) => {
      const final = i === columns.length - 1 ? has.final : 0;
      const width = fill(inches(across - final), part.count, sizes.column[1]);
      return {
        students,
        columns: part,
        final,
        rowHeight: rows.each,
        blankRows: rows.blank,
        columnWidth: width.each,
        blankColumns: width.blank,
      };
    });
  });
}

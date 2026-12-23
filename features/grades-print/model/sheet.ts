// Everything Print Grades puts on paper, worked out from the class and the teacher's choices. A screen only draws it.
import type { PrintedClass, PrintedStudent } from '../../../data-api/printGrades.ts';
import type { PrintChoices, ShownWork } from './choices.ts';
import { takesFinal } from './choices.ts';
import type { PrintColumn } from './columns.ts';
import { dayColumns, workColumns } from './columns.ts';
import type { Measures, PagePlan } from './layout.ts';
import { columnsAcross, measure, planPages } from './layout.ts';
import type { Fact } from './words.ts';
import { factsOf, fileNameOf, summaryOf } from './words.ts';

interface Cell {
  /** One line, or a level over its percent. None in a box to write in. */
  readonly lines: readonly string[];
  readonly isLate: boolean;
}

interface Row {
  readonly id: string;
  readonly kind: 'student' | 'blank' | 'average';
  readonly number: string;
  readonly name: string;
  readonly cells: readonly Cell[];
}

interface Head extends Pick<PrintColumn, 'title' | 'under'> {
  readonly width: number;
  /** Where a category or a week begins: a heavier rule. */
  readonly isStart: boolean;
  readonly isFinal: boolean;
}

export interface SheetPage {
  /** "Page 1 of 4". */
  readonly at: string;
  /** The categories or weeks, each over its columns. Open ones have no name to box in. */
  readonly bands: readonly { readonly name: string; readonly count: number; readonly isOpen: boolean }[];
  readonly heads: readonly Head[];
  readonly rows: readonly Row[];
  readonly rowHeight: number;
}

export interface Sheet {
  readonly kind: PrintChoices['sheet'];
  readonly paper: PrintChoices['paper'];
  readonly sizes: Measures;
  readonly title: string;
  readonly school: string;
  readonly printed: string;
  readonly facts: readonly Fact[];
  readonly pages: readonly SheetPage[];
  /** "Key: M Missing · L Late", with only the marks on the sheet. */
  readonly key: string;
  /** "27 students · 51 columns". */
  readonly summary: string;
  readonly fileName: string;
}

const MARKS = { M: 'Missing', EXC: 'Excused', L: 'Late', '✓': 'Complete', '✗': 'Incomplete', '—': 'No Score' };

const EMPTY: Cell = { lines: [], isLate: false };
const cellOf = (text: string, isLate = false): Cell => ({ lines: text.split(' · '), isLate });
const BLANK: Omit<Row, 'id'> = { kind: 'blank', number: '', name: '', cells: [] };

/** The students in the order chosen, each named to match it: "Lovelace, Ada" by last name. */
function inOrder(students: readonly PrintedStudent[], sortBy: PrintChoices['sortBy']): readonly PrintedStudent[] {
  const sorts = {
    last: () => 0,
    first: (a: PrintedStudent, b: PrintedStudent) => a.firstName.localeCompare(b.firstName),
    number: (a: PrintedStudent, b: PrintedStudent) => a.number.localeCompare(b.number, 'en', { numeric: true }),
  };
  return [...students].sort(sorts[sortBy]).map(student => {
    const { firstName, lastName } = student;
    const names = sortBy === 'last' ? [lastName, firstName] : [firstName, lastName];
    return { ...student, name: names.filter(Boolean).join(sortBy === 'last' ? ', ' : ' ') || student.name };
  });
}

function keyOf(rows: readonly PrintedStudent[], columns: readonly PrintColumn[], hasLate: boolean): string {
  const used = new Set<string>();
  for (const { scores } of rows)
    for (const { work } of columns) {
      const score = work && scores[work];
      if (score) used.add(score.mark);
      if (score && score.late && hasLate) used.add('L');
    }
  const marks = Object.entries(MARKS).filter(([mark]) => used.has(mark));
  return marks.length ? `Key: ${marks.map(mark => mark.join(' ')).join(' · ')}` : '';
}

/** A row's cells in the class's columns, and its final grade last. */
interface Line extends Row {
  readonly final: Cell;
}

/** A page's share of the class, with the blank rows and columns that fill it. */
function pageOf(
  plan: PagePlan,
  at: string,
  columns: readonly PrintColumn[],
  lines: readonly Line[],
  average: Line | null,
) {
  const { start, count } = plan.columns;
  const blank = Array.from({ length: plan.blankColumns }, () => ({
    group: { id: 'blank', name: '' },
    title: [],
    under: [],
  }));
  const final = plan.final ? [{ group: { id: 'final', name: '' }, title: ['Final Grade'], under: [] }] : [];
  const mine = [...columns.slice(start, start + count), ...blank, ...final];
  const cells = (line: Line) => [
    ...line.cells.slice(start, start + count),
    ...blank.map(() => EMPTY),
    ...final.map(() => line.final),
  ];
  const isStart = (i: number) => mine[i]?.group.id !== mine[i - 1]?.group.id;
  const starts = mine.flatMap(({ group }, i) => (isStart(i) ? [{ group, i }] : []));
  const isCarriedOver = start > 0 && columns[start - 1]?.group.id === mine[0]?.group.id;
  const emptied = { ...BLANK, final: EMPTY, cells: columns.map(() => EMPTY) };
  const rows = [
    ...lines.slice(plan.students.start, plan.students.start + plan.students.count),
    ...Array.from({ length: plan.blankRows }, (_, i) => ({ ...emptied, id: `blank ${i}` })),
    ...(average ? [average] : []),
  ];
  return {
    at,
    bands: starts.map(({ group, i }, n) => ({
      name: i === 0 && isCarriedOver ? `${group.name} (cont.)` : group.name,
      count: (starts[n + 1]?.i ?? mine.length) - i,
      isOpen: group.id === 'blank' || group.id === 'final',
    })),
    heads: mine.map(({ group, title, under }, i) => {
      const isFinal = group.id === 'final';
      return { title, under, isStart: isStart(i), isFinal, width: isFinal ? plan.final : plan.columnWidth };
    }),
    rows: rows.map(line => ({ ...line, cells: cells(line) })),
    rowHeight: plan.rowHeight,
  };
}

export function printSheet(given: PrintedClass, choices: PrintChoices, shown: ShownWork, now: number): Sheet {
  const sizes = measure(choices);
  const columns =
    choices.sheet === 'attendance'
      ? dayColumns(columnsAcross(sizes), now)
      : workColumns(given, choices, shown, sizes.titleLetters);
  // With no work to print there is an empty grid, to fill in by hand.
  const isBlank = choices.sheet !== 'grades' || !columns.length;
  const lines = inOrder(given.students, choices.sortBy).map(({ id, number, name, final, scores }): Line => {
    const cells = columns.map(({ work }) => {
      const score = isBlank || !work ? undefined : scores[work];
      return score ? cellOf(score.text, score.late && choices.late) : EMPTY;
    });
    return { id, kind: 'student', number, name, cells, final: cellOf(final) };
  });
  const averages = { cells: columns.map(column => cellOf(column.average)), final: cellOf(given.final) };
  const average =
    isBlank || !choices.average ? null : { ...BLANK, ...averages, id: 'average', kind: 'average' as const };
  const plans = planPages(sizes, {
    students: lines.length,
    columns: columns.length,
    final: !isBlank && choices.finalGrade && takesFinal(choices) ? sizes.final[given.gradingStyle] : 0,
    average: average !== null,
    twoLines: !isBlank && given.gradingStyle === 'both',
  });
  const about = { given, choices, columns, across: columns.length || (plans[0]?.blankColumns ?? 0) };
  return {
    kind: choices.sheet,
    paper: choices.paper,
    sizes,
    title: choices.sheet === 'attendance' ? 'Attendance Sheet' : 'Class Grade Sheet',
    school: given.school,
    printed: new Date(now).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' }),
    facts: factsOf(about),
    pages: plans.map((plan, i) => pageOf(plan, `Page ${i + 1} of ${plans.length}`, columns, lines, average)),
    key: isBlank ? '' : keyOf(given.students, columns, choices.late),
    summary: summaryOf(about),
    fileName: fileNameOf(about),
  };
}

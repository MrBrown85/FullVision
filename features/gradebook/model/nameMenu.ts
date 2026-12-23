// The menu on a student's name: its lines, what each marks and how many cells, and in what words.
import type { Assessment, Category } from '../../../data-api/assessments.ts';
import type { BlankStatus } from '../../../data-api/blanks.ts';
import type { RowKind } from '../../../data-api/rowMarks.ts';

type Piece = Pick<Assessment, 'id' | 'title' | 'categoryId' | 'assigned' | 'assignedShort' | 'due' | 'dueShort'>;

/** What one line of a list does to the row. */
export interface Marking {
  readonly pieces: readonly Piece[];
  /** Only the cells that still hold one of these. */
  readonly kinds: readonly RowKind[];
  /** Null takes the status off. */
  readonly status: BlankStatus | null;
}

export type NameAction = 'page' | 'only' | 'observe' | 'copy' | 'undo' | 'missing' | 'excuse' | 'clear';

interface MarkLine extends Marking {
  readonly id: string;
  readonly name: string;
  readonly count: number;
}

interface NameLine {
  readonly id: NameAction;
  readonly name: string;
  readonly count?: number;
  readonly off?: string | undefined;
  /** The list it opens, in groups. */
  readonly lines?: readonly (readonly MarkLine[])[];
}

/** What the menu is opened on. */
interface About {
  /** The pieces of work on screen where the student's cell holds each kind. */
  readonly cells: Readonly<Record<RowKind, readonly Piece[]>>;
  readonly categories: readonly Pick<Category, 'id' | 'name'>[];
  /** Theirs is the only row on screen. */
  readonly isOnly: boolean;
  readonly hasMarkedRow: boolean;
}

/** The day under a piece's title: when it was assigned, or due with no other date. */
const dayOf = ({ assigned, due }: Piece): string => assigned || due;

/** `key` tells it from the others that mark the same: two categories can have one name. */
const line = (name: string, { pieces, kinds, status }: Marking, key = name): MarkLine => ({
  id: `${status ?? 'clear'} ${key}`,
  name,
  count: pieces.length,
  pieces,
  kinds,
  status,
});

const monthName = (month: string): string =>
  new Date(`${month}-15T12:00:00`).toLocaleDateString('en-CA', { month: 'long' });

/** The same cells a category at a time, then, when they are in more than one, a month at a time. */
function narrowed(marking: Marking, categories: About['categories']): readonly (readonly MarkLine[])[] {
  const { pieces } = marking;
  const inCategories = categories
    .map(({ id, name }) => line(`In ${name}`, { ...marking, pieces: pieces.filter(p => p.categoryId === id) }, id))
    .filter(({ count }) => count);
  const months = [...new Set(pieces.map(piece => dayOf(piece).slice(0, 7)))].filter(Boolean).sort();
  const inMonths = months.map(month =>
    line(`From ${monthName(month)}`, { ...marking, pieces: pieces.filter(p => dayOf(p).startsWith(month)) }, month),
  );
  return [inCategories, months.length > 1 ? inMonths : []];
}

/** Its lines, in the groups a thin line parts. */
export function nameMenu({ cells, categories, isOnly, hasMarkedRow }: About): readonly (readonly NameLine[])[] {
  const blank: Marking = { pieces: cells.blank, kinds: ['blank'], status: 'missing' };
  const excuse: Marking = {
    pieces: [...cells.blank, ...cells.missing],
    kinds: ['blank', 'missing'],
    status: 'excused',
  };
  const off = (name: string, kind: 'missing' | 'excused' | 'late') =>
    line(name, { pieces: cells[kind], kinds: [kind], status: null });
  const filled = (groups: readonly (readonly MarkLine[])[]) => groups.filter(group => group.length);
  const missing = cells.missing.length;
  const rows: NameLine[] = [
    {
      id: 'missing',
      name: 'Mark Missing',
      lines: filled([[line('All Blank Cells', blank)], ...narrowed(blank, categories)]),
    },
    {
      id: 'excuse',
      name: 'Excuse',
      lines: filled([
        [
          line('Blank Cells', { ...blank, status: 'excused' }),
          line('Missing Cells', { pieces: cells.missing, kinds: ['missing'], status: 'excused' }),
          line('Blank and Missing Cells', excuse),
        ],
        ...narrowed(excuse, categories),
      ]),
    },
    {
      id: 'clear',
      name: 'Clear',
      lines: [[off('All Missing', 'missing'), off('All Excused', 'excused'), off('All Late', 'late')]],
    },
  ];
  if (hasMarkedRow) rows.push({ id: 'undo', name: 'Undo Last Marking' });
  return [
    [
      { id: 'page', name: 'Open Student Page' },
      { id: 'only', name: isOnly ? 'Show All Students' : 'Show Only This Student' },
      { id: 'observe', name: 'Add Observation' },
      {
        id: 'copy',
        name: 'Copy Missing Work List',
        ...(missing ? { count: missing } : { off: 'This student has no missing work.' }),
      },
    ],
    rows,
  ];
}

const cellsOf = (count: number, kind = ''): string => `${count} ${kind}${count === 1 ? 'cell' : 'cells'}`;

/** "3 blank cells marked Missing for Mateo Cruz". */
export function markedWords({ status, kinds }: Marking, count: number, student: string): string {
  if (status === 'missing') return `${cellsOf(count, 'blank ')} marked Missing for ${student}`;
  if (status === 'excused') return `${cellsOf(count)} marked Excused for ${student}`;
  const was = { blank: '', missing: 'Missing', excused: 'Excused', late: 'Late' }[kinds[0] ?? 'blank'];
  return `${was} cleared from ${cellsOf(count)} for ${student}`;
}

/** A student's missing work, to paste into a message: who and which class, then a line a piece with its day. */
export const missingList = (student: string, className: string, missing: readonly Piece[]): string =>
  [
    `${student}: missing work in ${className}`,
    ...missing.map(({ title, assignedShort, dueShort }) => {
      const day = assignedShort || dueShort;
      return title + (day && ` (${day})`);
    }),
  ].join('\n');

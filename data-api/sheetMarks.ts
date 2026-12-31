// One student's mark as a printed rubric or score sheet has it. The sheet is handed to them, so in a class that holds
// grades it is what they have been given, and never a draft.
import type { Held } from '../layer/change.ts';
import { givenOn } from '../layer/grades/cell.ts';
import { signOn } from '../layer/grades/scale.ts';
import { text } from '../layer/reads.ts';
import { RubricScale } from '../shared/rubric-scale.ts';
import { classGrades, keyOf } from './classGrades.ts';
import type { ClassId } from './ids.ts';
import type { Cell } from './marks.ts';
import type { SheetRow } from './rubricShown.ts';
import { isShownOn, markOn } from './separate.ts';
import type { Shown } from './sheetRubric.ts';
import { bareRow, levelsOf, rubricOn } from './sheetRubric.ts';
import { givenNow, holdsGrades } from './standing.ts';

/** What is on the student's mark for a handout to show. */
export const handed = (cell: Cell): readonly Held[] =>
  holdsGrades(cell.classId) ? (markOn(cell).returned.given ?? []).filter(isShownOn(cell)) : givenNow(cell);

/** The piece, what the student has on it, and how the class reads a level: of returned grades alone where it holds them. */
export function markedOn({ classId, studentId, assessmentId }: Cell) {
  const grades = classGrades(classId, null, holdsGrades(classId) ? 'returned' : 'all');
  const piece = grades?.of.work.find(({ id, isDraft }) => id === assessmentId && !isDraft);
  if (!grades || !piece) return null;
  return { of: grades.of, piece, marked: grades.mark(studentId, piece), cell: givenOn(grades, studentId, piece) };
}
export type Marked = NonNullable<ReturnType<typeof markedOn>>;

interface Given {
  readonly level: number;
  readonly mod: number;
}

/** Everything a rubric sheet is made of, as it was worked out: the printed mark's fingerprint needs it (rubricPrints.ts). */
export interface Worked {
  readonly rows: readonly (Given & { readonly row: SheetRow })[];
  /** The work's own level. Null for none. */
  readonly value: number | null;
  readonly ticked: readonly string[];
  readonly feedback: string;
  readonly status: string;
}

/** On pair or group work, a student's own line follows the group's comment. */
export function commentsOn(parts: readonly Held[], rowId: string): Pick<SheetRow, 'comment' | 'beyond'> {
  const said = (kind: 'line' | 'own' | 'beyond'): string =>
    text(parts.find(({ part, criterion, competency }) => part === kind && (criterion ?? competency) === rowId)?.put);
  return { comment: [said('line'), said('own')].filter(Boolean).join(' '), beyond: said('beyond') };
}

/** The Overall Comment, a line for each paragraph. */
export const feedbackOf = (parts: readonly Held[]): string =>
  text(parts.find(({ part }) => part === 'comment')?.put)
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .join('\n');

const STATUSES = { missing: 'Missing', excused: 'Excused', late: 'Late' } as const;
export const statusOf = ({ status }: Marked['marked']): string => (status ? STATUSES[status] : '');

const plusMinus = (mod: number): string => (mod > 0 ? '+' : mod < 0 ? '−' : '');

/** The level given on a row: its box, its words and its tick. */
function givenIn(classId: ClassId, rubric: Shown, { level, mod }: Given): Pick<SheetRow, 'key' | 'given' | 'mark'> {
  const isOwn = RubricScale.has(rubric);
  const key = level && isOwn ? RubricScale.fromStored(rubric, level, mod) : level;
  const found = levelsOf(classId, rubric).find(each => each.key === key);
  const sign = isOwn ? '' : plusMinus(signOn(level, mod));
  const name = found && (isOwn ? RubricScale.label(rubric, key) : found.name);
  return { key, given: name ? [name, sign].filter(Boolean).join(' ') : '', mark: key ? `✓${sign}` : '' };
}

export function workedOut(cell: Cell, rubric: Shown, { marked, cell: grade }: Marked): Worked {
  const { classId } = cell;
  const parts = handed(cell);
  const ticked = parts.flatMap(({ part, checkbox, put }) => (part === 'tick' && put === true && checkbox) || []);
  const isOut = marked.status === 'missing' || marked.status === 'excused';
  return {
    rows: rubric.rows.map(row => {
      const on = marked.levels.get(keyOf(row.id));
      const given = { level: on?.level ?? 0, mod: on?.kept ?? 0 };
      const said = rubric.is === 'overall' ? {} : commentsOn(parts, row.id);
      const shown = { ...bareRow(classId, rubric, row, ticked), ...said, ...givenIn(classId, rubric, given) };
      return { ...given, row: shown };
    }),
    value: grade.kind === 'level' && !isOut ? grade.value : null,
    ticked,
    feedback: feedbackOf(parts),
    status: statusOf(marked),
  };
}

/** The rubric's rows as one student has them. Null for work with no levels. */
export function workedOn(cell: Cell): Worked | null {
  const [rubric, marked] = [rubricOn(cell.classId, cell.assessmentId), markedOn(cell)];
  return rubric && marked && workedOut(cell, rubric, marked);
}

/** Whether there is anything given to print. */
export function isScoredOn(cell: Cell): boolean {
  const marked = markedOn(cell)?.marked;
  const rubric = rubricOn(cell.classId, cell.assessmentId);
  if (!rubric) return (marked?.score ?? null) !== null;
  return rubric.rows.some(({ id }) => marked?.levels.has(keyOf(id)));
}

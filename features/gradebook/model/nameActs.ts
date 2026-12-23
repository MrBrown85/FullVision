// The menu on a student's name, asked whole: its lines for the row as it is now, and what a line does. The web's hook
// (web/useNameMenu.ts) and the Mac both ask here, so a line counts and marks the same cells on each.
import { readAssessment, readCategories } from '../../../data-api/assessments.ts';
import { readClass } from '../../../data-api/classes.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import type { RowKind } from '../../../data-api/rowMarks.ts';
import { hasMarkedRow, markRowCells, readRowCells, unmarkRowCells } from '../../../data-api/rowMarks.ts';
import { readStudents } from '../../../data-api/students.ts';
import { lastChange } from '../../../data-api/undo.ts';
import type { Told } from './act.ts';
import { toldOf } from './act.ts';
import type { NameAction } from './nameMenu.ts';
import { markedWords, missingList, nameMenu } from './nameMenu.ts';

const DOOR = {
  readAssessment,
  readCategories,
  readClass,
  readRowCells,
  markRowCells,
  unmarkRowCells,
  hasMarkedRow,
  readStudents,
  lastChange,
};
export type NameActs = typeof DOOR;

/** A student's row: what the menu on their name counts and marks. */
export interface NameRow {
  readonly classId: ClassId;
  readonly studentId: StudentId;
  /** The work on screen, each piece once. */
  readonly shown: readonly AssessmentId[];
  /** The students the page is narrowed to by name. Empty is everyone. */
  readonly only: readonly StudentId[];
}

/** A line of the list a line opens. With no cells to mark, it is grey. */
interface ListLine {
  readonly id: string;
  readonly name: string;
  readonly count: number;
}

/** A line of the menu on a name. */
export interface NameMenuLine {
  readonly id: NameAction;
  readonly name: string;
  /** How many it acts on, shown beside it. Null where it has none to say. */
  readonly count: number | null;
  /** Why it can't be chosen. '' when it can. */
  readonly off: string;
  /** The list it opens, in groups. Empty when it opens none. */
  readonly list: readonly (readonly ListLine[])[];
}

const isOnly = ({ only, studentId }: NameRow): boolean => only.length === 1 && only[0] === studentId;

/** The work on screen where the student's cell holds each kind. */
function cellsOf({ classId, studentId, shown }: NameRow, door: NameActs) {
  const pieces = shown.flatMap(id => door.readAssessment(classId, id) ?? []);
  const holding = (kind: RowKind) => {
    const found = door.readRowCells(classId, studentId, shown, [kind]);
    return pieces.filter(({ id }) => found.includes(id));
  };
  return { blank: holding('blank'), missing: holding('missing'), excused: holding('excused'), late: holding('late') };
}

const linesOf = (row: NameRow, door: NameActs) =>
  nameMenu({
    cells: cellsOf(row, door),
    categories: door.readCategories(row.classId),
    isOnly: isOnly(row),
    hasMarkedRow: door.hasMarkedRow(row.classId, row.studentId),
  });

/** The lines of the menu on a name, in the groups a thin line parts. It counts only the work on screen. */
export function nameMenuAt(row: NameRow, door: NameActs = DOOR): readonly (readonly NameMenuLine[])[] {
  return linesOf(row, door).map(group =>
    group.map(({ id, name, count, off, lines = [] }) => ({
      id,
      name,
      count: count ?? null,
      off: off ?? '',
      list: lines.map(list => list.map(line => ({ id: line.id, name: line.name, count: line.count }))),
    })),
  );
}

/** A list for the screen to copy, and what to say once it has, or could not. */
interface Copies {
  readonly text: string;
  readonly done: string;
  readonly failed: string;
}

/** What choosing a line of a name's menu did. */
export interface NameChose {
  /** Open Student Page: the screen opens it. */
  readonly opensPage: boolean;
  /** Add Observation, with the student filled in. */
  readonly observes: boolean;
  /** The students the page narrows to now: this one, or none for everyone again. Null leaves it as it is. */
  readonly only: readonly StudentId[] | null;
  readonly copies: Copies | null;
  readonly told: Told | null;
}

const CHOSE: NameChose = { opensPage: false, observes: false, only: null, copies: null, told: null };

const nameOf = ({ classId, studentId }: NameRow, door: NameActs): string =>
  door.readStudents(classId, 'lastName').find(({ id }) => id === studentId)?.name ?? '';

/** Their missing work on screen, oldest first, under who and which class. */
function missingOf(row: NameRow, door: NameActs): Copies {
  const byDay = [...cellsOf(row, door).missing].sort((a, b) => a.assigned.localeCompare(b.assigned));
  const className = door.readClass(row.classId)?.name ?? 'this class';
  return {
    text: missingList(nameOf(row, door), className, byDay),
    done: 'Missing work list copied',
    failed: 'The list could not be copied',
  };
}

/** A line of the menu itself, or of a list it opens: `id` is either's. A marking is offered back. */
export function nameChose(row: NameRow, id: string, door: NameActs = DOOR): NameChose {
  const { classId, studentId } = row;
  if (id === 'page') return { ...CHOSE, opensPage: true };
  if (id === 'observe') return { ...CHOSE, observes: true };
  if (id === 'only') return { ...CHOSE, only: isOnly(row) ? [] : [studentId] };
  if (id === 'copy') return { ...CHOSE, copies: missingOf(row, door) };
  if (id === 'undo') door.unmarkRowCells(classId, studentId);
  const line = linesOf(row, door)
    .flat()
    .flatMap(({ lines = [] }) => lines.flat())
    .find(each => each.id === id);
  if (!line) return CHOSE;
  const ids = line.pieces.map(piece => piece.id);
  const count = door.markRowCells(classId, studentId, ids, line.kinds, line.status);
  return { ...CHOSE, told: count ? toldOf({ classId }, markedWords(line, count, nameOf(row, door)), door) : null };
}

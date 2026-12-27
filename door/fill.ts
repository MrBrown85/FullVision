// Marking many blank cells at once, Missing or Excused, and taking the last such marking back.
import type { BlankStatus } from '../data-api/blanks.ts';
import type { RowKind } from '../data-api/rowMarks.ts';
import { forget } from '../data-api/undo.ts';
import type { Cell as Place } from '../layer/work.ts';
import { may } from './access.ts';
import { readGivenTo } from './blocks.ts';
import { noteChoice } from './changes.ts';
import type { ClassId } from './ids.ts';
import type { Cell } from './marks.ts';
import { layer } from './parts.ts';
import { keepPress, stand, turnBack } from './pressed.ts';
import { isSeparate, markOn } from './separate.ts';
import { gradedWith } from './groups.ts';

/** What a teacher or student would lose sight of under a status. */
const SAYS = new Set(['score', 'level', 'line', 'beyond', 'own', 'tick', 'comment', 'reading']);

/** What a cell holds. One who only has their group's grade is blank: a status sets that aside. */
export function kindOf(cell: Cell): RowKind | null {
  const { parts } = markOn(cell);
  const status = parts['status/']?.put;
  if (status === 'missing' || status === 'excused' || status === 'late') return status;
  const isBlank = !Object.values(parts).some(({ part }) => SAYS.has(part));
  return isBlank || (gradedWith(cell).length > 1 && !isSeparate(cell)) ? 'blank' : null;
}

/** A student who is to write it on a day that hasn't passed is never Missing. */
const isToWrite = (cell: Cell): boolean => {
  const day = markOn(cell).parts['writeOn/']?.put;
  return typeof day === 'string' && day >= layer().today(cell.classId);
};

/** Whether this status can be put here. Work not given to them has no blank to mark, though a mark there can come off. */
export function takesStatus(cell: Cell, status: BlankStatus | null): boolean {
  const { classId, studentId, assessmentId } = cell;
  if (kindOf(cell) !== 'blank') return true;
  return readGivenTo(classId, assessmentId).includes(studentId) && !(status === 'missing' && isToWrite(cell));
}

/** The last marking under each name, on this device, since the app opened. */
const last = new Map<string, readonly string[]>();

const placeOf = ({ studentId, assessmentId }: Cell): Place => ({ student: studentId, work: assessmentId });

/** Marks these cells in one change, and answers with how many. */
export function fill(classId: ClassId, key: string, cells: readonly Cell[], status: BlankStatus | null): number {
  if (!may(classId, 'edit') || !cells.length) return 0;
  const gives = cells.map(cell => ({ ...placeOf(cell), part: 'status' as const, put: status }));
  const { change, refused } = layer().marks.give(classId, gives);
  if (!change) return 0;
  last.set(key, [change]);
  keepPress({ classId, cell: null, key }, [change]);
  return cells.length - refused.length;
}

/** Whether the last marking under this name is still to be taken back. */
export const isFilled = (key: string): boolean => stand(last.get(key) ?? []);

/** Takes it back, except where a cell has changed since. */
export function unfill(classId: ClassId, key: string): void {
  if (!may(classId, 'edit')) return;
  turnBack(last.get(key) ?? []);
  last.delete(key);
  forget(key);
  noteChoice();
}

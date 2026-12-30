// Marking many blank cells at once, Missing or Excused, and taking the last such marking back.
import type { BlankStatus } from '../data-api/blanks.ts';
import type { RowKind } from '../data-api/rowMarks.ts';
import { forget } from '../data-api/undo.ts';
import type { Back } from '../layer/back.ts';
import { orNull } from '../layer/reads.ts';
import type { Cell as Place } from '../layer/work.ts';
import { may } from './access.ts';
import { readGivenTo } from './blocks.ts';
import { noteChoice } from './changes.ts';
import { holdsOnlyGroups } from './groupRows.ts';
import type { ClassId } from './ids.ts';
import type { Cell } from './marks.ts';
import { readMark } from './marks.ts';
import { layer } from './parts.ts';
import { keepPress } from './pressed.ts';
import { markOn } from './separate.ts';

/** What a teacher or student would lose sight of under a status. A score that shows is a grade, below, and one that doesn't,
    from before the work was scored another way, isn't seen. */
const SAYS = new Set(['level', 'line', 'beyond', 'own', 'tick', 'comment', 'reading']);

/** The grade the cell shows, a group's as much as the student's own. */
const isGraded = (cell: Cell): boolean => {
  const { levels, points, complete } = readMark(cell);
  return Object.keys(levels).length > 0 || points !== null || complete !== null;
};

/** What a cell holds. Blank is no grade, no status and no comment, but a comment written to the whole group is not the
    student's own: they are still blank, as in shared/data-quiz-later.ts. */
export function kindOf(cell: Cell): RowKind | null {
  const { parts } = markOn(cell);
  const status = parts['status/']?.put;
  if (status === 'missing' || status === 'excused' || status === 'late') return status;
  if (isGraded(cell)) return null;
  const says = Object.values(parts).some(({ part }) => SAYS.has(part));
  return says && !holdsOnlyGroups(cell) ? null : 'blank';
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

/** The way back from the last marking under each name since the app opened. */
const last = new Map<string, Back>();

type Status = 'missing' | 'excused' | 'late' | null;
/** One cell of a marking, with the status before and after. It is kept on this device too, so the menu still offers to take
    the marking back after the page is opened again. Signing out takes everything named gb_ off the device. */
interface Filled {
  readonly cell: Cell;
  readonly was: Status;
  readonly now: Status;
}
const nameOf = (key: string): string => `gb_filled ${key}`;

function filled(key: string): readonly Filled[] {
  try {
    // oxlint-disable-next-line eslint/no-restricted-globals -- what this device alone remembers
    const kept = localStorage.getItem(nameOf(key)) ?? '[]';
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- written by keepFilled
    return (JSON.parse(kept) as readonly Filled[]).filter(({ cell, now }) => statusOn(cell) === now);
  } catch {
    return [];
  }
}

function keepFilled(key: string, cells: readonly Filled[]): void {
  try {
    // oxlint-disable-next-line eslint/no-restricted-globals -- what this device alone remembers
    localStorage.setItem(nameOf(key), JSON.stringify(cells));
  } catch {
    // Storage is off or full: the marks are saved, and only this menu line is lost with the page.
  }
}

const statusOn = (cell: Cell): Status => orNull('missing', 'excused', 'late')(markOn(cell).parts['status/']?.put);

const placeOf = ({ studentId, assessmentId }: Cell): Place => ({ student: studentId, work: assessmentId });

/** Marks these cells in one change, and answers with how many. */
export function fill(classId: ClassId, key: string, cells: readonly Cell[], status: BlankStatus | null): number {
  if (!may(classId, 'edit') || !cells.length) return 0;
  const gives = cells.map(cell => ({ ...placeOf(cell), part: 'status' as const, put: status }));
  const before = cells.map(cell => ({ cell, was: statusOn(cell), now: status }));
  const { change, refused } = layer().marks.give(classId, gives);
  if (!change) return 0;
  last.set(key, layer().marks.backFrom(classId, [change], null));
  keepFilled(key, before);
  keepPress({ classId, cell: null, key }, [change]);
  return cells.length - refused.length;
}

/** Whether the last marking under this name is still to be taken back. */
export const isFilled = (key: string): boolean => {
  const made = last.get(key);
  return made ? made.stands() : filled(key).length > 0;
};

/** Takes it back, except where a cell has changed since. */
export function unfill(classId: ClassId, key: string): void {
  if (!may(classId, 'edit')) return;
  last.get(key)?.turn();
  // From before the page was opened again: given back as by hand, so whoever is back has what their group has now.
  const gives = filled(key).map(({ cell, was }) => ({ ...placeOf(cell), part: 'status' as const, put: was }));
  if (gives.length) layer().marks.give(classId, gives);
  last.delete(key);
  keepFilled(key, []);
  forget(key);
  noteChoice();
}

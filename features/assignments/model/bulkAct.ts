// What Bulk Edit saves: one box of a row, or one change to every ticked row, each with the way back. A change that moves
// grades is asked about first (`askBulk`). The words are today's (teacher/assign-list.ts, assign-list-bulk.ts).
import { assignDrafts } from '../../../data-api/drafts.ts';
import type { GradeQuestion } from '../../../data-api/gradeQuestions.ts';
import { askDates, countWords } from '../../../data-api/gradeQuestions.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { readLateWork, setLateWork } from '../../../data-api/lateWork.ts';
import type { WorkField } from '../../../data-api/workChanges.ts';
import { askBefore, setOnWork } from '../../../data-api/workChanges.ts';
import type { LateWork, WorkDates } from '../../../data-api/workDates.ts';
import { dayMoved, moveDates, storedDates } from '../../../data-api/workDates.ts';
import type { Told } from './told.ts';
import { done } from './told.ts';

/** A box of a row, or what the bar sets. `move`: all its dates, by a number of days. `late`: Late Work, and `until` a day.
 * Everything a change can be goes in as text. */
export type BulkField = WorkField | 'due' | 'move' | 'late' | 'until';

export interface BulkChange {
  readonly ids: readonly AssessmentId[];
  readonly field: BulkField;
  readonly value: string;
  /** The ticked rows, changed together. */
  readonly isMany: boolean;
  /** The one row's title. */
  readonly title: string;
}

const NAMES = {
  title: 'Title',
  module: 'Module',
  category: 'Category',
  assigned: 'Date Assigned',
  factor: 'Factor',
  sends: 'Students Send',
} as const;

export const MOVES = [
  { days: 1, name: 'All Dates 1 Day Later', done: '1 day later' },
  { days: 7, name: 'All Dates 1 Week Later', done: '1 week later' },
  { days: -1, name: 'All Dates 1 Day Earlier', done: '1 day earlier' },
  { days: -7, name: 'All Dates 1 Week Earlier', done: '1 week earlier' },
] as const;

/** Where each goes, moved by these days: assigned, due and an Until day together. Other Late Work is kept. */
function movedBy(classId: ClassId, ids: readonly AssessmentId[], days: number): Readonly<Record<string, WorkDates>> {
  const move = (day: string) => day && dayMoved(day, days);
  return Object.fromEntries(
    ids.flatMap(id => {
      const now = storedDates(classId, id);
      return now
        ? [[id, { ...now, assigned: move(now.assigned), due: move(now.due), until: move(now.until) }] as const]
        : [];
    }),
  );
}

/** What to ask before it, or null to go ahead. */
export function askBulk(classId: ClassId, { ids, field, value, isMany }: BulkChange): GradeQuestion | null {
  if (field === 'move') {
    const to = movedBy(classId, ids, Number(value));
    const days = Object.fromEntries(Object.entries(to).map(([id, { assigned }]) => [id, assigned]));
    return askDates(classId, ids, days, MOVES.find(each => String(each.days) === value)?.name ?? '');
  }
  if (field === 'due' || field === 'late' || field === 'until') return null;
  return askBefore(classId, ids, field, value, isMany);
}

const isLate = (value: string): value is LateWork => ['keep', 'term', 'until', 'stop'].includes(value);

function setLate(classId: ClassId, { ids, field, value, isMany, title }: BulkChange): Told | null {
  const [late, until] = field === 'until' ? (['until', value] as const) : [value, ''];
  if (!isLate(late)) return null;
  const { count, change } = setLateWork(classId, ids, late, until);
  const [id] = ids;
  if (!isMany && id) return done(`Set Late Work of “${title}” to ${readLateWork(classId)[id]?.words ?? ''}.`, change);
  const left = ids.length - count;
  const others = left === 1 ? '1 left as it was' : `${left} left as they were`;
  return done(`Set Late Work for ${countWords(count)}${left ? `; ${others}` : ''}.`, change);
}

function setDue(classId: ClassId, { ids, value, isMany, title }: BulkChange): Told | null {
  const to = ids.flatMap(id => {
    const now = storedDates(classId, id);
    return now ? [[id, { ...now, due: value }] as const] : [];
  });
  const change = moveDates(classId, Object.fromEntries(to));
  return done(isMany ? `Set Due Date for ${countWords(ids.length)}.` : `Changed the Due Date of “${title}”.`, change);
}

/** Saves it. Null when nothing changed, and for one box that moves no grade, which says enough by itself. */
export function changeBulk(classId: ClassId, change: BulkChange, wasAsked: boolean): Told | null {
  const told = saveBulk(classId, change);
  return change.isMany || wasAsked || change.field === 'late' || change.field === 'until' ? told : null;
}

function saveBulk(classId: ClassId, change: BulkChange): Told | null {
  const { ids, field, value, isMany, title } = change;
  if (field === 'late' || field === 'until') return setLate(classId, change);
  if (field === 'due') return setDue(classId, change);
  if (field === 'move') {
    const by = MOVES.find(({ days }) => String(days) === value)?.done ?? '';
    const moved = moveDates(classId, movedBy(classId, ids, Number(value)));
    return done(`Moved all dates ${by} for ${countWords(ids.length)}.`, moved);
  }
  const undo = setOnWork(classId, ids, field, value);
  return done(
    isMany
      ? `Set ${NAMES[field]} for ${countWords(ids.length)}.`
      : `Changed the ${NAMES[field]} of “${title || 'Untitled'}”.`,
    undo,
  );
}

/** Reopen These 3, Marked Late. */
export function reopened(classId: ClassId, ids: readonly AssessmentId[]): Told | null {
  const { count, change } = setLateWork(classId, ids, 'keep');
  return done(`Reopened ${countWords(count)}, Marked Late.`, change);
}

export function bulkAssigned(classId: ClassId, ids: readonly AssessmentId[]): Told | null {
  const { count, change } = assignDrafts(classId, ids);
  return done(`Assigned ${countWords(count)}.`, change);
}

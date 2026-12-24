// What a change to a bar does to its dates, and its words. Today's rules (teacher/assign-calendar-rules.ts):
// Due is never before Assigned, nor Assigned after Due. Due moved past the last day for late work makes it Yes, Marked
// Late, and that day moved back onto Due makes it No. Until End of Term follows a due date, and dragged becomes a day.
import { dayWords } from '../../../data-api/dayNumbers.ts';
import type { LateWork } from '../../../data-api/workDates.ts';
import type { CalendarPiece } from './calendarLayout.ts';

/** move: the whole bar. until: the end of late work. setDue: the open end of one with no due date. noDue: Remove Due Date. */
export type MoveKind = 'move' | 'assigned' | 'due' | 'until' | 'setDue' | 'noDue';

export interface PieceDates {
  readonly a: number;
  readonly d: number | null;
  readonly late: LateWork;
  readonly until: number | null;
}

export const datesOf = ({ a, d, late, until }: CalendarPiece): PieceDates => ({ a, d, late, until });

export const isSameDates = (one: PieceDates, other: PieceDates): boolean =>
  one.a === other.a && one.d === other.d && one.late === other.late && one.until === other.until;

function dueMoved(piece: CalendarPiece, d: number): PieceDates {
  const now = { ...datesOf(piece), d };
  // Where Late Work isn't shown, its setting is left as it is stored.
  const isPast = piece.takesWork && now.late === 'until' && now.until !== null && d > now.until;
  return isPast ? { ...now, late: 'keep', until: null } : now;
}

/** `by` is in days. For `setDue` it is counted from the date assigned. */
export function moved(piece: CalendarPiece, kind: MoveKind, by: number): PieceDates {
  const now = datesOf(piece);
  const { a, d, until } = now;
  if (kind === 'move')
    return { ...now, a: a + by, d: d === null ? null : d + by, until: until === null ? null : until + by };
  if (kind === 'assigned') return { ...now, a: d === null ? a + by : Math.min(a + by, d) };
  if (kind === 'noDue') return { ...now, d: null };
  if (kind === 'setDue') return { ...now, d: a + Math.max(0, by) };
  if (d === null) return now;
  if (kind === 'due') return dueMoved(piece, Math.max(a, d + by));
  const from = until ?? (piece.close !== null && Number.isFinite(piece.close) ? piece.close : d);
  const day = Math.max(d, from + by);
  return day === d ? { ...now, late: 'stop', until: null } : { ...now, late: 'until', until: day };
}

/** "Moved “Density Lab” to Fri, Dec 4." */
export function moveWords(piece: CalendarPiece, kind: MoveKind, to: PieceDates): string {
  const title = `“${piece.title || 'Untitled'}”`;
  if (kind === 'move') return `Moved ${title} to ${dayWords(to.a)}.`;
  if (kind === 'assigned') return `Set Assigned for ${title} to ${dayWords(to.a)}.`;
  if (kind === 'noDue') return `Removed the due date of ${title}.`;
  if (kind === 'due' || kind === 'setDue') {
    const said = `Set Due for ${title} to ${dayWords(to.d ?? to.a)}`;
    return to.late === piece.late ? `${said}.` : `${said}; Late Work is Yes, Marked Late.`;
  }
  return to.until === null
    ? `Set Late Work for ${title} to No.`
    : `Set Late Work for ${title} to Until ${dayWords(to.until)}.`;
}

/** What the pointer carries while it drags. */
export function tagOf(kind: MoveKind, { a, d, until }: PieceDates): string {
  if (kind === 'move') return d !== null && d !== a ? `${dayWords(a)} to ${dayWords(d)}` : dayWords(a);
  if (kind === 'assigned') return `Assigned ${dayWords(a)}`;
  if (kind === 'until') return until === null ? 'Late Work: No' : `Until ${dayWords(until)}`;
  return `Due ${dayWords(d ?? a)}`;
}

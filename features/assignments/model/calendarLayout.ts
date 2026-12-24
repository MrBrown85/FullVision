// The calendar's rules for where a bar goes: a month's six weeks, the rows in each, and the parts of a bar in a week. A
// copy of today's (teacher/assign-calendar-layout.ts), which has no home in shared/.
//
// A week shows three rows, and the rest wait behind "+ 4 More". What is assigned, due or closing that week comes first, by
// day, then what is passing through, then what has no due date. Late work past a week after the due date is drawn one day
// long, fading, and its last day is drawn alone.
import { dayOf, weekday } from '../../../data-api/dayNumbers.ts';
import type { AssessmentId } from '../../../data-api/ids.ts';
import type { LateWork } from '../../../data-api/workDates.ts';

/** An assessment on the calendar. Days are whole numbers (data-api/dayNumbers.ts). */
export interface CalendarPiece {
  readonly id: AssessmentId;
  readonly title: string;
  readonly isDraft: boolean;
  readonly moduleId: string;
  /** Its module's. '' for none, which is grey. */
  readonly colour: string;
  /** The day assigned, or its due date when it has none. */
  readonly a: number;
  readonly hasNoAssigned: boolean;
  readonly d: number | null;
  /** The last day late work is taken: Infinity for Yes, Marked Late. Null when none is. */
  readonly close: number | null;
  readonly late: LateWork;
  readonly until: number | null;
  readonly takesWork: boolean;
}

export const ROWS = 3;
const FADE = 7;
const DRAWN = 1;

export interface MonthGrid {
  readonly first: number;
  readonly last: number;
  /** The Sunday it starts on, and the Saturday six weeks on. */
  readonly start: number;
  readonly end: number;
}

/** `month` is "2026-12". */
export function monthMoved(month: string, by: number): string {
  const [year, at] = month.split('-').map(Number);
  return new Date(Date.UTC(year ?? 1970, (at ?? 1) - 1 + by, 1)).toISOString().slice(0, 7);
}

export function monthGrid(month: string): MonthGrid {
  const first = dayOf(`${month}-01`) ?? 0;
  const last = (dayOf(`${monthMoved(month, 1)}-01`) ?? 0) - 1;
  const start = first - weekday(first);
  return { first, last, start, end: start + 41 };
}

/** One due before it was assigned covers both days. */
const startOf = ({ a, d }: CalendarPiece): number => (d !== null && d < a ? d : a);
/** The last day of its solid part: Infinity with no due date. */
export const dueEndOf = ({ a, d }: CalendarPiece): number => (d === null ? Infinity : Math.max(d, a));
const endOf = (piece: CalendarPiece): number => Math.max(dueEndOf(piece), piece.close ?? -Infinity);
const isLong = (piece: CalendarPiece): boolean =>
  piece.d !== null && piece.close !== null && piece.close > dueEndOf(piece) + FADE;
/** The last day drawn of long late work. Null for the rest. */
const cutOf = (piece: CalendarPiece): number | null => (isLong(piece) ? dueEndOf(piece) + DRAWN : null);

/** The day long late work ends, when it is in this week. */
const endDayIn = (piece: CalendarPiece, week: number): number | null => {
  const { close } = piece;
  return isLong(piece) && close !== null && Number.isFinite(close) && close >= week && close <= week + 6 ? close : null;
};

/** The days of this week it is drawn on, first and last. */
function spanIn(piece: CalendarPiece, week: number): readonly [number, number] | null {
  const from = Math.max(startOf(piece), week);
  const to = Math.min(cutOf(piece) ?? endOf(piece), week + 6);
  const ends = endDayIn(piece, week);
  if (ends !== null) return from <= to ? [from, ends] : [ends, ends];
  return from <= to ? [from, to] : null;
}

function weekOrder(pieces: readonly CalendarPiece[], week: number): readonly CalendarPiece[] {
  const firstIn = ({ a, d, close }: CalendarPiece): number | null => {
    const days = [a, d, close].filter(day => day !== null && day >= week && day <= week + 6);
    return days.length ? Math.min(...days.map(Number)) : null;
  };
  const rank = (piece: CalendarPiece) => (firstIn(piece) !== null ? 0 : piece.d !== null ? 1 : 2);
  return [...pieces]
    .filter(piece => spanIn(piece, week))
    .sort(
      (one, other) =>
        rank(one) - rank(other) ||
        (rank(one) === 0 ? (firstIn(one) ?? 0) - (firstIn(other) ?? 0) : 0) ||
        startOf(one) - startOf(other),
    );
}

export interface Placed {
  readonly piece: CalendarPiece;
  /** The row, from 0. */
  readonly lane: number;
  readonly from: number;
  readonly to: number;
}

export interface WeekRows {
  readonly placed: readonly Placed[];
  readonly hidden: number;
  readonly rows: number;
}

/** Each piece's row in each week, by `${id}:${week}`: a drag keeps the rows as they were, so no other bar moves. */
export type Lanes = Readonly<Record<string, number>>;

/** Each piece takes the row it had, then the rest go in order, each in the first row it fits. */
function packed(order: readonly CalendarPiece[], week: number, had: Lanes): readonly Placed[] {
  const lanes: (readonly [number, number])[][] = [];
  const placed = new Map<string, Placed>();
  const put = (piece: CalendarPiece, first: number | undefined) => {
    const span = spanIn(piece, week);
    if (!span || placed.has(piece.id)) return;
    const fits = (lane: number) => !(lanes[lane] ?? []).some(([from, to]) => span[1] >= from && span[0] <= to);
    let lane = first ?? 0;
    if (first !== undefined && !fits(lane)) return;
    while (!fits(lane)) lane += 1;
    (lanes[lane] ??= []).push(span);
    placed.set(piece.id, { piece, lane, from: span[0], to: span[1] });
  };
  for (const piece of order) {
    const lane = had[`${piece.id}:${week}`];
    if (lane !== undefined) put(piece, lane);
  }
  for (const piece of order) put(piece, undefined);
  return order.flatMap(({ id }) => placed.get(id) ?? []);
}

/** `lifted` is the piece being dragged, which always shows. */
export function weekRows(
  pieces: readonly CalendarPiece[],
  week: number,
  isOpen: boolean,
  lifted: string | null = null,
  had: Lanes = {},
): WeekRows {
  const all = packed(weekOrder(pieces, week), week, had);
  const placed = all.filter(({ lane, piece }) => lane < ROWS || isOpen || piece.id === lifted);
  return {
    placed,
    hidden: all.length - placed.length,
    rows: Math.max(ROWS, ...placed.map(({ lane }) => lane + 1)),
  };
}

export const lanesOf = (pieces: readonly CalendarPiece[], start: number): Lanes =>
  Object.fromEntries(
    [0, 1, 2, 3, 4, 5].flatMap(at => {
      const week = start + at * 7;
      return packed(weekOrder(pieces, week), week, {}).map(({ piece, lane }) => [`${piece.id}:${week}`, lane]);
    }),
  );

/** A stretch of a bar in one week. */
export interface BarPart {
  /** due: assigned to due. late: striped. fade: its first late day, fading out. last: the day it ends, alone. */
  readonly kind: 'due' | 'late' | 'fade' | 'last';
  readonly from: number;
  readonly to: number;
}

export interface BarShape {
  readonly parts: readonly BarPart[];
  /** Its first day is in this week. */
  readonly isStart: boolean;
  /** round: it ends here. open: it runs on with no end. none: it goes on next week, or fades. */
  readonly end: 'round' | 'open' | 'none';
}

export function shapeOf(piece: CalendarPiece, week: number, gridEnd: number): BarShape {
  const [start, due] = [startOf(piece), dueEndOf(piece)];
  const within = (kind: BarPart['kind'], from: number, to: number): readonly BarPart[] => {
    const [first, last] = [Math.max(from, week), Math.min(to, week + 6)];
    return first <= last ? [{ kind, from: first, to: last }] : [];
  };
  const close = piece.close !== null && piece.close > due ? piece.close : null;
  const cut = cutOf(piece);
  const ends = endDayIn(piece, week);
  const late = close === null ? [] : cut === null ? within('late', due + 1, close) : within('fade', due + 1, cut);
  const parts = [...within('due', start, due), ...late, ...(ends === null ? [] : within('last', ends, ends))];
  const last = parts.at(-1);
  const stops = close !== null && cut !== null ? ends : (close ?? due);
  return {
    parts,
    isStart: start >= week && start <= week + 6,
    end:
      last && last.to === stops
        ? 'round'
        : last && last.kind !== 'fade' && stops === Infinity && last.to === gridEnd
          ? 'open'
          : 'none',
  };
}

/** Long late work past the day drawn, in this week, for the piece selected or dragged: a dashed track to its last day. */
export function trackIn(piece: CalendarPiece, week: number, gridEnd: number): readonly [number, number] | null {
  if (!isLong(piece) || piece.close === null) return null;
  const from = Math.max(dueEndOf(piece) + 1, week);
  const to = Math.min(Number.isFinite(piece.close) ? piece.close : gridEnd, week + 6);
  return from <= to ? [from, to] : null;
}

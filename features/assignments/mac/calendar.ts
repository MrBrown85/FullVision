// The calendar for the Mac: a month laid out, week by week and bar by bar, as it stands or as a drag would leave it.
import { isoOf, shortDayWords } from '../../../data-api/dayNumbers.ts';
import type { AssessmentId, ClassId, ModuleId } from '../../../data-api/ids.ts';
import { readLateWork } from '../../../data-api/lateWork.ts';
import type { WorkAsked } from '../model/asked.ts';
import type { CalendarDay, CalendarMonth } from '../model/calendar.ts';
import { closeOf, lateWords, monthName, readMonth, spokenOf } from '../model/calendar.ts';
import type { CalendarPiece, Lanes, Placed } from '../model/calendarLayout.ts';
import { dueEndOf, lanesOf, monthMoved, ROWS, shapeOf, trackIn, weekRows } from '../model/calendarLayout.ts';
import type { MoveKind } from '../model/calendarMoves.ts';
import { moved, tagOf } from '../model/calendarMoves.ts';
import { LABELS } from '../model/labels.ts';

/** A bar or one of its handles, dragged by this many days. */
interface CalendarDrag {
  readonly id: AssessmentId;
  readonly kind: MoveKind;
  readonly by: number;
}

export interface CalendarWanted {
  /** "2026-12" */
  readonly month: string;
  readonly selected: AssessmentId | null;
  /** Weeks showing every row, by their Sunday. */
  readonly openWeeks: readonly number[];
  readonly drag: CalendarDrag | null;
}

interface CalendarPart {
  /** due: solid. late: striped. fade: its first late day, fading out. last: the day it ends, alone. */
  readonly kind: 'due' | 'late' | 'fade' | 'last';
  /** Columns, 0 to 6. */
  readonly from: number;
  readonly to: number;
}

interface CalendarHandle {
  readonly kind: MoveKind;
  readonly column: number;
  readonly words: string;
  readonly spoken: string;
}

export interface CalendarBar {
  readonly id: AssessmentId;
  readonly title: string;
  readonly isDraft: boolean;
  /** '' for grey. */
  readonly colour: string;
  readonly lane: number;
  readonly from: number;
  readonly to: number;
  readonly parts: readonly CalendarPart[];
  readonly isStart: boolean;
  readonly end: 'round' | 'open' | 'none';
  readonly spoken: string;
  readonly tip: string;
  readonly isSelected: boolean;
  readonly isLifted: boolean;
  readonly handles: readonly CalendarHandle[];
}

/** An outline: where a dragged bar was, or a dashed line to the real last day of long late work. */
interface CalendarLine {
  readonly lane: number;
  readonly from: number;
  readonly to: number;
  readonly colour: string;
  readonly handles: readonly CalendarHandle[];
}

export interface CalendarWeek {
  readonly start: number;
  readonly days: readonly CalendarDay[];
  readonly rows: number;
  readonly bars: readonly CalendarBar[];
  readonly ghost: CalendarLine | null;
  readonly track: CalendarLine | null;
  /** "+ 4 More", or Show Less. '' for neither. */
  readonly more: string;
}

interface CalendarOffer {
  readonly id: string;
  readonly name: string;
}

/** The selected bar's fields. Days as YYYY-MM-DD. */
interface CalendarFields {
  readonly id: AssessmentId;
  readonly title: string;
  readonly assigned: string;
  /** The same as a whole number, as the month's days are. */
  readonly assignedDay: number;
  readonly due: string;
  /** Late Work shows only where work is taken and there is a due date. */
  readonly hasLate: boolean;
  readonly late: string;
  readonly lateWords: string;
  readonly lateChoices: readonly CalendarOffer[];
  /** The last day of its own, '' for none. */
  readonly until: string;
}

interface CalendarFootModule {
  readonly id: ModuleId;
  readonly name: string;
  readonly colour: string;
  readonly isHidden: boolean;
}

interface CalendarHidden {
  readonly id: AssessmentId;
  readonly title: string;
}

export interface CalendarShown {
  readonly name: string;
  readonly previous: string;
  readonly next: string;
  readonly weeks: readonly CalendarWeek[];
  readonly fields: CalendarFields | null;
  /** What the pointer carries while it drags. */
  readonly dragged: string;
  readonly modules: readonly CalendarFootModule[];
  /** Null when the class has none with no due date. */
  readonly noDueHidden: boolean | null;
  readonly hidden: readonly CalendarHidden[];
  readonly hasLoose: boolean;
}

function handlesOf(piece: CalendarPiece, from: number, to: number, start: number, end: number): CalendarHandle[] {
  const { a, d, close, late, takesWork } = piece;
  const isHere = (day: number | null): day is number => day !== null && day >= from && day <= to;
  const handle = (kind: MoveKind, day: number, words: string): CalendarHandle => ({
    kind,
    column: day - start,
    words,
    spoken: kind === 'setDue' ? words : `${words}, Left or Right Arrow to move it`,
  });
  const assigned = isHere(a) ? [handle('assigned', a, `${LABELS.assigned} ${shortDayWords(a)}`)] : [];
  if (d === null) return to === end ? [...assigned, handle('setDue', to, LABELS.setDueHandle)] : assigned;
  const isLate = takesWork && isHere(close) && close > dueEndOf(piece);
  const lateName = late === 'term' ? 'End of Term' : LABELS.until;
  return [
    ...assigned,
    ...(isHere(d) ? [handle('due', d, `${LABELS.due} ${shortDayWords(d)}`)] : []),
    ...(isLate ? [handle('until', close, `${lateName} ${shortDayWords(close)}`)] : []),
  ];
}

/** The month with the dragged piece where it would land. */
function draggedIn(classId: ClassId, shown: CalendarMonth, drag: CalendarDrag | null) {
  const held = drag && shown.pieces.find(({ id }) => id === drag.id);
  if (!drag || !held) return { pieces: shown.pieces, lifted: null, ghost: null, dragged: '', had: {} };
  const to = moved(held, drag.kind, drag.by);
  const lifted = { ...held, ...to, close: closeOf(classId, to, held.takesWork) };
  return {
    pieces: shown.pieces.map(each => (each.id === held.id ? lifted : each)),
    lifted,
    ghost: held,
    dragged: tagOf(drag.kind, to),
    had: lanesOf(shown.pieces, shown.grid.start),
  };
}

interface Drawn {
  readonly shown: CalendarMonth;
  readonly pieces: readonly CalendarPiece[];
  readonly selected: CalendarPiece | null;
  readonly lifted: CalendarPiece | null;
  readonly ghost: CalendarPiece | null;
  readonly had: Lanes;
}

function barOf({ piece, lane, from, to }: Placed, start: number, { shown, selected, lifted }: Drawn): CalendarBar {
  const { end: last } = shown.grid;
  const { parts, isStart, end } = shapeOf(piece, start, last);
  const isSelected = selected?.id === piece.id;
  const title = piece.title || 'Untitled';
  return {
    id: piece.id,
    title,
    isDraft: piece.isDraft,
    colour: piece.colour,
    lane,
    from: from - start,
    to: to - start,
    parts: parts.map(part => ({ kind: part.kind, from: part.from - start, to: part.to - start })),
    isStart,
    end,
    spoken: spokenOf(piece),
    tip: title + lateWords(piece),
    isSelected,
    isLifted: lifted?.id === piece.id,
    handles: isSelected ? handlesOf(piece, from, to, start, last) : [],
  };
}

function weekOf(start: number, openWeeks: readonly number[], drawn: Drawn): CalendarWeek {
  const { shown, pieces, selected, lifted, ghost, had } = drawn;
  const isOpen = openWeeks.includes(start);
  const week = weekRows(pieces, start, isOpen, lifted?.id ?? null, had);
  const was = ghost && weekRows([ghost], start, true, ghost.id, had).placed[0];
  const lineOf = (piece: CalendarPiece, lane: number, from: number, to: number): CalendarLine => ({
    lane,
    from: from - start,
    to: to - start,
    colour: piece.colour,
    handles: [],
  });
  const long = lifted ?? selected;
  const span = long && trackIn(long, start, shown.grid.end);
  const here = week.placed.find(placed => placed.piece.id === long?.id);
  const lane = here?.lane ?? (long ? lanesOf(pieces, shown.grid.start)[`${long.id}:${start - 7}`] : 0) ?? 0;
  const hasEnd =
    here !== undefined && long !== null && long.close !== null && here.from <= long.close && long.close <= here.to;
  const track = long && span && lineOf(long, Math.min(lane, week.rows - 1), span[0], span[1]);
  const ends = long && span && !hasEnd ? handlesOf(long, span[0], span[1], start, shown.grid.end) : [];
  return {
    start,
    days: shown.days.filter(({ day }) => day >= start && day <= start + 6),
    rows: week.rows,
    bars: week.placed.map(placed => barOf(placed, start, drawn)),
    ghost: was ? lineOf(was.piece, had[`${was.piece.id}:${start}`] ?? was.lane, was.from, was.to) : null,
    track: track ? { ...track, handles: ends.filter(({ kind }) => kind === 'until') } : null,
    more: week.hidden ? `+ ${week.hidden} More` : isOpen && week.rows > ROWS ? LABELS.showLess : '',
  };
}

export const dayOrNone = (day: number | null): string => (day === null || !Number.isFinite(day) ? '' : isoOf(day));

function fieldsOf(classId: ClassId, piece: CalendarPiece): CalendarFields {
  const late = readLateWork(classId)[piece.id];
  const hasLate = piece.takesWork && piece.d !== null && Boolean(late?.late);
  return {
    id: piece.id,
    title: piece.title || 'Untitled',
    assigned: dayOrNone(piece.a),
    assignedDay: piece.a,
    due: dayOrNone(piece.d),
    hasLate,
    late: late?.late ?? '',
    lateWords: late?.words ?? '',
    lateChoices: (late?.choices ?? []).map(({ id, name }) => ({ id, name })),
    until: late?.until ?? '',
  };
}

export function readCalendar(classId: ClassId, asked: WorkAsked, wanted: CalendarWanted): CalendarShown {
  const { month, openWeeks, drag } = wanted;
  const shown = readMonth(classId, month, asked);
  const { dragged, ...held } = draggedIn(classId, shown, drag);
  const selected = shown.pieces.find(({ id }) => id === wanted.selected) ?? null;
  const drawn = { shown, selected, ...held };
  return {
    name: shown.name,
    previous: monthName(monthMoved(month, -1)),
    next: monthName(monthMoved(month, 1)),
    weeks: [0, 1, 2, 3, 4, 5].map(at => weekOf(shown.grid.start + at * 7, openWeeks, drawn)),
    fields: selected && fieldsOf(classId, selected),
    dragged,
    modules: shown.modules.map(({ id, name, colour, isHidden }) => ({ id, name, colour, isHidden })),
    noDueHidden: shown.noDue?.isHidden ?? null,
    hidden: shown.hidden.map(({ id, title }) => ({ id, title })),
    hasLoose: shown.hasLoose,
  };
}

/** The month `by` months on. */
export const calendarMonth = (month: string, by: number): string => monthMoved(month, by);

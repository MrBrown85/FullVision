// The calendar: a month of the class's assessments as bars from the day each is assigned to the day it is due.
import { readHidden } from '../../../data-api/calendarKeep.ts';
import { readTerms } from '../../../data-api/classes.ts';
import { readToday } from '../../../data-api/classObservations.ts';
import type { Assignment } from '../../../data-api/classAssignments.ts';
import { readAssignments } from '../../../data-api/classAssignments.ts';
import { readModules } from '../../../data-api/competencies.ts';
import { dayOf, dayWords, isoOf, shortDayWords, weekday } from '../../../data-api/dayNumbers.ts';
import type { AssessmentId, ClassId, ModuleId } from '../../../data-api/ids.ts';
import { readLateWork } from '../../../data-api/lateWork.ts';
import { readNoSchool } from '../../../data-api/noSchool.ts';
import { classTakesWork } from '../../../data-api/showLists.ts';
import { sendsOn } from '../../../data-api/workChanges.ts';
import type { WorkDates } from '../../../data-api/workDates.ts';
import { storedDates } from '../../../data-api/workDates.ts';
import { FIRST_COLOUR } from '../../../data-api/workOrder.ts';
import { termEndOf } from '../../../data-api/lateWork.ts';
import { keptAsked } from '../../../data-api/changes.ts';
import type { WorkAsked } from './asked.ts';
import type { CalendarPiece, MonthGrid } from './calendarLayout.ts';
import { dueEndOf, monthGrid } from './calendarLayout.ts';
import { matching } from './list.ts';

export interface CalendarDay {
  readonly day: number;
  /** "4", or "Dec 1" on the 1st and the first day shown. */
  readonly number: string;
  /** "Today, Fri, Dec 4, No School" */
  readonly spoken: string;
  readonly isToday: boolean;
  readonly isWeekend: boolean;
  readonly isOutside: boolean;
  readonly isNoSchool: boolean;
  /** "Term 1 Ends". '' for none. */
  readonly termEnds: string;
}

interface CalendarModule {
  readonly id: ModuleId;
  readonly name: string;
  readonly colour: string;
  readonly isHidden: boolean;
}

export interface CalendarMonth {
  readonly grid: MonthGrid;
  /** "December 2026" */
  readonly name: string;
  readonly days: readonly CalendarDay[];
  /** Those Search, Filter and the foot leave. One with neither date has no day to be on. */
  readonly pieces: readonly CalendarPiece[];
  /** The modules in use, each a button at the foot. */
  readonly modules: readonly CalendarModule[];
  /** The class has work with no due date, and whether it is hidden. Null when it has none. */
  readonly noDue: { readonly isHidden: boolean } | null;
  readonly hidden: readonly HiddenPiece[];
  /** A grey bar shows. */
  readonly hasLoose: boolean;
}
interface HiddenPiece {
  readonly id: AssessmentId;
  readonly title: string;
}

const monthWords = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
export const monthName = (month: string): string => monthWords.format(new Date(`${month}-01T00:00:00Z`));

/** The last day late work is taken, for these dates. */
export function closeOf(
  classId: ClassId,
  { d, late, until }: Pick<CalendarPiece, 'd' | 'late' | 'until'>,
  takesWork: boolean,
): number | null {
  if (!takesWork || d === null || late === 'stop') return null;
  if (late === 'until') return until;
  return late === 'term' ? (dayOf(termEndOf(classId, isoOf(d))) ?? Infinity) : Infinity;
}

function pieceFrom(
  classId: ClassId,
  { id, title, isDraft, moduleId }: Pick<Assignment, 'id' | 'title' | 'isDraft' | 'moduleId'>,
  dates: WorkDates,
  colours: ReadonlyMap<string, string>,
): CalendarPiece | null {
  const [assigned, d, until] = [dayOf(dates.assigned), dayOf(dates.due), dayOf(dates.until)];
  const a = assigned ?? d;
  if (a === null) return null;
  const takesWork = classTakesWork(classId) && sendsOn(classId, id) !== 'nothing';
  const { late } = dates;
  return {
    id,
    title,
    isDraft,
    moduleId: moduleId !== null && colours.has(moduleId) ? moduleId : '',
    colour: colours.get(moduleId ?? '') ?? '',
    a,
    hasNoAssigned: assigned === null,
    d,
    close: closeOf(classId, { d, late, until }, takesWork),
    late,
    until,
    takesWork,
  };
}

/** One nobody gave a colour takes the first. */
const modulesOf = (classId: ClassId) =>
  readModules(classId).map(module => ({ ...module, colour: module.colour || FIRST_COLOUR }));

function piecesOf(classId: ClassId, work: readonly Assignment[]): readonly CalendarPiece[] {
  const colours = new Map<string, string>(modulesOf(classId).map(({ id, colour }) => [id, colour]));
  return work.flatMap(each => {
    const dates = storedDates(classId, each.id);
    return (dates && pieceFrom(classId, each, dates, colours)) ?? [];
  });
}

function daysOf(classId: ClassId, grid: MonthGrid): readonly CalendarDay[] {
  const today = dayOf(readToday(classId));
  const off = readNoSchool(classId);
  const ends = readTerms(classId).map(({ name, ends: last }) => ({ day: dayOf(last), words: `${name} Ends` }));
  return Array.from({ length: 42 }, (_, at) => {
    const day = grid.start + at;
    const date = Number(isoOf(day).slice(8));
    const isNoSchool = off.includes(day);
    return {
      day,
      number: date === 1 || at === 0 ? shortDayWords(day) : String(date),
      spoken: `${day === today ? 'Today, ' : ''}${dayWords(day)}${isNoSchool ? ', No School' : ''}`,
      isToday: day === today,
      isWeekend: weekday(day) === 0 || weekday(day) === 6,
      isOutside: day < grid.first || day > grid.last,
      isNoSchool,
      termEnds: ends
        .filter(end => end.day === day)
        .map(({ words }) => words)
        .join(', '),
    };
  });
}

/** `month` is "2026-12". */
export const readMonth = (classId: ClassId, month: string, asked: WorkAsked): CalendarMonth =>
  monthNow(classId, { month, asked });

const monthNow = keptAsked((classId: ClassId, { month, asked }: MonthAsked): CalendarMonth =>
  monthOf(classId, month, asked),
);
interface MonthAsked {
  readonly month: string;
  readonly asked: WorkAsked;
}

function monthOf(classId: ClassId, month: string, asked: WorkAsked): CalendarMonth {
  const all = readAssignments(classId);
  const { modules, pieces, isNoDue } = readHidden(classId);
  const shown = matching(all, asked).filter(
    ({ id, moduleId, due }) => !pieces.includes(id) && !(moduleId && modules.includes(moduleId)) && !(isNoDue && !due),
  );
  const bars = piecesOf(classId, shown);
  const grid = monthGrid(month);
  return {
    grid,
    name: monthName(month),
    days: daysOf(classId, grid),
    pieces: bars,
    modules: modulesOf(classId)
      .filter(({ id }) => all.some(({ moduleId }) => moduleId === id))
      .map(module => ({ ...module, isHidden: modules.includes(module.id) })),
    noDue: all.some(({ due }) => !due) ? { isHidden: isNoDue } : null,
    hidden: all.filter(({ id }) => pieces.includes(id)).map(({ id, title }) => ({ id, title: title || 'Untitled' })),
    hasLoose: bars.some(({ moduleId }) => !moduleId),
  };
}

/** Its late work, however much of it is drawn. */
export function lateWords(piece: CalendarPiece): string {
  const { d, close, late } = piece;
  if (d === null || close === null || close <= dueEndOf(piece)) return '';
  if (close === Infinity) return ', late work, no last day';
  return `, late work until ${late === 'term' ? 'the end of term, ' : ''}${shortDayWords(close)}`;
}

/** What a bar says to a screen reader. */
export function spokenOf(piece: CalendarPiece): string {
  const { a, d, title, isDraft } = piece;
  const name = `${isDraft ? 'Draft: ' : ''}${title || 'Untitled'}, `;
  if (d === null) return `${name}from ${shortDayWords(a)}, no due date`;
  if (d < a) return `${name}due ${shortDayWords(d)}, before its date assigned ${shortDayWords(a)}${lateWords(piece)}`;
  const days = a === d ? `due ${shortDayWords(d)}` : `${shortDayWords(a)} to ${shortDayWords(d)}`;
  return name + days + lateWords(piece);
}

/** Over a bar's menu: "Oct 30 to Nov 6, late until Nov 13". */
export function menuDays({ a, d, close }: CalendarPiece): string {
  if (d === null) return `From ${shortDayWords(a)}, no due date`;
  const days = a === d ? `Due ${shortDayWords(d)}` : `${shortDayWords(a)} to ${shortDayWords(d)}`;
  if (close === Infinity) return `${days}, late work marked late`;
  return close === null ? days : `${days}, late until ${shortDayWords(close)}`;
}

/** Whether students can't send to it now, so Reopen is offered. */
export const isClosed = (classId: ClassId, id: AssessmentId): boolean => readLateWork(classId)[id]?.isClosed === true;

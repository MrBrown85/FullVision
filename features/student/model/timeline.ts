// A student's observations along the year, from the first to today: where each mark, month and long gap sits, from 0 at the
// left to 1 at the right, and what is said of it.
import type { ClassObservation } from '../../../data-api/classObservations.ts';
import { coverOf, isPrivate } from '../../../data-api/classObservations.ts';
import type { ObservationId } from '../../../data-api/ids.ts';
import type { ObservationType } from '../../../data-api/observations.ts';
import { dayNumbered, longDay, numberOfDay, shortDay, shortMonth, typeName } from './words.ts';

export interface TimelineMark {
  readonly id: ObservationId;
  readonly key: string;
  readonly at: number;
  /** How many of the same day are under it. */
  readonly stack: number;
  readonly type: ObservationType | null;
  /** About an assessment: a square. */
  readonly isLinked: boolean;
  /** "Sep 12 · Concern · Private". A private one says no words until it is shown. */
  readonly said: string;
}

interface TimelineGap {
  readonly from: number;
  readonly to: number;
  /** "No notes for 23 days", and with its dates. */
  readonly words: string;
  readonly full: string;
}

interface TimelineTick {
  readonly at: number;
  readonly name: string;
}

export interface Timeline {
  /** "Sep 12 to today". */
  readonly range: string;
  readonly marks: readonly TimelineMark[];
  readonly ticks: readonly TimelineTick[];
  readonly gaps: readonly TimelineGap[];
  readonly today: number;
  /** "Notes on Sep 12 and Oct 3." '' for too many days to list. */
  readonly dates: string;
}

const LONG_GAP = 14;
const WEEKS_UNTIL = 84;
const LEAST_SPAN = 7;
const MOST_LISTED = 10;
const LINE_LENGTH = 90;

/** "Oct 3", with the year when it is not this one. */
const dayIn = (today: string) => (day: string) =>
  day.slice(0, 4) === today.slice(0, 4) ? shortDay(day) : longDay(day);

function firstLine(text: string): string {
  const line = text.split('\n')[0]?.trim() ?? '';
  return line.length > LINE_LENGTH ? `${line.slice(0, LINE_LENGTH - 1)}…` : line;
}

function sayMark(note: ClassObservation, uncovered: ReadonlySet<string>, name: (day: string) => string): string {
  const { text } = coverOf(note, uncovered);
  const work = note.work === null ? '' : note.work || 'Assessment';
  const about = [name(note.day), typeName(note.type), isPrivate(note) && 'Private', work].filter(Boolean).join(' · ');
  return text ? `${about}: ${firstLine(text)}` : about;
}

function gapsOf(days: readonly string[], today: string, atOf: (day: number) => number): readonly TimelineGap[] {
  const name = dayIn(today);
  const ends = [...new Set([...days, today])].sort();
  return ends.slice(1).flatMap((to, index) => {
    const from = ends[index] ?? to;
    const count = numberOfDay(to) - numberOfDay(from);
    if (count <= LONG_GAP) return [];
    const words = `No notes for ${count} days`;
    const isToNow = to === today && !days.includes(today);
    const full = `${words}, ${isToNow ? `since ${name(from)}` : `${name(from)} to ${name(to)}`}`;
    return { from: atOf(numberOfDay(from)), to: atOf(numberOfDay(to)), words, full };
  });
}

/** Each Monday, or once there are too many the first of each month, with the year in January. */
function ticksOf(start: number, end: number, atOf: (day: number) => number): Timeline['ticks'] {
  const isWeekly = end - start <= WEEKS_UNTIL;
  const days = Array.from({ length: end - start + 1 }, (_, at) => start + at);
  return days.flatMap(number => {
    const day = dayNumbered(number);
    // Day 0 was a Thursday.
    if (isWeekly ? (number + 3) % 7 : !day.endsWith('-01')) return [];
    const month = day.slice(5, 7) === '01' ? `${shortMonth(day)} ${day.slice(0, 4)}` : shortMonth(day);
    return { at: atOf(number), name: isWeekly ? shortDay(day) : month };
  });
}

function listDays(days: readonly string[], today: string): string {
  if (days.length > MOST_LISTED) return '';
  const names = days.map(dayIn(today));
  const last = names.at(-1) ?? '';
  if (names.length === 1) return `A note on ${last}.`;
  return `Notes on ${names.slice(0, -1).join(', ')} and ${last}.`;
}

/** Null with none. `notes`: the newest first. */
export function timelineOf(
  notes: readonly ClassObservation[],
  today: string,
  uncovered: ReadonlySet<string>,
): Timeline | null {
  const oldest = [...notes].reverse();
  const days = [...new Set(oldest.map(({ day }) => day))];
  const first = days[0];
  if (!first) return null;
  const end = Math.max(numberOfDay(today), numberOfDay(days.at(-1) ?? today));
  const start = Math.min(numberOfDay(first), end - LEAST_SPAN);
  const atOf = (day: number) => Math.min(1, Math.max(0, (day - start) / (end - start)));
  const name = dayIn(today);
  return {
    range: `${name(dayNumbered(start))} to ${end === numberOfDay(today) ? 'today' : name(dayNumbered(end))}`,
    marks: oldest.map((note, index) => ({
      id: note.id,
      key: coverOf(note, uncovered).key,
      at: atOf(numberOfDay(note.day)),
      stack: oldest.slice(0, index).filter(({ day }) => day === note.day).length,
      type: note.type,
      isLinked: note.work !== null,
      said: sayMark(note, uncovered, name),
    })),
    ticks: ticksOf(start, end, atOf),
    gaps: gapsOf(days, today, atOf),
    today: atOf(numberOfDay(today)),
    dates: listDays(days, today),
  };
}

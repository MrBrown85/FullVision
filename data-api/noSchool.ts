// A class's No School days (teacher/assign-calendar-days.ts). What is due or closes on one moves to the next school day,
// and moves back when the day is taken off, if it is still where the day put it. A date assigned never moves, so no grade
// does. What a day moved is kept with it, here and on the server, in the shape today's page keeps.
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, numberOf, oneOf, textOf } from './check.ts';
import { dayOf, dayWords, isoOf, weekday } from './dayNumbers.ts';
import type { AssessmentId, ChangeId, ClassId } from './ids.ts';
import { toAssessmentId } from './ids.ts';
import './layer.ts';
import { readOtherClasses } from './otherClasses.ts';
import { ClassCopies } from '../shared/class-copies.ts';
import { getAssessments } from '../shared/data-assessments.ts';
import { loadClass } from '../shared/data-class-loading.ts';
import { NoSchoolDays } from '../shared/data-no-school.ts';
import { classTakesWork } from './showLists.ts';
import { remember, undoChange } from './undo.ts';
import { sendsOn } from './workChanges.ts';
import type { LateWork, WorkDates } from './workDates.ts';
import { moveDates, settled, storedDates } from './workDates.ts';

/** A piece's dates, by number, as they are kept. */
interface Dates {
  readonly a: number | null;
  readonly d: number | null;
  readonly late: LateWork;
  readonly until: number | null;
}
interface Move {
  readonly aid: AssessmentId;
  readonly from: Dates;
  readonly to: Dates;
}
type Days = Readonly<Record<string, readonly Move[]>>;

const PART = 'assign-cal-noschool';
const LATE = ['keep', 'term', 'until', 'stop'] as const;

function toDates(value: unknown): Dates {
  const { a, d, late, until } = fieldsOf(value);
  return { a: numberOf(a), d: numberOf(d), late: oneOf(late, LATE) ?? 'keep', until: numberOf(until) };
}

const readDays = kept((classId: ClassId): Days =>
  Object.fromEntries(
    Object.entries(fieldsOf(ClassCopies.parsed(PART, classId, {}))).map(([day, moves]) => [
      day,
      listOf(moves)
        .map(fieldsOf)
        .filter(({ aid, from, to }) => textOf(aid) && from && to)
        .map(({ aid, from, to }) => ({ aid: toAssessmentId(aid), from: toDates(from), to: toDates(to) })),
    ]),
  ),
);

/** The days marked. */
export const readNoSchool = kept((classId: ClassId): readonly number[] => Object.keys(readDays(classId)).map(Number));

/** The device's copy, then the server's. Null takes the day off. */
function keepDay(classId: ClassId, day: number, moves: readonly Move[] | null): void {
  const { [String(day)]: _, ...others } = readDays(classId);
  const all = moves ? { ...others, [String(day)]: moves } : others;
  if (Object.keys(all).length) ClassCopies.trySet(PART, classId, JSON.stringify(all));
  else ClassCopies.remove(PART, classId);
  NoSchoolDays.saveDay(classId, day, moves && [...moves]);
  noteChoice();
}

/** Asks the server for the class's days. `isOpening`: the calendar has just opened on it. */
export function lookForNoSchool(classId: ClassId, isOpening: boolean): void {
  NoSchoolDays.readDays(classId, isOpening, noteChoice).catch(() => undefined);
}

const isSchoolDay = (days: Days, day: number): boolean =>
  weekday(day) !== 0 && weekday(day) !== 6 && !days[String(day)];

function nextSchoolDay(days: Days, after: number): number {
  let day = after + 1;
  while (!isSchoolDay(days, day)) day += 1;
  return day;
}

const numbered = ({ assigned, due, late, until }: WorkDates): Dates => ({
  a: dayOf(assigned),
  d: dayOf(due),
  late,
  until: dayOf(until),
});
/** Only its due date and Late Work move, so its date assigned is the one it has. */
const written = (to: Dates, now: WorkDates): WorkDates => ({
  assigned: now.assigned,
  due: to.d === null ? '' : isoOf(to.d),
  late: to.late,
  until: to.until === null ? '' : isoOf(to.until),
});
const isSamePlace = (one: Dates, other: Dates): boolean =>
  one.d === other.d && one.late === other.late && one.until === other.until;

const idsOf = (classId: ClassId): readonly AssessmentId[] =>
  listOf(getAssessments(classId)).map(row => toAssessmentId(fieldsOf(row)['id']));

/** What marking the day would move, hidden from the calendar or not. */
function movesFor(classId: ClassId, day: number): readonly Move[] {
  const next = nextSchoolDay(readDays(classId), day);
  const takesWork = classTakesWork(classId);
  return idsOf(classId).flatMap(aid => {
    const now = storedDates(classId, aid);
    if (!now) return [];
    const from = numbered(now);
    const closes = takesWork && sendsOn(classId, aid) !== 'nothing' && from.late === 'until' && from.until === day;
    const moved = { ...from, ...(from.d === day && { d: next }), ...(closes && { until: next }) };
    const to = numbered(settled(written(moved, now)));
    return isSamePlace(from, to) ? [] : [{ aid, from, to: { ...to, a: from.a } }];
  });
}

/** Another class the same day can be marked for. */
export interface NoSchoolElsewhere {
  readonly classId: ClassId;
  readonly name: string;
  /** How many due dates and last days would move. */
  readonly count: number;
}

/** The teacher's other classes that still have school that day, each read first. */
export async function readNoSchoolElsewhere(classId: ClassId, day: number): Promise<readonly NoSchoolElsewhere[]> {
  const others = readOtherClasses(classId);
  await Promise.all(others.map(({ id }) => loadClass(id)));
  return others
    .filter(({ id }) => isSchoolDay(readDays(id), day))
    .map(({ id, name }) => ({ classId: id, name, count: movesFor(id, day).length }));
}

/** What a day did, in words, with the way back. */
export interface NoSchoolTold {
  readonly words: string;
  readonly change: ChangeId;
}

/** "3 Due Dates Moved", "1 Until Day Moved", "2 Dates Moved". */
function countWords(moves: readonly Move[], verb: string): string {
  const isDue = moves.every(({ from, to }) => from.d !== to.d);
  const isUntil = moves.every(({ from, to }) => from.d === to.d);
  const what = isDue ? 'Due Date' : isUntil ? 'Until Day' : 'Date';
  return `${moves.length} ${what}${moves.length === 1 ? '' : 's'} ${verb}`;
}

/** Moves each to its `to`, or back to its `from`. */
function place(classId: ClassId, moves: readonly Move[], end: 'from' | 'to'): ChangeId | null {
  const to = moves.flatMap(move => {
    const now = storedDates(classId, move.aid);
    return now ? [[move.aid, written(move[end], now)] as const] : [];
  });
  return moveDates(classId, Object.fromEntries(to));
}

/** Marks the day in each class, the open one first. */
export function markNoSchool(classIds: readonly ClassId[], day: number): NoSchoolTold | null {
  const marked = classIds
    .filter(id => may(id, 'edit') && isSchoolDay(readDays(id), day))
    .map(id => ({ id, moves: movesFor(id, day), next: nextSchoolDay(readDays(id), day) }));
  const [first] = marked;
  if (!first) return null;
  const changes = marked.map(({ id, moves }) => {
    keepDay(id, day, moves);
    return place(id, moves, 'to');
  });
  const change = remember({
    classId: first.id,
    cell: null,
    isApart: true,
    stands: () => marked.some(({ id }) => String(day) in readDays(id)),
    takeBack: () => {
      for (const { id } of marked) keepDay(id, day, null);
      for (const each of changes) if (each) undoChange(each);
      return () => markNoSchool(classIds, day) !== null;
    },
  });
  const all = marked.flatMap(({ moves }) => moves);
  const said = `No School on ${dayWords(day)}`;
  const words = all.length ? `${said}: ${countWords(all, 'Moved')} to ${dayWords(first.next)}.` : `${said}.`;
  return { words, change };
}

interface Hop {
  readonly day: string;
  readonly move: Move;
}

/** A later No School day may have pushed a piece on from where this one put it. Where it ended up, and the later days'
 * moves that only held it because of this one. */
function followed(days: Days, from: string, move: Move): { readonly last: Move; readonly hops: readonly Hop[] } {
  const hops: Hop[] = [];
  let last = move;
  for (;;) {
    const hop = Object.entries(days)
      .filter(([day]) => day !== from)
      .flatMap(([day, moves]) => moves.map(each => ({ day, move: each })))
      .find(
        ({ move: each }) =>
          each.aid === move.aid && isSamePlace(each.from, last.to) && !hops.some(had => had.move === each),
      );
    if (!hop) return { last, hops };
    hops.push(hop);
    last = hop.move;
  }
}

/** Takes the day off again. Each piece still where the day, and any after it, put it goes back to where it began. */
export function markSchool(classId: ClassId, day: number): NoSchoolTold | null {
  const days = readDays(classId);
  const moves = days[String(day)];
  if (!moves || !may(classId, 'edit')) return null;
  const back = moves.flatMap(move => {
    const { last, hops } = followed(days, String(day), move);
    const now = storedDates(classId, move.aid);
    return now && isSamePlace(numbered(now), last.to) ? [{ move, hops }] : [];
  });
  for (const { day: later, move } of back.flatMap(({ hops }) => hops))
    keepDay(
      classId,
      Number(later),
      (readDays(classId)[later] ?? []).filter(each => each.aid !== move.aid || !isSamePlace(each.from, move.from)),
    );
  keepDay(classId, day, null);
  const placed = place(
    classId,
    back.map(({ move }) => move),
    'from',
  );
  const change = remember({
    classId,
    cell: null,
    isApart: true,
    stands: () => !(String(day) in readDays(classId)),
    takeBack: () => {
      for (const later of new Set([String(day), ...back.flatMap(({ hops }) => hops.map(hop => hop.day))]))
        keepDay(classId, Number(later), days[later] ?? []);
      if (placed) undoChange(placed);
      return () => markSchool(classId, day) !== null;
    },
  });
  const words = back.length
    ? `${countWords(
        back.map(({ move }) => move),
        'Moved Back',
      )}.`
    : `School Is On ${dayWords(day)}.`;
  return { words, change };
}

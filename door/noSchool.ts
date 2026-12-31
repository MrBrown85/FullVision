// A class's No School days. What is due or closes on one moves to the next school day, and moves back when the day is
// taken off, if it is still where the day put it. A date assigned never moves, so no grade does. A day and what it moves
// are one change.
import { dayOf, dayWords, isoOf, weekday } from '../data-api/dayNumbers.ts';
import type { DayDates, DayMove } from '../layer/fields.ts';
import type { Edit } from '../layer/change.ts';
import { may } from './access.ts';
import { kept } from './changes.ts';
import type { ClassId, ChangeId } from './ids.ts';
import { bring } from './open.ts';
import { readOtherClasses } from './otherClasses.ts';
import { layer } from './parts.ts';
import { keepPress } from './pressed.ts';
import { classTakesWork } from './showLists.ts';
import { sendsOn } from './workChanges.ts';
import type { WorkDates } from './workDates.ts';
import { dateEdits, settled, storedDates } from './workDates.ts';

/** Another class the same day can be marked for. */
export interface NoSchoolElsewhere {
  readonly classId: ClassId;
  readonly name: string;
  /** How many due dates and last days would move. */
  readonly count: number;
}

/** What a day did, in words, with the way back. */
export interface NoSchoolTold {
  readonly words: string;
  readonly change: ChangeId;
}

type Days = ReadonlyMap<string, readonly DayMove[]>;

const readDays = kept((classId: ClassId): Days => layer().noSchool.days(classId));

/** The days marked. */
export const readNoSchool = kept((classId: ClassId): readonly number[] =>
  [...readDays(classId).keys()].flatMap(day => dayOf(day) ?? []),
);

/** They come with the class. */
export const lookForNoSchool = (_classId: ClassId, _isOpening: boolean): void => undefined;

const isSchoolDay = (days: Days, day: number): boolean =>
  weekday(day) !== 0 && weekday(day) !== 6 && !days.has(isoOf(day));

function nextSchoolDay(days: Days, after: number): number {
  let day = after + 1;
  while (!isSchoolDay(days, day)) day += 1;
  return day;
}

/** Only its due date and Late Work move. */
const movable = ({ due, late, until }: WorkDates): DayDates => ({ due, late, until });

const isSamePlace = (one: DayDates, other: DayDates): boolean =>
  one.due === other.due && one.late === other.late && one.until === other.until;

/** What marking the day would move, hidden from the calendar or not. */
function movesFor(classId: ClassId, day: number): readonly DayMove[] {
  const [on, next] = [isoOf(day), isoOf(nextSchoolDay(readDays(classId), day))];
  const takesWork = classTakesWork(classId);
  return layer()
    .work.list(classId)
    .flatMap(({ id: work }) => {
      const now = storedDates(classId, work);
      if (!now) return [];
      const closes = takesWork && sendsOn(classId, work) !== 'nothing' && now.late === 'until' && now.until === on;
      const to = settled({ ...now, ...(now.due === on && { due: next }), ...(closes && { until: next }) });
      return isSamePlace(now, to) ? [] : [{ work, from: movable(now), to: movable(to) }];
    });
}

/** The teacher's other classes that still have school that day, each read first. One that can't be had is left out. */
export async function readNoSchoolElsewhere(classId: ClassId, day: number): Promise<readonly NoSchoolElsewhere[]> {
  const others = readOtherClasses(classId);
  const hasCome = await Promise.all(
    others.map(({ id }) =>
      bring(id).then(
        () => true,
        () => false,
      ),
    ),
  );
  return others
    .filter(({ id }, at) => hasCome[at] && isSchoolDay(readDays(id), day))
    .map(({ id, name }) => ({ classId: id, name, count: movesFor(id, day).length }));
}

/** "3 Due Dates Moved", "1 Until Day Moved", "2 Dates Moved". */
function countWords(moves: readonly DayMove[], verb: string): string {
  const isDue = moves.every(({ from, to }) => from.due !== to.due);
  const isUntil = moves.every(({ from, to }) => from.due === to.due);
  const what = isDue ? 'Due Date' : isUntil ? 'Until Day' : 'Date';
  return `${moves.length} ${what}${moves.length === 1 ? '' : 's'} ${verb}`;
}

/** The edits that put each at its `to`, or back at its `from`. */
function placing(classId: ClassId, moves: readonly DayMove[], end: 'from' | 'to'): readonly Edit[] {
  const to = moves.flatMap(move => {
    const now = storedDates(classId, move.work);
    return now ? [[move.work, { ...now, ...move[end] }] as const] : [];
  });
  return dateEdits(classId, Object.fromEntries<WorkDates>(to));
}

/** Marks the day in each class, the open one first. */
export function markNoSchool(classIds: readonly ClassId[], day: number): NoSchoolTold | null {
  const marked = classIds
    .filter(id => may(id, 'edit') && isSchoolDay(readDays(id), day))
    .map(id => ({ id, moves: movesFor(id, day), next: nextSchoolDay(readDays(id), day) }));
  const [first] = marked;
  if (!first) return null;
  const { changes, noSchool } = layer();
  const made = marked.map(({ id, moves }) =>
    changes.add(id, [...noSchool.marking(id, isoOf(day), moves), ...placing(id, moves, 'to')]),
  );
  const change = keepPress({ classId: first.id, cell: null, isApart: true }, made);
  const all = marked.flatMap(({ moves }) => moves);
  const said = `No School on ${dayWords(day)}`;
  const words = all.length ? `${said}: ${countWords(all, 'Moved')} to ${dayWords(first.next)}.` : `${said}.`;
  return { words, change };
}

interface Hop {
  readonly day: string;
  readonly move: DayMove;
}

/** A later No School day may have pushed a piece on from where this one put it. Where it ended up, and the later days'
    moves that only held it because of this one. */
function followed(days: Days, from: string, move: DayMove): { readonly last: DayMove; readonly hops: readonly Hop[] } {
  const others = [...days].flatMap(([day, moves]) => (day === from ? [] : moves.map(each => ({ day, move: each }))));
  const hops: Hop[] = [];
  let last = move;
  const next = (): Hop | undefined =>
    others.find(
      hop => hop.move.work === move.work && isSamePlace(hop.move.from, last.to) && !hops.some(had => had === hop),
    );
  for (let hop = next(); hop; hop = next()) {
    hops.push(hop);
    last = hop.move;
  }
  return { last, hops };
}

/** The later days without the moves that only held a piece because of this one. */
function unhopped(classId: ClassId, days: Days, hops: readonly Hop[]): readonly Edit[] {
  const gone = new Set(hops.map(({ move }) => move));
  return [...new Set(hops.map(({ day }) => day))].flatMap(day =>
    layer().noSchool.marking(
      classId,
      day,
      (days.get(day) ?? []).filter(move => !gone.has(move)),
    ),
  );
}

/** Takes the day off again. Each piece still where the day, and any after it, put it goes back to where it began. */
export function markSchool(classId: ClassId, day: number): NoSchoolTold | null {
  const days = readDays(classId);
  const moves = days.get(isoOf(day));
  if (!moves || !may(classId, 'edit')) return null;
  const back = moves.flatMap(move => {
    const { last, hops } = followed(days, isoOf(day), move);
    const now = storedDates(classId, move.work);
    return now && isSamePlace(now, last.to) ? [{ move, hops }] : [];
  });
  const { changes, noSchool } = layer();
  const put = back.map(({ move }) => move);
  const made = changes.add(classId, [
    ...noSchool.marking(classId, isoOf(day), null),
    ...unhopped(
      classId,
      days,
      back.flatMap(({ hops }) => hops),
    ),
    ...placing(classId, put, 'from'),
  ]);
  const change = keepPress({ classId, cell: null, isApart: true }, [made]);
  return { change, words: put.length ? `${countWords(put, 'Moved Back')}.` : `School Is On ${dayWords(day)}.` };
}

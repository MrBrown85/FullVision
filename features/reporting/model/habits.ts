// The six work habits: their ratings, and which of them the comment names. A sentence the bank wrote is worded again for
// the habits it now names. One of the teacher's own is never touched.
import { commentBank, engine } from '../../../data-api/commentEngine.ts';
import type { Desk } from './desk.ts';
import type { Row } from './rows.ts';
import { boxOf, factKeysOf, insertAt, placeFor } from './parts.ts';
import { bankRow, isTheirs } from './rows.ts';
import { leastUsed } from './say.ts';

/** Rarely, Sometimes, Usually, Consistently. */
export const STOPS = 4;
/** "Not Seen", which old ratings may say, counts as not rated. */
const isRated = (value: number | undefined): value is number => value !== undefined && value >= 1 && value <= STOPS;

interface HabitName {
  readonly key: string;
  readonly name: string;
  /** What it means, under the pointer. */
  readonly tip: string;
}

export const habitNames = (): readonly HabitName[] =>
  commentBank().HABITS.map(({ key, name, desc }) => ({ key, name, tip: desc }));

/** 0 when it isn't rated. */
export const ratingOf = ({ saved }: Pick<Desk, 'saved'>, key: string): number =>
  isRated(saved.habits[key]) ? saved.habits[key] : 0;
export const ratingWord = (rating: number): string => commentBank().SCALE[rating - 1] ?? '';

export const countRated = (desk: Pick<Desk, 'saved'>): number =>
  habitNames().filter(({ key }) => ratingOf(desk, key) > 0).length;

/** The ratings with this one changed, or cleared by 0. */
export function ratingsWith({ saved }: Desk, key: string, rating: number): Readonly<Record<string, number>> {
  const { [key]: _, ...others } = saved.habits;
  return isRated(rating) ? { ...others, [key]: rating } : others;
}

/** The habits a sentence names, in the page's order. */
export const habitsIn = (row: Row): readonly string[] =>
  habitNames()
    .map(({ key }) => key)
    .filter(key => factKeysOf(row).includes(`habit:${key}`));

const isBanks = (row: Row): boolean =>
  row.sentence !== null && !row.isEdited && !row.isKept && !row.isEarlier && !row.isClassLine;
/** Whether the bank wrote it for these habits alone, so it can be worded again without one. */
const canGive = (row: Row): boolean =>
  isBanks(row) &&
  (commentBank().habitChoice.slotOf(row.sentence) !== '' || Boolean(row.sentence?.habit && !row.sentence.mine));

export interface HabitSwitch {
  /** A sentence names it. */
  readonly isOn: boolean;
  /** One of the teacher's does, or it isn't rated: the switch can't be moved. */
  readonly isLocked: boolean;
  /** The sentences that name it, by their place in the comment. */
  readonly at: readonly number[];
}

export function habitSwitch(desk: Desk, key: string): HabitSwitch {
  const at = desk.rows.flatMap((row, i) => (boxOf(row) === 'habits' && habitsIn(row).includes(key) ? i : []));
  const isTheirsToo = desk.rows.some((row, i) => at.includes(i) && !canGive(row));
  return { isOn: at.length > 0, isLocked: at.length ? isTheirsToo : ratingOf(desk, key) === 0, at };
}

/** One sentence about this habit alone, at its rating. */
function ownSentence(desk: Desk, key: string, taken: ReadonlySet<string>, uses: Readonly<Record<string, number>>) {
  const rating = ratingOf(desk, key);
  const fits = engine()
    .bankSentences()
    .filter(
      each =>
        each.habit === key && each.level === rating && !taken.has(each.id) && commentBank().fits(each, desk.context),
    );
  const [first] = leastUsed(uses, fits);
  return first ? bankRow(first, desk.context, 'habits') : null;
}

/** The comment with a habit named in it, or not. Taking one out of a sentence it shares gives each of the others its own.
    Null when no sentence fits. */
export function namingHabit(
  desk: Desk,
  key: string,
  isOn: boolean,
  uses: Readonly<Record<string, number>>,
): readonly Row[] | null {
  const shared = isOn ? [] : desk.rows.filter(row => boxOf(row) === 'habits' && habitsIn(row).includes(key));
  const mine = shared.filter(canGive);
  const need = isOn ? [key] : mine.flatMap(habitsIn).filter(each => each !== key);
  const taken = new Set(desk.rows.map(({ id }) => id));
  let rows = desk.rows.filter(row => !mine.includes(row));
  for (const each of need) {
    const own = ownSentence(desk, each, taken, uses);
    if (!own) return null;
    taken.add(own.id);
    rows = [...insertAt(rows, placeFor(rows, 'habits'), own)];
  }
  return rows;
}

interface Choice {
  readonly on: readonly string[];
  readonly off: readonly string[];
}

export function choiceOf({ saved }: Pick<Desk, 'saved'>): Choice {
  const { on, off } = commentBank().habitChoice.of(saved.record?.habit_choice);
  return { on, off };
}

/** The choice once a switch is moved. Every other habit named now stays named when Generate writes again. */
export function choiceWith(desk: Desk, key: string, isOn: boolean): Choice {
  const named = habitNames()
    .map(habit => habit.key)
    .filter(each => each !== key && habitSwitch(desk, each).isOn);
  const { on, off } = choiceOf(desk);
  const settled = [...named, key];
  const rest = (list: readonly string[]) => list.filter(each => !settled.includes(each));
  return { on: [...rest(on), ...named, ...(isOn ? [key] : [])], off: [...rest(off), ...(isOn ? [] : [key])] };
}

/** What Generate wrote, with every habit the teacher switched on named and none they switched off. */
export function keepingChoice(desk: Desk, uses: Readonly<Record<string, number>>): readonly Row[] {
  const { on, off } = choiceOf(desk);
  const wanted = [...off.map(key => [key, false] as const), ...on.map(key => [key, true] as const)];
  return wanted.reduce<readonly Row[]>((rows, [key, isOn]) => {
    const now = { ...desk, rows };
    if (habitSwitch(now, key).isOn === isOn) return rows;
    return namingHabit(now, key, isOn, uses) ?? rows;
  }, desk.rows);
}

const HABIT_STEPS = { habits: true, habitsMore: true, habitsBuild: true, strongHabits: true };
/** The steps drawn again after a rating changes, or after a total of attendance does. */
export const REDRAWN = { habits: HABIT_STEPS, attendance: { attendance: true } } as const;

/** Whether those sentences may be drawn again: Generate wrote them on this visit, and none is the teacher's. */
export const mayRedraw = ({ seed, isApproved, rows }: Desk, steps: Readonly<Record<string, boolean>>): boolean =>
  seed !== null && !isApproved && !rows.some(row => row.step && steps[row.step] && isTheirs(row));

import { beforeAll, expect, it } from 'vitest';
import { loadCommentEngine } from '../../../data-api/commentEngine.ts';
import {
  choiceWith,
  countRated,
  habitsIn,
  habitSwitch,
  keepingChoice,
  namingHabit,
  ratingOf,
  ratingsWith,
} from '../model/habits.ts';
import { typedRow } from '../model/rows.ts';
import { madeDesk } from './made.ts';

beforeAll(loadCommentEngine);
const HABITS = { completes: 4, others: 4, part: 2, devices: 5 };

it('never guesses: a habit not rated, or Not Seen, is blank (H8)', () => {
  const desk = madeDesk({ habits: HABITS });
  expect([ratingOf(desk, 'devices'), ratingOf(desk, 'ready'), countRated(desk)]).toEqual([0, 0, 3]);
  expect(habitSwitch(desk, 'ready')).toMatchObject({ isOn: false, isLocked: true });
  expect(ratingsWith(desk, 'part', 0)).toEqual({ completes: 4, others: 4, devices: 5 });
});

it('gives a habit its own sentence, and takes only that one out (H9)', () => {
  const desk = madeDesk({ habits: HABITS });
  const on = namingHabit(desk, 'completes', true, {}) ?? [];
  expect(on.map(habitsIn)).toEqual([['completes']]);
  const both = namingHabit({ ...desk, rows: on }, 'others', true, {}) ?? [];
  expect(namingHabit({ ...desk, rows: both }, 'completes', false, {})?.map(habitsIn)).toEqual([['others']]);
});

it('never touches a sentence of the teacher’s (H11)', () => {
  const [own] = namingHabit(madeDesk({ habits: HABITS }), 'completes', true, {}) ?? [];
  if (!own) throw new Error('The bank has no sentence for the habit.');
  const desk = madeDesk({ habits: HABITS, rows: [{ ...own, isEdited: true }, typedRow('Mine.')] });
  expect(habitSwitch(desk, 'completes')).toMatchObject({ isOn: true, isLocked: true });
  expect(namingHabit(desk, 'completes', false, {})).toEqual(desk.rows);
});

it('keeps the choice when Generate writes again (H10)', () => {
  const desk = madeDesk({ habits: HABITS });
  const choice = choiceWith(desk, 'part', true);
  expect(choice).toEqual({ on: ['part'], off: [] });
  expect(keepingChoice(madeDesk({ habits: HABITS, record: { habit_choice: choice } }), {}).map(habitsIn)).toEqual([
    ['part'],
  ]);
});

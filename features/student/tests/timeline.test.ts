import { expect, it } from 'vitest';
import { timelineOf } from '../model/timeline.ts';
import { noteCalled } from './made.ts';

const TODAY = '2026-10-31';

it('says no words of a private note until it is shown (T10)', () => {
  const notes = [noteCalled('n1', { type: 'concern', text: 'Tired all week' })];
  const said = (...uncovered: string[]) => timelineOf(notes, TODAY, new Set(uncovered))?.marks[0]?.said;
  expect(said()).toBe('Oct 4 · Concern · Private');
  expect(said('ana|n1')).toBe('Oct 4 · Concern · Private: Tired all week');
});

it('runs from the first note to today, stacks a day’s, and names the long gaps (T5 T7 T8 T9)', () => {
  const notes = [noteCalled('c'), noteCalled('b'), noteCalled('a', { day: '2026-10-01' })];
  const line = timelineOf(notes, TODAY, new Set());
  expect(line).toMatchObject({ range: 'Oct 1 to today', today: 1, dates: 'Notes on Oct 1 and Oct 4.' });
  expect(line?.marks.map(({ id, at, stack }) => [id, at, stack])).toEqual([
    ['a', 0, 0],
    ['b', 0.1, 0],
    ['c', 0.1, 1],
  ]);
  expect(line?.gaps.map(({ full }) => full)).toEqual(['No notes for 27 days, since Oct 4']);
  expect(line?.ticks[0]?.name).toBe('Oct 5');
});

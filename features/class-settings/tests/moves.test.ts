import { expect, it } from 'vitest';
import type { GradeMove } from '../../../data-api/classMoves.ts';
import { toStudentId } from '../../../data-api/ids.ts';
import { isCountable, moveQuestion, movesSaid } from '../model/moves.ts';

const move = (who: string, term: number | null = null): GradeMove => ({
  studentId: toStudentId(who),
  name: who,
  term,
  from: 'B 85.9%',
  to: 'A 86%',
});

it('counts a student once, however many of their reports would change', () => {
  expect(movesSaid([])).toBe('');
  expect(movesSaid([move('Sol'), move('Sol', 1)])).toBe('1 student’s grade would change.');
  expect(movesSaid([move('Sol'), move('Maya', 1)])).toBe('2 students’ grades would change.');
});

it('asks only when a grade would move, or when that can’t be told', () => {
  const ask = (moves: readonly GradeMove[] | null) => moveQuestion('Change It?', 'Change', ['Because.'], moves);
  expect(ask([])).toBeNull();
  expect(ask([move('Sol')])).toEqual({
    title: 'Change It?',
    words: ['1 student’s grade would change.', 'Because.'],
    yes: 'Change',
  });
  expect(ask(null)?.words).toEqual(['This class hasn’t loaded, so FullVision can’t say whose grades would change.']);
});

it('counts only a class that is all here', () => {
  expect((['coming', 'here', 'unchecked', 'offline', 'failed'] as const).filter(isCountable)).toEqual([
    'here',
    'offline',
  ]);
});

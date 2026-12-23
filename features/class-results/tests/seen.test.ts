import { expect, it } from 'vitest';
import type { Observation } from '../../../data-api/observations.ts';
import { toObservationId, toStudentId } from '../../../data-api/ids.ts';
import { seen } from '../model/seen.ts';
import { madeStudent } from './made.ts';

const named = new Map([[toStudentId('a'), madeStudent('a', 'Ada')]]);
const note = (id: string, who: string, type: Observation['type']): Observation => ({
  id: toObservationId(id),
  studentId: toStudentId(who),
  text: id,
  type,
});

it('shows the newest three of students still in the class (F6)', () => {
  const all = [note('1', 'a', 'growth'), note('2', 'gone', null), ...['3', '4', '5'].map(id => note(id, 'a', null))];
  const some = seen(all, named);
  expect(some?.count).toBe(4);
  expect(some?.newest.map(({ text, type }) => `${text} ${type}`)).toEqual(['1 Growth', '3 Note', '4 Note']);
  expect(seen([note('2', 'gone', null)], named)).toBeNull();
});

import { expect, it, vi } from 'vitest';
import { namesFor, returnTakes, tabTakes } from '../model/pieceNames.ts';
import { ash, maple, river, STUDENTS } from './made.ts';

vi.mock('../../../data-api/addWork.ts', () => ({
  MOST_PAGES: 30,
  plainName: (name: string) => name.toLowerCase(),
}));

const none = new Map();
const press = { lit: 0, isPicked: false };

it('lists who the letters fit, those on another piece last (L6)', () => {
  expect(namesFor(STUDENTS, 'st', none).map(({ studentId }) => studentId)).toEqual([ash, maple]);
  expect(namesFor(STUDENTS, 'st', new Map([[ash, 4]])).map(({ studentId, on }) => [studentId, on])).toEqual([
    [maple, ''],
    [ash, '· on piece 5'],
  ]);
});

it('takes neither of two students with one name on Return, and Tab only the one who fits (L7 L8 L10)', () => {
  const twins = STUDENTS.map(student => (student.studentId === river ? { ...student, name: 'Ash Stone' } : student));
  const offers = namesFor(twins, 'ash', none);
  expect(returnTakes(offers, { ...press, typed: 'ash' })).toEqual({
    studentId: undefined,
    said: 'Two students are named Ash Stone. Choose one with the arrow keys.',
  });
  expect(returnTakes(offers, { lit: 1, isPicked: true, typed: 'ash' }).studentId).toBe(offers[1]?.studentId);
  expect(returnTakes(namesFor(STUDENTS, 'map', none), { ...press, typed: 'map' }).studentId).toBe(maple);
  expect(returnTakes([], { ...press, typed: '' }).studentId).toBeNull();
  expect(tabTakes(STUDENTS, 'st').studentId).toBeUndefined();
  expect(tabTakes(STUDENTS, 'map').studentId).toBe(maple);
});

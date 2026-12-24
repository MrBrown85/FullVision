import { expect, it } from 'vitest';
import { toStudentId } from '../../../data-api/ids.ts';
import { returnPressed, studentsFor } from '../model/find.ts';

const students = ['Zoé Fern', 'Maple Stone', 'Ash Stone', 'Maple Stone'].map((name, at) => ({
  key: `s${at}`,
  studentId: toStudentId(`s${at}`),
  name,
  className: '',
}));
const names = (typed: string) => studentsFor(students, typed).map(({ name }) => name);

it('finds any part of a name by how it starts, with or without its accents (H2)', () => {
  expect(names('zoe')).toEqual(['Zoé Fern']);
  expect(names(' ST')).toEqual(['Maple Stone', 'Ash Stone', 'Maple Stone']);
  expect(names('ash s')).toEqual(['Ash Stone']);
  expect(names('tone')).toEqual([]);
  expect(names('')).toHaveLength(4);
});

it('takes a student on Return only when no other fits (H3 H4 H5)', () => {
  expect(returnPressed(students, 'fern')).toEqual({ studentId: 's0', said: '' });
  expect(returnPressed(students, ' ')).toEqual({ studentId: null, said: '' });
  expect(returnPressed(students, 'nobody')).toEqual({ studentId: null, said: '' });
  expect(returnPressed(students, 'sto').said).toBe('More than one student could fit. Choose one.');
  expect(returnPressed(students, 'map')).toEqual({
    studentId: null,
    said: 'Two students are named Maple Stone. Choose one.',
  });
});
